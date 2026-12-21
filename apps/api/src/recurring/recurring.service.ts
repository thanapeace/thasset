import { Inject, Injectable } from "@nestjs/common";
import { nextMonthlyDue } from "@thasset/core";
import { accounts, categories, creditCards, orm, recurringTransfers, type DB } from "@thasset/db";
import { postRecurringTransfers } from "@thasset/jobs";
import { DATABASE } from "@/common/database/database.module";
import { type Body, fail, num, optInt, optStr, str } from "@/common/utils/body";
import { todayISO } from "@/common/utils/date";
import { found, ownedOr404 } from "@/common/utils/owner";
import { tr } from "@/common/i18n/locale";

const { and, asc, eq } = orm;
const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Standing monthly income, expenses and transfers (posted by the daily "recurring" job). */
@Injectable()
export class RecurringService {
  constructor(@Inject(DATABASE) private readonly db: DB) {}

  async list(uid: number) {
    const today = todayISO();
    const rows = await this.db.select().from(recurringTransfers).where(eq(recurringTransfers.userId, uid)).orderBy(asc(recurringTransfers.day), asc(recurringTransfers.id));
    return rows.map((r) => ({ ...r, nextDate: nextMonthlyDue(r, today) }));
  }

  private async read(uid: number, b: Body) {
    const kind = str(b, "kind") || "transfer";
    if (kind !== "income" && kind !== "expense" && kind !== "transfer") fail(tr("ประเภทรายการไม่ถูกต้อง", "Invalid transaction type"));
    // source "a:ID" (account) or "c:ID" (credit card, expenses only); accountId still works for an account
    const source = str(b, "source");
    let accountId = source.startsWith("a:") ? Number(source.slice(2)) : optInt(b, "accountId");
    const cardId = kind === "expense" && source.startsWith("c:") ? Number(source.slice(2)) : null;
    if (cardId) accountId = null;
    if (!accountId && !cardId) fail(kind === "expense" ? tr("เลือกบัญชีหรือบัตรที่จ่าย", "Choose the account or card paying") : tr("เลือกบัญชี", "Choose an account"));
    if (cardId && (str(b, "foreignCurrency") || "THB") !== "THB") fail(tr("รายการประจำบนบัตรต้องเป็นเงินบาท", "A monthly card charge must be in baht"));
    const toAccountId = kind === "transfer" ? optInt(b, "toAccountId") : null;
    if (kind === "transfer" && !toAccountId) fail(tr("เลือกบัญชีต้นทางและปลายทาง", "Choose the source and destination accounts"));
    if (kind === "transfer" && accountId === toAccountId) fail(tr("บัญชีต้นทางกับปลายทางต้องต่างกัน", "Source and destination accounts must differ"));
    const categoryId = kind === "transfer" ? null : optInt(b, "categoryId");
    const amount = num(b, "amount", tr("จำนวนเงิน", "amount"));
    if (amount <= 0) fail(tr("จำนวนเงินต้องมากกว่า 0", "Amount must be greater than 0"));
    // the first date; its day of the month repeats every month
    const startDate = str(b, "date") || str(b, "startDate");
    if (!ISO.test(startDate)) fail(tr("กรุณาเลือกวันที่", "Please choose a date"));
    const day = optInt(b, "day") ?? Number(startDate.slice(8, 10));
    if (day < 1 || day > 31) fail(tr("วันที่ไม่ถูกต้อง", "Invalid day"));
    const endDate = optStr(b, "endDate");
    if (endDate && !ISO.test(endDate)) fail(tr("วันสิ้นสุดไม่ถูกต้อง", "Invalid end date"));
    if (endDate && endDate < startDate) fail(tr("วันสิ้นสุดต้องไม่ก่อนวันเริ่ม", "The end date can't be before the start date"));
    await Promise.all([
      ownedOr404(this.db, accounts, accountId, uid, tr("บัญชี", "Account")),
      ownedOr404(this.db, creditCards, cardId, uid, tr("บัตร", "Card")),
      ownedOr404(this.db, accounts, toAccountId, uid, tr("บัญชีปลายทาง", "Destination account")),
      ownedOr404(this.db, categories, categoryId, uid, tr("หมวด", "Category")),
    ]);
    return { kind: kind as "income" | "expense" | "transfer", accountId, cardId, toAccountId, categoryId, amount: String(amount), day, startDate, endDate, note: optStr(b, "note") };
  }

  /** Saves the schedule, then posts any transfer already due (a start date of today or earlier). */
  async create(uid: number, b: Body) {
    const [row] = await this.db.insert(recurringTransfers).values({ ...(await this.read(uid, b)), userId: uid }).returning({ id: recurringTransfers.id });
    const posted = await postRecurringTransfers(this.db, uid);
    return { ...row!, posted: posted.updated };
  }

  /** Changes apply to transfers not yet posted; posted ones stay as they are. */
  async update(uid: number, id: number, b: Body) {
    const data = await this.read(uid, b);
    const row = found(await this.db.update(recurringTransfers).set(data).where(and(eq(recurringTransfers.id, id), eq(recurringTransfers.userId, uid))).returning({ id: recurringTransfers.id }));
    await postRecurringTransfers(this.db, uid);
    return row;
  }

  /** Stops the schedule; transfers it already posted stay in the ledger. */
  async remove(uid: number, id: number) {
    found(await this.db.delete(recurringTransfers).where(and(eq(recurringTransfers.id, id), eq(recurringTransfers.userId, uid))).returning({ id: recurringTransfers.id }));
  }
}
