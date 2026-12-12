import { Inject, Injectable } from "@nestjs/common";
import {
  INSURANCE_KINDS, INSURANCE_TAX_TYPES, type InsuranceKind, type InsuranceTaxType, nextPremium, num as toNum,
  PREMIUM_FREQUENCIES, type PolicyDates, policyActive, type PremiumFrequency, premiumsInYear, round2, yearlyPremium,
} from "@thasset/core";
import { type DB, insurancePolicies, orm } from "@thasset/db";
import { DATABASE } from "@/common/database/database.module";
import { tr } from "@/common/i18n/locale";
import { type Body, fail, num, optInt, optNum, optStr, str } from "@/common/utils/body";
import { found } from "@/common/utils/owner";

const { and, asc, eq } = orm;
const ISO = /^\d{4}-\d{2}-\d{2}$/;

type Policy = typeof insurancePolicies.$inferSelect;
const dates = (p: Policy): PolicyDates => ({
  premium: toNum(p.premium), frequency: p.frequency, startDate: p.startDate, payYears: p.payYears, endDate: p.endDate,
});

@Injectable()
export class InsuranceService {
  constructor(@Inject(DATABASE) private readonly db: DB) {}

  private rows(uid: number) {
    return this.db.select().from(insurancePolicies).where(eq(insurancePolicies.userId, uid)).orderBy(asc(insurancePolicies.id));
  }

  async list(uid: number) {
    const today = new Date();
    const year = today.getFullYear();
    return (await this.rows(uid)).map((p) => {
      const d = dates(p);
      return {
        ...p,
        status: {
          active: policyActive(d, today),
          nextPremium: nextPremium(d, today),
          yearly: yearlyPremium(d, today),
          paidThisYear: premiumsInYear(d, year),
        },
      };
    });
  }

  /** Premiums paid in a tax year, by the deduction they count toward (null when none). */
  async premiumsByTaxType(uid: number, year: number): Promise<Record<Exclude<InsuranceTaxType, "none">, number | null>> {
    const out = { life: 0, health: 0, parents_health: 0, pension: 0 };
    for (const p of await this.rows(uid)) {
      if (p.taxType === "none") continue;
      out[p.taxType] += premiumsInYear(dates(p), year);
    }
    const n = (v: number) => (v > 0 ? round2(v) : null);
    return { life: n(out.life), health: n(out.health), parents_health: n(out.parents_health), pension: n(out.pension) };
  }

  private read(b: Body) {
    const name = str(b, "name");
    if (!name) fail(tr("กรุณาตั้งชื่อกรมธรรม์", "Please name this policy"));
    const kind = str(b, "kind") as InsuranceKind;
    const frequency = str(b, "frequency") as PremiumFrequency;
    const taxType = str(b, "taxType") as InsuranceTaxType;
    if (!INSURANCE_KINDS.includes(kind) || !PREMIUM_FREQUENCIES.includes(frequency) || !INSURANCE_TAX_TYPES.includes(taxType)) {
      fail(tr("ประเภทไม่ถูกต้อง", "Invalid type"));
    }
    const premium = num(b, "premium", tr("เบี้ยประกัน", "premium"));
    if (premium <= 0) fail(tr("เบี้ยประกันต้องมากกว่า 0", "The premium must be more than 0"));
    const startDate = str(b, "startDate");
    if (!ISO.test(startDate)) fail(tr("กรุณาใส่วันที่จ่ายเบี้ยงวดแรก", "Please enter the first premium date"));
    const endDate = str(b, "endDate") || null;
    if (endDate && (!ISO.test(endDate) || endDate <= startDate)) fail(tr("วันสิ้นสุดความคุ้มครองต้องหลังวันเริ่ม", "Cover must end after it starts"));
    const payYears = optInt(b, "payYears");
    if (payYears !== null && (payYears < 1 || payYears > 99)) fail(tr("จำนวนปีที่ชำระเบี้ยต้องอยู่ระหว่าง 1–99", "Premium years must be between 1 and 99"));
    const sum = optNum(b, "sumInsured");
    return {
      name, kind, frequency, taxType, startDate, endDate, payYears,
      premium: String(premium),
      sumInsured: sum && sum > 0 ? String(sum) : null,
      insurer: optStr(b, "insurer"),
      note: optStr(b, "note"),
    };
  }

  async create(uid: number, b: Body) {
    const [row] = await this.db.insert(insurancePolicies).values({ ...this.read(b), userId: uid }).returning({ id: insurancePolicies.id });
    return row!;
  }

  async update(uid: number, id: number, b: Body) {
    return found(await this.db.update(insurancePolicies).set(this.read(b))
      .where(and(eq(insurancePolicies.id, id), eq(insurancePolicies.userId, uid))).returning({ id: insurancePolicies.id }), tr("กรมธรรม์", "Policy"));
  }

  async remove(uid: number, id: number) {
    found(await this.db.delete(insurancePolicies)
      .where(and(eq(insurancePolicies.id, id), eq(insurancePolicies.userId, uid))).returning({ id: insurancePolicies.id }), tr("กรมธรรม์", "Policy"));
  }
}
