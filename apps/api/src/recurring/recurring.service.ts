import { Inject, Injectable } from "@nestjs/common";
import { nextMonthlyDue } from "@thasset/core";
import { accounts, orm, recurringTransfers, type DB } from "@thasset/db";
import { postRecurringTransfers } from "@thasset/jobs";
import { DATABASE } from "@/common/database/database.module";
import { type Body, fail, num, optInt, optStr, str } from "@/common/utils/body";
import { todayISO } from "@/common/utils/date";
import { found, ownedOr404 } from "@/common/utils/owner";
import { tr } from "@/common/i18n/locale";

const { and, asc, eq } = orm;
const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Standing monthly transfers between the user's accounts (posted by the daily "recurring" job). */
@Injectable()
export class RecurringService {
  constructor(@Inject(DATABASE) private readonly db: DB) {}

  async list(uid: number) {
    const today = todayISO();
    const rows = await this.db.select().from(recurringTransfers).where(eq(recurringTransfers.userId, uid)).orderBy(asc(recurringTransfers.day), asc(recurringTransfers.id));
    return rows.map((r) => ({ ...r, nextDate: nextMonthlyDue(r, today) }));
  }

  private async read(uid: number, b: Body) {
    const accountId = optInt(b, "accountId");
    const toAccountId = optInt(b, "toAccountId");
    if (!accountId || !toAccountId) fail(tr("เลือกบัญชีต้นทางและปลายทาง", "Choose the source and destination accounts"));
    if (accountId === toAccountId) fail(tr("บัญชีต้นทางกับปลายทางต้องต่างกัน", "Source and destination accounts must differ"));
    const amount = num(b, "amount", tr("จำนวนเงิน", "amount"));
    if (amount <= 0) fail(tr("จำนวนเงินต้องมากกว่า 0", "Amount must be greater than 0"));
    // the first transfer's date; its day of the month repeats every month
    const startDate = str(b, "date") || str(b, "startDate");
    if (!ISO.test(startDate)) fail(tr("กรุณาเลือกวันที่", "Please choose a date"));
    const day = optInt(b, "day") ?? Number(startDate.slice(8, 10));
    if (day < 1 || day > 31) fail(tr("วันที่โอนไม่ถูกต้อง", "Invalid transfer day"));
    const endDate = optStr(b, "endDate");
    if (endDate && !ISO.test(endDate)) fail(tr("วันสิ้นสุดไม่ถูกต้อง", "Invalid end date"));
    if (endDate && endDate < startDate) fail(tr("วันสิ้นสุดต้องไม่ก่อนวันเริ่ม", "The end date can't be before the start date"));
    await Promise.all([
      ownedOr404(this.db, accounts, accountId, uid, tr("บัญชี", "Account")),
      ownedOr404(this.db, accounts, toAccountId, uid, tr("บัญชีปลายทาง", "Destination account")),
    ]);
    return { accountId, toAccountId, amount: String(amount), day, startDate, endDate, note: optStr(b, "note") };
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
