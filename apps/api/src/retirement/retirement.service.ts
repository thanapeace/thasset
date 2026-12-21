import { Inject, Injectable } from "@nestjs/common";
import { activeDca, ASSET_RETURN, DEPOSIT_TAX, installmentsByYear, median, num as toNum, projectRetirement, round2, ssoPension, weightedReturn } from "@thasset/core";
import { categories, interestRates, orm, retirementPlan, transactions, type DB } from "@thasset/db";
import { RETIREMENT_PLAN_DEFAULTS, type RetirementAssumptions } from "@thasset/shared";

/** when there's no salary history: a typical yearly pay rise */
const DEFAULT_SAVING_GROWTH = 0.03;
import { AccountsService } from "@/accounts/accounts.service";
import { DATABASE } from "@/common/database/database.module";
import { type Body, fail, optInt, optNum, optPct } from "@/common/utils/body";
import { HoldingsService } from "@/holdings/holdings.service";
import { LoansService } from "@/loans/loans.service";
import { TaxService } from "@/tax/tax.service";
import { TransactionsService } from "@/transactions/transactions.service";
import { tr } from "@/common/i18n/locale";

@Injectable()
export class RetirementService {
  constructor(
    @Inject(DATABASE) private readonly db: DB,
    private readonly accounts: AccountsService,
    private readonly holdings: HoldingsService,
    private readonly loans: LoansService,
    private readonly transactions: TransactionsService,
    private readonly tax: TaxService,
  ) {}

  /** Typical 12-month fixed deposit rate: median of the shared rates imported from the Excel file. */
  private async fixed12(): Promise<{ median: number | null; count: number }> {
    const rows = await this.db.select({ rate: interestRates.rate }).from(interestRates).where(orm.and(
      orm.isNull(interestRates.userId), orm.ne(interestRates.source, "seed"),
      orm.eq(interestRates.productType, "fixed"), orm.eq(interestRates.termMonths, 12),
    ));
    const rates = rows.map((r) => Number(r.rate)).filter((r) => r > 0);
    return { median: median(rates), count: rates.length };
  }

  /** Rent received per month over the last 12 months (income in categories named rent / ค่าเช่า). */
  private async rentPerMonth(uid: number): Promise<number> {
    const since = new Date();
    since.setFullYear(since.getFullYear() - 1);
    const [row] = await this.db.select({ total: orm.sql<string>`coalesce(sum(coalesce(${transactions.amountThb}, ${transactions.amount})), 0)` }).from(transactions)
      .innerJoin(categories, orm.eq(categories.id, transactions.categoryId))
      .where(orm.and(
        orm.eq(transactions.userId, uid), orm.eq(transactions.kind, "income"),
        orm.gte(transactions.date, since.toLocaleDateString("sv-SE")),
        orm.sql`${categories.name} ~* '(ค่าเช่า|rent)'`,
      ));
    return round2(Number(row?.total ?? 0) / 12);
  }

  /** Average monthly salary in the last 12 months and the 12 before (income in salary categories). */
  private async salaryYears(uid: number): Promise<[number, number]> {
    const d = (years: number) => {
      const x = new Date();
      x.setFullYear(x.getFullYear() - years);
      return x.toLocaleDateString("sv-SE");
    };
    const [row] = await this.db.select({
      // average per month with salary, so a year with fewer recorded months doesn't look like a pay cut
      recent: orm.sql<string>`coalesce(sum(coalesce(${transactions.amountThb}, ${transactions.amount})) filter (where ${transactions.date} >= ${d(1)})
        / nullif(count(distinct to_char(${transactions.date}, 'YYYY-MM')) filter (where ${transactions.date} >= ${d(1)}), 0), 0)`,
      before: orm.sql<string>`coalesce(sum(coalesce(${transactions.amountThb}, ${transactions.amount})) filter (where ${transactions.date} < ${d(1)})
        / nullif(count(distinct to_char(${transactions.date}, 'YYYY-MM')) filter (where ${transactions.date} < ${d(1)}), 0), 0)`,
    }).from(transactions)
      .innerJoin(categories, orm.eq(categories.id, transactions.categoryId))
      .where(orm.and(
        orm.eq(transactions.userId, uid), orm.eq(transactions.kind, "income"),
        orm.gte(transactions.date, d(2)),
        orm.sql`${categories.name} ~* '(เงินเดือน|salary|wage)'`,
      ));
    return [Number(row?.recent ?? 0), Number(row?.before ?? 0)];
  }

  /**
   * Monthly saving and its growth from what actually happens: average income − expense over
   * the months that have transactions (else the investments' monthly DCA), growing like the salary.
   */
  private async savingFromData(uid: number, hs: { monthlyDca: string | number; dcaEndDate: string | null }[]) {
    const [flow, [recent, before]] = await Promise.all([this.transactions.cashflow(uid, 12), this.salaryYears(uid)]);
    const months = flow.filter((r) => r.income > 0 || r.expense > 0);
    const today = new Date().toLocaleDateString("sv-SE");
    const dca = hs.reduce((s, h) => s + activeDca(h, today), 0);
    const saving: RetirementAssumptions["saving"] = months.length
      ? { monthly: round2(Math.max(0, months.reduce((s, r) => s + r.income - r.expense, 0) / months.length)), basis: "cashflow", months: months.length }
      : dca > 0 ? { monthly: round2(dca), basis: "dca", months: 0 } : { monthly: 0, basis: "none", months: 0 };
    const savingGrowth: RetirementAssumptions["savingGrowth"] = recent > 0 && before > 0
      ? { rate: Math.min(0.1, Math.max(0, recent / before - 1)), basis: "salary" }
      : { rate: DEFAULT_SAVING_GROWTH, basis: "default" };
    return { saving, savingGrowth };
  }

  /**
   * Returns and retirement income from the user's own data rather than typed-in guesses:
   * before retirement, the value-weighted return of what they hold (a holding's own expected
   * return, else a modest long-run rate for its type; retirement accounts at their after-tax
   * rate); after retirement, the after-tax typical 12-month deposit rate; income = social
   * security pension (from the tax profile) + rent actually received.
   */
  private async assumptions(
    uid: number,
    hs: { value: number | null; assetType: string; monthlyDca: string | number; dcaEndDate: string | null }[],
    accs: { balance: number; rate: number | string; taxFree: boolean }[],
    retireAge: number,
  ): Promise<RetirementAssumptions> {
    const [fixed12, rent, taxSummary, { saving, savingGrowth }] = await Promise.all([
      this.fixed12(), this.rentPerMonth(uid), this.tax.summary(uid), this.savingFromData(uid, hs),
    ]);
    const postReturn = (fixed12.median ?? 0.015) * (1 - DEPOSIT_TAX);
    const parts = [
      ...hs.map((h) => ({ value: h.value ?? 0, rate: ASSET_RETURN[h.assetType] ?? 0.03 })),
      ...accs.map((a) => ({ value: a.balance, rate: Number(a.rate) * (a.taxFree ? 1 : 1 - DEPOSIT_TAX) })),
    ];
    const preBasis = parts.reduce((s, p) => s + Math.max(0, p.value), 0);
    const p = taxSummary.profile;
    const pension = ssoPension(p.sso, p.annualIncome / 12, retireAge);
    const pvdMonthly = p.kind === "salary" ? round2((p.annualIncome * p.pvdPercent) / 100 / 12) : 0;
    return {
      preReturn: weightedReturn(parts, postReturn), preBasis: round2(preBasis),
      postReturn, fixed12,
      pension: { monthly: round2(pension.monthly), years: pension.years, scheme: p.sso },
      rent, monthlyIncome: round2(pension.monthly + rent), pvdMonthly, saving, savingGrowth,
    };
  }

  async getPlan(uid: number) {
    const [p] = await this.db.select().from(retirementPlan).where(orm.eq(retirementPlan.userId, uid));
    if (p) return p;
    await this.db.insert(retirementPlan).values({ userId: uid }).onConflictDoNothing();
    const [created] = await this.db.select().from(retirementPlan).where(orm.eq(retirementPlan.userId, uid));
    return created!;
  }

  /** Plan + live balances -> projection (dashboard and plan page). */
  async projection(uid: number) {
    const [plan, accs, hs, ls] = await Promise.all([
      this.getPlan(uid), this.accounts.list(uid), this.holdings.list(uid), this.loans.list(uid),
    ]);
    const currentAge = new Date().getFullYear() - plan.birthYear;
    // every account counts toward retirement, like every investment (the whole picture)
    const fromAccounts = accs.reduce((s, a) => s + a.balance, 0);
    // every investment counts toward retirement (the whole picture); accounts opt in
    const fromHoldings = hs.reduce((s, h) => s + (h.value ?? 0), 0);
    const yearsToRetire = Math.max(0, plan.retireAge - currentAge);
    const activeLoans = ls.filter((l) => !l.status.done);
    const a = await this.assumptions(uid, hs, accs, plan.retireAge);
    const result = projectRetirement({
      currentAge,
      retireAge: plan.retireAge,
      lifeExpectancy: plan.lifeExpectancy,
      currentAssets: fromAccounts + fromHoldings,
      preReturn: a.preReturn,
      postReturn: a.postReturn,
      // provident fund comes out of the salary before it reaches the bank: it adds to saving
      monthlySaving: a.saving.monthly + a.pvdMonthly,
      savingGrowth: a.savingGrowth.rate,
      inflation: toNum(plan.inflation),
      monthlyExpenseToday: toNum(plan.monthlyExpense),
      monthlyIncomeToday: a.monthlyIncome,
      lumpSumToday: toNum(plan.lumpSum),
      installmentByYear: installmentsByYear(activeLoans, yearsToRetire),
    });
    return { plan, currentAge, result, breakdown: { fromAccounts, fromHoldings }, assumptions: a };
  }

  async updatePlan(uid: number, b: Body) {
    await this.getPlan(uid); // make sure the row exists
    const thisYear = new Date().getFullYear();
    // an empty field takes the default its placeholder shows
    const D = RETIREMENT_PLAN_DEFAULTS;
    let birthYear = optInt(b, "birthYear") ?? D.birthYear;
    if (birthYear > 2400) birthYear -= 543; // typed in พ.ศ.
    const retireAge = optInt(b, "retireAge") ?? D.retireAge;
    const lifeExpectancy = optInt(b, "lifeExpectancy") ?? D.lifeExpectancy;
    if (birthYear < 1920 || birthYear > thisYear) fail(tr("ปีเกิดไม่ถูกต้อง", "Invalid birth year"));
    if (retireAge < thisYear - birthYear) fail(tr("อายุเกษียณต้องไม่น้อยกว่าอายุปัจจุบัน", "Retirement age can't be lower than your current age"));
    if (lifeExpectancy <= retireAge) fail(tr("อายุขัยต้องมากกว่าอายุเกษียณ", "Life expectancy must be greater than retirement age"));
    const now = new Date();
    const [row] = await this.db.update(retirementPlan).set({
      birthYear, retireAge, lifeExpectancy,
      inflation: optPct(b, "inflation") ?? String(D.inflation / 100),
      monthlyExpense: String(optNum(b, "monthlyExpense") ?? D.monthlyExpense),
      lumpSum: String(optNum(b, "lumpSum") ?? D.lumpSum),
      updatedAt: now,
      savedAt: now,
    }).where(orm.eq(retirementPlan.userId, uid)).returning();
    return row!;
  }
}
