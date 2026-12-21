import { Inject, Injectable } from "@nestjs/common";
import { CARD_MIN_FLOOR, CARD_RATE_CAP, CASH_LINE_RATE_CAP, cardMinPercent, cycleFor, minimumPayoff, pendingStatements, num as toNum, type CardCycle } from "@thasset/core";
import { creditCards, orm, transactions, type DB } from "@thasset/db";
import { DATABASE } from "@/common/database/database.module";
import { type Body, fail, num, optInt, optNum, optPct, str } from "@/common/utils/body";
import { isoDate } from "@/common/utils/date";
import { assertInstitution, found } from "@/common/utils/owner";
import { InstitutionsService } from "@/institutions/institutions.service";
import { LoansService } from "@/loans/loans.service";
import { tr } from "@/common/i18n/locale";

const { and, asc, eq, gte, isNotNull, sql, sum } = orm;

/** BOT interest ceilings: credit cards 16%/yr, personal loans / cash lines 25%/yr. */
function capped(rate: string, cap: number, label: string): string {
  if (Number(rate) > cap + 1e-9) fail(tr(`${label}เกินเพดาน ธปท. (${cap * 100}% ต่อปี)`, `${label} is above the BOT ceiling (${cap * 100}% a year)`));
  return rate;
}

const cycleDto = (c: CardCycle) => ({ statementDate: isoDate(c.statementDate), dueDate: isoDate(c.dueDate), periodStart: isoDate(c.periodStart) });

@Injectable()
export class CardsService {
  constructor(
    @Inject(DATABASE) private readonly db: DB,
    private readonly institutions: InstitutionsService,
    private readonly loans: LoansService,
  ) {}

  /** Outstanding = opening + charges − refunds − payments; installments billed to the card reduce `available`. */
  async list(uid: number, includeArchived = false) {
    const d = this.db;
    const mine = eq(transactions.userId, uid);
    const today = new Date();
    const [cards, inst, byKind, ls] = await Promise.all([
      d.select().from(creditCards).where(eq(creditCards.userId, uid)).orderBy(asc(creditCards.archived), asc(creditCards.id)),
      this.institutions.list(uid),
      d.select({ id: transactions.cardId, line: transactions.cardLine, kind: transactions.kind, total: sum(transactions.amount) })
        .from(transactions).where(and(mine, isNotNull(transactions.cardId))).groupBy(transactions.cardId, transactions.cardLine, transactions.kind),
      this.loans.list(uid),
    ]);
    const instById = new Map(inst.map((i) => [i.id, i]));
    // owed per card and line: spending / drawing cash adds, refunds and payments take off
    const owed = new Map<string, number>();
    for (const r of byKind) {
      if (r.id === null) continue;
      const sign = r.kind === "expense" || r.kind === "transfer" ? 1 : -1;
      const key = `${r.id}:${r.line}`;
      owed.set(key, (owed.get(key) ?? 0) + sign * toNum(r.total));
    }
    const minPercent = cardMinPercent(today.getFullYear());
    const result = [];
    for (const c of cards.filter((c) => includeArchived || !c.archived)) {
      const outstanding = toNum(c.openingBalance) + (owed.get(`${c.id}:credit`) ?? 0);
      const cashLimit = toNum(c.cashLimit);
      const cashOutstanding = cashLimit > 0 || toNum(c.cashOpeningBalance) ? toNum(c.cashOpeningBalance) + (owed.get(`${c.id}:cash`) ?? 0) : 0;
      const cardLoans = ls.filter((l) => l.cardId === c.id && !l.status.done);
      const installmentBalance = cardLoans.reduce((s, l) => s + l.status.balance + l.status.remainingInterest, 0);
      const installmentMonthly = cardLoans.reduce((s, l) => s + l.status.payment, 0);
      const cycle = cycleFor(today, c.statementDay, c.dueDay);
      // the bill to pay next: while a closed statement's due date hasn't passed, that statement (between
      // cut-off and due date), even once paid (then its amount is 0); with two open, the older one still
      // owing. Only after the due date does the card move on to the open cycle. The starting balance
      // counts as already billed (a card added between cut-off and due date owes it on this statement).
      // A statement marked paid (paidStatementDate) counts as paid, without changing what the card owes.
      const pending = pendingStatements(today, c.statementDay, c.dueDay);
      let due = pending[0] ?? cycle;
      let nextDueAmount: number | null = pending.length ? 0 : null;
      for (const st of pending) {
        const end = isoDate(st.statementDate);
        if (c.paidStatementDate && end <= c.paidStatementDate) continue;
        const [row] = await d.select({
          billed: sql<string>`coalesce(sum(case when ${transactions.date} <= ${end} then (case when ${transactions.kind} in ('expense','transfer') then 1 else -1 end) * ${transactions.amount} end), 0)`,
          paidSince: sql<string>`coalesce(sum(case when ${transactions.date} > ${end} and ${transactions.kind} in ('income','card_payment') then ${transactions.amount} end), 0)`,
        }).from(transactions).where(and(mine, eq(transactions.cardId, c.id), eq(transactions.cardLine, "credit")));
        const left = toNum(c.openingBalance) + toNum(row?.billed) - toNum(row?.paidSince);
        if (left > 0.005) {
          due = st;
          nextDueAmount = Math.round(left * 100) / 100;
          break;
        }
      }
      const [spent] = await d.select({ total: sum(transactions.amount) }).from(transactions).where(and(
        mine, eq(transactions.cardId, c.id), eq(transactions.cardLine, "credit"), eq(transactions.kind, "expense"),
        gte(transactions.date, isoDate(cycle.periodStart)),
      ));
      const limit = toNum(c.creditLimit);
      result.push({
        ...c,
        institution: c.institutionId ? instById.get(c.institutionId) ?? null : null,
        outstanding,
        installmentBalance,
        installmentMonthly,
        available: limit - outstanding - installmentBalance,
        utilization: limit > 0 ? (outstanding + installmentBalance) / limit : 0,
        cycle: cycleDto(cycle),
        nextDue: cycleDto(due),
        nextDueAmount,
        cycleSpent: toNum(spent?.total),
        loans: cardLoans,
        // paying only the minimum (BOT rules): this month's interest, months to clear, interest in total
        creditPlan: { ...minimumPayoff(outstanding, toNum(c.interestRate), minPercent, CARD_MIN_FLOOR), minPercent },
        cashOutstanding,
        cashAvailable: cashLimit - cashOutstanding,
        cashPlan: cashLimit > 0 || cashOutstanding > 0
          ? { ...minimumPayoff(cashOutstanding, toNum(c.cashRate), toNum(c.cashMinPercent), CARD_MIN_FLOOR), minPercent: toNum(c.cashMinPercent) }
          : null,
      });
    }
    return result;
  }

  private async read(uid: number, b: Body) {
    const name = str(b, "name");
    if (!name) fail(tr("กรุณาตั้งชื่อบัตร", "Please name the card"));
    const statementDay = optInt(b, "statementDay") ?? 25;
    const dueDay = optInt(b, "dueDay") ?? 10;
    if (statementDay < 1 || statementDay > 31 || dueDay < 1 || dueDay > 31) fail(tr("วันตัดรอบ/วันครบกำหนดต้องอยู่ระหว่าง 1–31", "Statement day and due day must be between 1 and 31"));
    const institutionId = optInt(b, "institutionId");
    await assertInstitution(this.db, institutionId, uid);
    return {
      name, statementDay, dueDay,
      institutionId,
      creditLimit: String(num(b, "creditLimit", tr("วงเงิน", "credit limit"))),
      openingBalance: String(num(b, "openingBalance", tr("ยอดค้างชำระตอนเริ่มใช้", "opening balance owed"))),
      interestRate: capped(optPct(b, "interestRate") ?? String(CARD_RATE_CAP), CARD_RATE_CAP, tr("ดอกเบี้ยบัตรเครดิต", "Credit card interest")),
      cashLimit: String(optNum(b, "cashLimit") ?? 0),
      cashRate: capped(optPct(b, "cashRate") ?? String(CASH_LINE_RATE_CAP), CASH_LINE_RATE_CAP, tr("ดอกเบี้ยวงเงินสด", "Cash line interest")),
      cashMinPercent: optPct(b, "cashMinPercent") ?? "0.03",
      cashOpeningBalance: String(optNum(b, "cashOpeningBalance") ?? 0),
    };
  }

  private own(uid: number, id: number) {
    return and(eq(creditCards.id, id), eq(creditCards.userId, uid));
  }

  async create(uid: number, b: Body) {
    const [row] = await this.db.insert(creditCards).values({ ...(await this.read(uid, b)), userId: uid }).returning({ id: creditCards.id });
    return row!;
  }

  async update(uid: number, id: number, b: Body) {
    const data = await this.read(uid, b);
    return found(await this.db.update(creditCards).set(data).where(this.own(uid, id)).returning({ id: creditCards.id }), tr("บัตร", "Card"));
  }

  /** Mark a statement paid (status only), or clear the mark with null. */
  async markStatementPaid(uid: number, id: number, b: Body) {
    const raw = b.statementDate;
    const date = raw === null || raw === "" || raw === undefined ? null : String(raw);
    if (date !== null && !/^\d{4}-\d{2}-\d{2}$/.test(date)) fail(tr("วันตัดรอบไม่ถูกต้อง", "Invalid statement date"));
    return found(await this.db.update(creditCards).set({ paidStatementDate: date }).where(this.own(uid, id)).returning({ id: creditCards.id }), tr("บัตร", "Card"));
  }

  async toggleArchive(uid: number, id: number) {
    found(await this.db.update(creditCards).set({ archived: sql`not ${creditCards.archived}` }).where(this.own(uid, id)).returning({ id: creditCards.id }), tr("บัตร", "Card"));
  }

  async remove(uid: number, id: number) {
    found(await this.db.delete(creditCards).where(this.own(uid, id)).returning({ id: creditCards.id }), tr("บัตร", "Card"));
  }
}
