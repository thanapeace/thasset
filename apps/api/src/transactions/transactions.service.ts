import { Inject, Injectable } from "@nestjs/common";
import { num as toNum } from "@thasset/core";
import { accounts, categories, creditCards, holdings, orm, transactions, type DB } from "@thasset/db";
import { CategoriesService } from "@/categories/categories.service";
import { DATABASE } from "@/common/database/database.module";
import { type Body, fail, num, optInt, optNum, optStr, str } from "@/common/utils/body";
import { addPurchase, holdingPriceOn, thbRate } from "@thasset/jobs";
import { monthRange } from "@/common/utils/date";
import { found, ownedOr404 } from "@/common/utils/owner";
import { tr } from "@/common/i18n/locale";

const { and, desc, eq, gte, inArray, lt, or, sql, sum } = orm;
/** THB value of an entry: amount_thb for an account in another currency */
const thb = sql<string>`sum(coalesce(${transactions.amountThb}, ${transactions.amount}))`;
const KINDS = ["income", "expense", "transfer", "card_payment"] as const;

export function assertMonth(month: string | undefined): string {
  if (!month || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) fail(tr("month ต้องเป็นรูปแบบ YYYY-MM", "month must be in YYYY-MM format"));
  return month;
}

@Injectable()
export class TransactionsService {
  constructor(@Inject(DATABASE) private readonly db: DB, private readonly categories: CategoriesService) {}

  /** A month's transactions; with `account`, only those that move money in or out of that account. */
  list(uid: number, month: string, account?: number) {
    const { start, end } = monthRange(month);
    return this.db.select().from(transactions)
      .where(and(
        eq(transactions.userId, uid), gte(transactions.date, start), lt(transactions.date, end),
        account ? or(eq(transactions.accountId, account), eq(transactions.toAccountId, account)) : undefined,
      ))
      .orderBy(desc(transactions.date), desc(transactions.id));
  }

  /** Income vs expense per month (card spending counts as expense when charged). */
  async cashflow(uid: number, months = 6) {
    const now = new Date();
    const from = new Date(now.getFullYear(), now.getMonth() - (months - 1), 1).toLocaleDateString("sv-SE");
    const rows = await this.db.select({
      month: sql<string>`to_char(${transactions.date}, 'YYYY-MM')`,
      kind: transactions.kind,
      total: thb,
    }).from(transactions)
      .where(and(eq(transactions.userId, uid), gte(transactions.date, from), sql`${transactions.kind} in ('income','expense')`))
      .groupBy(sql`1`, transactions.kind);
    const out: { month: string; income: number; expense: number }[] = [];
    for (let i = months - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      out.push({ month: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`, income: 0, expense: 0 });
    }
    for (const r of rows) {
      const o = out.find((x) => x.month === r.month);
      if (!o) continue;
      if (r.kind === "income") o.income += toNum(r.total);
      else o.expense += toNum(r.total);
    }
    return out;
  }

  async expenseByCategory(uid: number, month: string) {
    const { start, end } = monthRange(month);
    const [rows, cats] = await Promise.all([
      this.db.select({ categoryId: transactions.categoryId, total: thb })
        .from(transactions)
        .where(and(eq(transactions.userId, uid), eq(transactions.kind, "expense"), gte(transactions.date, start), lt(transactions.date, end)))
        .groupBy(transactions.categoryId),
      this.categories.list(uid, true),
    ]);
    return rows
      .map((r) => ({ category: cats.find((c) => c.id === r.categoryId) ?? null, total: toNum(r.total) }))
      .sort((a, b) => b.total - a.total);
  }

  private async read(uid: number, b: Body) {
    const kind = str(b, "kind") as (typeof KINDS)[number];
    if (!KINDS.includes(kind)) fail(tr("ประเภทรายการไม่ถูกต้อง", "Invalid transaction type"));
    const date = str(b, "date");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) fail(tr("กรุณาเลือกวันที่", "Please choose a date"));
    const amount = num(b, "amount", tr("จำนวนเงิน", "amount"));
    if (amount <= 0) fail(tr("จำนวนเงินต้องมากกว่า 0", "Amount must be greater than 0"));

    // source: "a:12" = bank account 12, "c:3" = credit card 3, "k:3" = card 3's cash / loan line
    // (or pass accountId / cardId directly)
    const source = str(b, "source");
    let accountId: number | null = optInt(b, "accountId");
    let cardId: number | null = null;
    let cardLine: "credit" | "cash" = str(b, "cardLine") === "cash" ? "cash" : "credit";
    if (source.startsWith("a:")) accountId = Number(source.slice(2));
    else if (source.startsWith("c:")) cardId = Number(source.slice(2));
    else if (source.startsWith("k:")) { cardId = Number(source.slice(2)); cardLine = "cash"; accountId = null; }
    else cardId = optInt(b, "cardId");
    let toAccountId: number | null = null;

    if (kind === "income" || kind === "expense") {
      if (!accountId && !cardId) fail(kind === "income" ? tr("เลือกบัญชีที่รับเงิน", "Choose the receiving account") : tr("เลือกบัญชีหรือบัตรที่จ่าย", "Choose the paying account or card"));
      if (accountId && cardId) cardId = null;
    } else if (kind === "transfer") {
      // from a bank account, or drawing a card's cash line into a bank account
      if (!(cardId && cardLine === "cash")) cardId = null;
      toAccountId = optInt(b, "toAccountId");
      if ((!accountId && !cardId) || !toAccountId) fail(tr("เลือกบัญชีต้นทางและปลายทาง", "Choose the source and destination accounts"));
      if (accountId && accountId === toAccountId) fail(tr("บัญชีต้นทางกับปลายทางต้องต่างกัน", "Source and destination accounts must differ"));
    } else {
      // card_payment: "c:3" pays the card, "k:3" pays its cash line
      const target = str(b, "cardTarget");
      if (target.startsWith("k:")) { cardId = Number(target.slice(2)); cardLine = "cash"; }
      else if (target.startsWith("c:")) { cardId = Number(target.slice(2)); cardLine = "credit"; }
      else cardId = optInt(b, "cardId");
      if (!accountId) fail(tr("เลือกบัญชีที่ใช้จ่ายบัตร", "Choose the account paying the card"));
      if (!cardId) fail(tr("เลือกบัตรที่ชำระ", "Choose the card being paid"));
    }
    const categoryId = kind === "income" || kind === "expense" ? optInt(b, "categoryId") : null;
    await Promise.all([
      ownedOr404(this.db, accounts, accountId, uid, tr("บัญชี", "Account")),
      ownedOr404(this.db, accounts, toAccountId, uid, tr("บัญชีปลายทาง", "Destination account")),
      ownedOr404(this.db, creditCards, cardId, uid, tr("บัตร", "Card")),
      ownedOr404(this.db, categories, categoryId, uid, tr("หมวด", "Category")),
    ]);
    if (cardId && cardLine === "cash") {
      const [card] = await this.db.select({ cashLimit: creditCards.cashLimit }).from(creditCards).where(and(eq(creditCards.id, cardId), eq(creditCards.userId, uid)));
      if (card && Number(card.cashLimit) <= 0) fail(tr("บัตรนี้ไม่มีวงเงินสด · ตั้งวงเงินสดที่หน้าบัตรเครดิตก่อน", "This card has no cash line · set one on the Cards page first"));
    }
    if (!cardId) cardLine = "credit";
    const money = await this.currencies(uid, b, { kind, date, amount, accountId, cardId, toAccountId });
    return { kind, date, accountId, cardId, cardLine, toAccountId, categoryId, note: optStr(b, "note"), ...money };
  }

  /**
   * Amounts across currencies. An account's entries are in its currency and carry their THB value at
   * the day's rate; a transfer between currencies also stores what arrives (`toAmount`, typed or
   * converted). A card charge in another currency (`foreignCurrency`): `amount` is that foreign
   * amount, and the card is billed `thbAmount` if given, else the converted THB.
   */
  private async currencies(uid: number, b: Body, t: {
    kind: string; date: string; amount: number; accountId: number | null; cardId: number | null; toAccountId: number | null;
  }) {
    const round2 = (n: number) => Math.round(n * 100) / 100;
    const ids = [t.accountId, t.toAccountId].filter((x): x is number => x !== null);
    const cur = new Map(ids.length ? (await this.db.select({ id: accounts.id, c: accounts.currency }).from(accounts)
      .where(and(eq(accounts.userId, uid), inArray(accounts.id, ids)))).map((a) => [a.id, a.c]) : []);
    const from = t.accountId !== null ? cur.get(t.accountId) ?? "THB" : "THB"; // cards and their cash lines are THB
    const to = t.toAccountId !== null ? cur.get(t.toAccountId) ?? "THB" : from;
    const rate = async (c: string) => {
      const r = await thbRate(this.db, c, t.date);
      if (r === null) fail(tr(`ยังไม่มีอัตราแลกเปลี่ยน ${c}`, `No ${c} exchange rate yet`));
      return r;
    };
    const none = { amount: String(t.amount), amountThb: null as string | null, toAmount: null as string | null, foreignAmount: null as string | null, foreignCurrency: null as string | null };

    if (t.kind === "card_payment" && from !== "THB") fail(tr("จ่ายบัตรเครดิตได้จากบัญชีเงินบาทเท่านั้น", "Cards can only be paid from a baht account"));
    // a card charge (or refund) in another currency
    const foreign = (str(b, "foreignCurrency") || "THB").toUpperCase();
    if (t.cardId && !t.accountId && (t.kind === "expense" || t.kind === "income") && foreign !== "THB") {
      if (!/^[A-Z]{3}$/.test(foreign)) fail(tr("สกุลเงินไม่ถูกต้อง", "Invalid currency"));
      const billed = optNum(b, "thbAmount");
      if (billed !== null && billed <= 0) fail(tr("ยอดเงินบาทต้องมากกว่า 0", "The baht amount must be greater than 0"));
      const thb = billed ?? round2(t.amount * (await rate(foreign)));
      return { ...none, amount: String(thb), foreignAmount: String(t.amount), foreignCurrency: foreign };
    }
    const amountThb = from === "THB" ? null : String(round2(t.amount * (await rate(from))));
    let toAmount: string | null = null;
    if (t.kind === "transfer" && to !== from) {
      const typed = optNum(b, "toAmount");
      if (typed !== null && typed <= 0) fail(tr("ยอดที่เข้าบัญชีปลายทางต้องมากกว่า 0", "The amount received must be greater than 0"));
      toAmount = String(typed ?? round2((t.amount * (await rate(from))) / (await rate(to))));
    }
    return { ...none, amountThb, toAmount };
  }

  /**
   * Money put into an investment: leaves the account as a transfer with no destination account (so it
   * isn't an expense) and adds to the holding's cost and units. `units` empty = estimated at that day's price.
   */
  private async invest(uid: number, b: Body) {
    const date = str(b, "date");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) fail(tr("กรุณาเลือกวันที่", "Please choose a date"));
    const amount = num(b, "amount", tr("จำนวนเงิน", "amount"));
    if (amount <= 0) fail(tr("จำนวนเงินต้องมากกว่า 0", "Amount must be greater than 0"));
    const source = str(b, "source");
    const accountId = source.startsWith("a:") ? Number(source.slice(2)) : optInt(b, "accountId");
    const holdingId = optInt(b, "holdingId");
    const typed = optNum(b, "units");
    if (typed !== null && typed <= 0) fail(tr("จำนวนหน่วยต้องมากกว่า 0", "Units must be greater than 0"));
    const [[acc], [h]] = await Promise.all([
      this.db.select().from(accounts).where(and(eq(accounts.id, accountId ?? 0), eq(accounts.userId, uid))),
      this.db.select().from(holdings).where(and(eq(holdings.id, holdingId ?? 0), eq(holdings.userId, uid))),
    ]);
    if (!acc) return fail(tr("เลือกบัญชีที่จ่าย", "Choose the paying account"));
    if (!h) return fail(tr("เลือกกองทุน/หุ้น", "Choose the fund / stock"));
    const [accountFx, holdingFx] = await Promise.all([thbRate(this.db, acc.currency, date), thbRate(this.db, h.currency, date)]);
    if (!accountFx || !holdingFx) {
      const c = accountFx ? h.currency : acc.currency;
      return fail(tr(`ยังไม่มีอัตราแลกเปลี่ยน ${c}`, `No ${c} exchange rate yet`));
    }
    const thb = Math.round(amount * accountFx * 100) / 100;
    const local = acc.currency === h.currency ? amount : thb / holdingFx;
    const price = typed === null ? await holdingPriceOn(this.db, h, date) : null;
    if (typed === null && !price) fail(tr("ยังไม่มีราคาของรายการนี้ · ใส่จำนวนหน่วยที่ได้", "No price for this one yet · enter the units you received"));
    return this.db.transaction(async (tx) => {
      await tx.update(holdings).set(addPurchase({ thb, local, units: typed ?? local / price! })).where(and(eq(holdings.id, h.id), eq(holdings.userId, uid)));
      const [row] = await tx.insert(transactions).values({
        userId: uid, date, kind: "transfer", amount: String(amount), amountThb: acc.currency === "THB" ? null : String(thb),
        accountId: acc.id, holdingId: h.id, note: optStr(b, "note"),
      }).returning({ id: transactions.id });
      return row!;
    });
  }

  async create(uid: number, b: Body) {
    if (str(b, "kind") === "invest") return this.invest(uid, b);
    const [row] = await this.db.insert(transactions).values({ ...(await this.read(uid, b)), userId: uid }).returning({ id: transactions.id });
    return row!;
  }

  async update(uid: number, id: number, b: Body) {
    const data = await this.read(uid, b);
    return found(await this.db.update(transactions).set(data).where(and(eq(transactions.id, id), eq(transactions.userId, uid))).returning({ id: transactions.id }));
  }

  async remove(uid: number, id: number) {
    found(await this.db.delete(transactions).where(and(eq(transactions.id, id), eq(transactions.userId, uid))).returning({ id: transactions.id }));
  }
}
