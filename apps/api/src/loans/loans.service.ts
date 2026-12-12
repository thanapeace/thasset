import { Inject, Injectable } from "@nestjs/common";
import { loanStatus, num as toNum } from "@thasset/core";
import { creditCards, loans, orm, type DB } from "@thasset/db";
import { DATABASE } from "@/common/database/database.module";
import { type Body, fail, num, optInt, optNum, optPct, optStr, str } from "@/common/utils/body";
import { isoDate } from "@/common/utils/date";
import { found, ownedOr404 } from "@/common/utils/owner";
import { tr } from "@/common/i18n/locale";

const { and, asc, eq } = orm;

const KINDS = ["home", "car", "card_installment", "personal", "student", "product", "other"] as const;

@Injectable()
export class LoansService {
  constructor(@Inject(DATABASE) private readonly db: DB) {}

  async list(uid: number, includeArchived = false) {
    const rows = await this.db.select().from(loans).where(eq(loans.userId, uid)).orderBy(asc(loans.archived), asc(loans.id));
    const today = new Date();
    return rows
      .filter((l) => includeArchived || !l.archived)
      .map((l) => {
        const s = loanStatus({
          principal: toNum(l.principal),
          annualRate: toNum(l.annualRate),
          termMonths: l.termMonths,
          method: l.method,
          paymentOverride: l.paymentOverride === null ? null : toNum(l.paymentOverride),
          firstPaymentDate: l.firstPaymentDate ? new Date(`${l.firstPaymentDate}T00:00:00`) : null,
        }, today);
        return { ...l, status: { ...s, lastPaymentDate: isoDate(s.lastPaymentDate) } };
      });
  }

  private async read(uid: number, b: Body) {
    const name = str(b, "name");
    if (!name) fail(tr("กรุณาตั้งชื่อรายการ", "Please name this entry"));
    const kind = str(b, "kind") as (typeof KINDS)[number];
    if (!KINDS.includes(kind)) fail(tr("ประเภทไม่ถูกต้อง", "Invalid type"));
    const principal = num(b, "principal", tr("ยอดกู้/ราคา", "principal / price"));
    const termMonths = optInt(b, "termMonths");
    if (!termMonths || termMonths < 1 || termMonths > 480) fail(tr("จำนวนงวดต้องอยู่ระหว่าง 1–480", "Number of installments must be between 1 and 480"));
    const method: "flat" | "reducing" = str(b, "method") === "flat" ? "flat" : "reducing";
    const override = optNum(b, "paymentOverride");
    const cardId = optInt(b, "cardId");
    await ownedOr404(this.db, creditCards, cardId, uid, tr("บัตร", "Card"));
    return {
      name, kind, principal: String(principal), termMonths, method,
      annualRate: optPct(b, "annualRate") ?? "0",
      lender: optStr(b, "lender"),
      firstPaymentDate: str(b, "firstPaymentDate") || null,
      paymentOverride: override && override > 0 ? String(override) : null,
      cardId,
      note: optStr(b, "note"),
    };
  }

  async create(uid: number, b: Body) {
    const [row] = await this.db.insert(loans).values({ ...(await this.read(uid, b)), userId: uid }).returning({ id: loans.id });
    return row!;
  }

  async update(uid: number, id: number, b: Body) {
    const data = await this.read(uid, b);
    return found(await this.db.update(loans).set(data).where(and(eq(loans.id, id), eq(loans.userId, uid))).returning({ id: loans.id }), tr("รายการผ่อน", "Installment plan"));
  }

  async remove(uid: number, id: number) {
    found(await this.db.delete(loans).where(and(eq(loans.id, id), eq(loans.userId, uid))).returning({ id: loans.id }), tr("รายการผ่อน", "Installment plan"));
  }
}
