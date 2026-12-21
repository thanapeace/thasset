import { Inject, Injectable } from "@nestjs/common";
import { computeIncomeTax, defaultTaxProfile, INCOME_KINDS, round2, SSO_SCHEMES, type TaxProfile } from "@thasset/core";
import { categories, type DB, getUserSetting, getUserSettingsByPrefix, holdings, orm, setUserSetting, taxProfileKey, transactions, USER_SETTING } from "@thasset/db";
import type { TaxDataDeductions, TaxSummary, TaxYearRow } from "@thasset/shared";
import { DATABASE } from "@/common/database/database.module";
import { tr } from "@/common/i18n/locale";
import { type Body, fail, optNum, str } from "@/common/utils/body";
import { InsuranceService } from "@/insurance/insurance.service";
import { TransactionsService } from "@/transactions/transactions.service";

const MAX = 1_000_000_000;
const FIRST_YEAR = 2000;
const thisYear = () => new Date().getFullYear();

/** A tax year from a query / form value: this year when missing; refused when out of range. */
export function taxYear(v: unknown): number {
  if (v === undefined || v === null || v === "") return thisYear();
  const y = Number(v);
  if (!Number.isInteger(y) || y < FIRST_YEAR || y > thisYear() + 1) fail(tr("ปีภาษีไม่ถูกต้อง", "Invalid tax year"));
  return y;
}

const parse = (raw: string | null | undefined): TaxProfile | null => {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as TaxProfile;
  } catch {
    return null;
  }
};
const { and, eq, gte, lt, sql } = orm;

/** Category names (Thai / English) that mark these expenses. */
const MORTGAGE_CATEGORY = "(ดอกเบี้ย.*บ้าน|ดอกเบี้ยเงินกู้|mortgage)";
const DONATION_CATEGORY = "(บริจาค|ทำบุญ|donat|charity)";

/** DCA months that fall in `year`: 12 with no end date, the end month in the final year, 0 after. */
const dcaMonths = (year: number) => sql`(case
  when ${holdings.dcaEndDate} is null or extract(year from ${holdings.dcaEndDate}) > ${year} then 12
  when extract(year from ${holdings.dcaEndDate}) = ${year} then extract(month from ${holdings.dcaEndDate})
  else 0 end)`;

@Injectable()
export class TaxService {
  constructor(@Inject(DATABASE) private readonly db: DB, private readonly txns: TransactionsService, private readonly insurance: InsuranceService) {}

  /** Income recorded for a tax year: this year, the last 12 months (the year isn't over); else that calendar year. */
  async incomeFromData(uid: number, year = thisYear()): Promise<number> {
    if (year >= thisYear()) {
      const months = await this.txns.cashflow(uid, 12);
      return round2(months.reduce((s, m) => s + m.income, 0));
    }
    const [row] = await this.db.select({ total: sql<string>`coalesce(sum(coalesce(${transactions.amountThb}, ${transactions.amount})), 0)` }).from(transactions)
      .where(and(eq(transactions.userId, uid), eq(transactions.kind, "income"),
        gte(transactions.date, `${year}-01-01`), lt(transactions.date, `${year + 1}-01-01`)));
    return round2(Number(row?.total ?? 0));
  }

  /**
   * Deductions the user's own records point to: RMF / ThaiESG holdings (monthly DCA × 12, by fund
   * name) and this year's expenses in mortgage-interest / donation categories.
   */
  async deductionsFromData(uid: number, year = thisYear()): Promise<TaxDataDeductions> {
    const funds = await this.db.select({
      // months of DCA in this calendar year: 12, or up to the plan's end date
      rmf: sql<string>`coalesce(sum(${holdings.monthlyDca} * ${dcaMonths(year)}) filter (where ${holdings.name} ~* 'rmf'), 0)`,
      esg: sql<string>`coalesce(sum(${holdings.monthlyDca} * ${dcaMonths(year)}) filter (where ${holdings.name} ~* 'esg'), 0)`,
    }).from(holdings).where(and(eq(holdings.userId, uid), eq(holdings.archived, false)));
    const spent = await this.db.select({
      mortgage: sql<string>`coalesce(sum(coalesce(${transactions.amountThb}, ${transactions.amount})) filter (where ${categories.name} ~* ${MORTGAGE_CATEGORY}), 0)`,
      donations: sql<string>`coalesce(sum(coalesce(${transactions.amountThb}, ${transactions.amount})) filter (where ${categories.name} ~* ${DONATION_CATEGORY}), 0)`,
    }).from(transactions)
      .innerJoin(categories, eq(categories.id, transactions.categoryId))
      .where(and(eq(transactions.userId, uid), eq(transactions.kind, "expense"),
        gte(transactions.date, `${year}-01-01`), lt(transactions.date, `${year + 1}-01-01`)));
    const n = (v: string | undefined, times = 1) => (Number(v) > 0 ? round2(Number(v) * times) : null);
    const ins = await this.insurance.premiumsByTaxType(uid, year);
    return {
      rmf: n(funds[0]?.rmf), thaiEsg: n(funds[0]?.esg), mortgageInterest: n(spent[0]?.mortgage), donations: n(spent[0]?.donations),
      lifeInsurance: ins.life, healthInsurance: ins.health, parentsHealthInsurance: ins.parents_health, pensionInsurance: ins.pension,
    };
  }

  /** Saved profile for a year, or null. The one saved before profiles were kept per year counts as this year's. */
  async profile(uid: number, year = thisYear()): Promise<TaxProfile | null> {
    const own = parse(await getUserSetting(this.db, uid, taxProfileKey(year)));
    if (own || year !== thisYear()) return own;
    return parse(await getUserSetting(this.db, uid, USER_SETTING.TAX_PROFILE));
  }

  /** Every year with a saved profile. */
  private async savedProfiles(uid: number): Promise<Map<number, TaxProfile>> {
    const out = new Map<number, TaxProfile>();
    const legacy = parse(await getUserSetting(this.db, uid, USER_SETTING.TAX_PROFILE));
    if (legacy) out.set(thisYear(), legacy);
    for (const r of await getUserSettingsByPrefix(this.db, uid, "tax_profile:")) {
      const year = Number(r.key.slice("tax_profile:".length));
      const p = parse(r.value);
      if (Number.isInteger(year) && p) out.set(year, p);
    }
    return out;
  }

  /** The saved years, newest first, each worked out with that year's own data. */
  async history(uid: number): Promise<TaxYearRow[]> {
    const saved = [...(await this.savedProfiles(uid)).entries()].sort(([a], [b]) => b - a);
    return Promise.all(saved.map(async ([year, p]) => {
      const r = computeIncomeTax(p, await this.deductionsFromData(uid, year), year);
      return { year, income: r.income, taxable: r.taxable, tax: r.tax, effectiveRate: r.effectiveRate, withheld: r.withheld, balance: r.balance };
    }));
  }

  async summary(uid: number, year = thisYear()): Promise<TaxSummary> {
    const [saved, incomeFromData, fromData, history] = await Promise.all([
      this.profile(uid, year), this.incomeFromData(uid, year), this.deductionsFromData(uid, year), this.history(uid),
    ]);
    const profile = saved ?? defaultTaxProfile(incomeFromData);
    const result = computeIncomeTax(profile, fromData, year);
    // the top band is open-ended (JSON has no Infinity)
    return {
      year, saved: saved !== null, incomeFromData, history, profile, fromData,
      result: { ...result, bands: result.bands.map((b) => ({ ...b, to: Number.isFinite(b.to) ? b.to : null })) },
    };
  }

  /** The marginal rate for the rates advice: this year's saved profile, else an estimate from recorded income. */
  async marginalRate(uid: number): Promise<{ rate: number; saved: boolean }> {
    const s = await this.summary(uid);
    return { rate: s.result.marginalRate, saved: s.saved };
  }

  async save(uid: number, b: Body): Promise<TaxSummary> {
    const year = taxYear(b.year);
    const kind = str(b, "kind") as TaxProfile["kind"];
    const sso = str(b, "sso") as TaxProfile["sso"];
    if (!INCOME_KINDS.includes(kind) || !SSO_SCHEMES.includes(sso)) fail(tr("ประเภทไม่ถูกต้อง", "Invalid type"));
    const amount = (k: string, label: string, optional = false) => {
      const v = optNum(b, k);
      if (v === null) return optional ? null : 0;
      if (v < 0 || v > MAX) fail(tr(`${label}ไม่ถูกต้อง`, `Invalid ${label}`));
      return round2(v);
    };
    const pvdPercent = amount("pvdPercent", tr("อัตราสะสม", "contribution rate"))!;
    if (pvdPercent > 15) fail(tr("กองทุนสำรองเลี้ยงชีพสะสมได้ไม่เกิน 15%", "Provident fund contributions are capped at 15%"));
    const count = (k: string, max: number, label: string) => {
      const v = optNum(b, k) ?? 0;
      if (!Number.isInteger(v) || v < 0 || v > max) fail(tr(`${label}ต้องเป็นจำนวนเต็ม 0–${max}`, `${label} must be a whole number 0–${max}`));
      return v;
    };
    const children = count("children", 20, tr("จำนวนบุตร", "Children"));
    const profile: TaxProfile = {
      kind, sso,
      annualIncome: amount("annualIncome", tr("รายได้", "income"))!,
      pvdPercent: kind === "salary" ? pvdPercent : 0,
      ssoAmount: sso === "none" ? 0 : amount("ssoAmount", tr("เงินสมทบประกันสังคม", "social security"), true),
      otherDeductions: amount("otherDeductions", tr("ค่าลดหย่อนอื่น", "other deductions"))!,
      withheld: amount("withheld", tr("ภาษีที่ถูกหักไว้", "tax withheld"))!,
      children,
      childrenBonus: Math.min(count("childrenBonus", 20, tr("จำนวนบุตรคนที่ 2 ขึ้นไป", "Children from the 2nd")), Math.max(children - 1, 0)),
      parents: count("parents", 4, tr("จำนวนบิดามารดา", "Parents")),
      // empty = use the amount from the user's data
      rmf: amount("rmf", "RMF", true),
      thaiEsg: amount("thaiEsg", "ThaiESG", true),
      mortgageInterest: amount("mortgageInterest", tr("ดอกเบี้ยบ้าน", "mortgage interest"), true),
      donations: amount("donations", tr("เงินบริจาค", "donations"), true),
      donationsDouble: amount("donationsDouble", tr("เงินบริจาคเพื่อการศึกษา", "education donations"))!,
      // empty = use the premiums on the insurance page
      lifeInsurance: amount("lifeInsurance", tr("เบี้ยประกันชีวิต", "life insurance"), true),
      healthInsurance: amount("healthInsurance", tr("เบี้ยประกันสุขภาพ", "health insurance"), true),
      parentsHealthInsurance: amount("parentsHealthInsurance", tr("เบี้ยประกันสุขภาพบิดามารดา", "parents' health insurance"), true),
      pensionInsurance: amount("pensionInsurance", tr("เบี้ยประกันบำนาญ", "pension insurance"), true),
      easyReceipt: amount("easyReceipt", "Easy e-Receipt")!,
      easyReceiptCommunity: amount("easyReceiptCommunity", tr("Easy e-Receipt ร้านวิสาหกิจชุมชน/OTOP", "Easy e-Receipt community / OTOP"))!,
    };
    await setUserSetting(this.db, uid, taxProfileKey(year), JSON.stringify(profile));
    // the one saved before profiles were per year was this year's: now superseded
    if (year === thisYear()) await setUserSetting(this.db, uid, USER_SETTING.TAX_PROFILE, null);
    return this.summary(uid, year);
  }

  async reset(uid: number, year = thisYear()): Promise<TaxSummary> {
    await setUserSetting(this.db, uid, taxProfileKey(year), null);
    if (year === thisYear()) await setUserSetting(this.db, uid, USER_SETTING.TAX_PROFILE, null);
    return this.summary(uid, year);
  }
}
