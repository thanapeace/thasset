/**
 * Wire types shared by @thasset/api and @thasset/client.
 *
 * Everything here is what crosses HTTP as JSON: numeric DB columns stay strings ("1234.50"),
 * calendar dates are "YYYY-MM-DD" (Asia/Bangkok), timestamps are ISO strings.
 */
import type { RateTiers, RetirementResult } from "@thasset/core";

export type ISODate = string;
export type ISODateTime = string;

/* ---------- envelope ---------- */

export interface ApiResponse<T> {
  data: T;
  message: string;
  statusCode: number;
  timestamp: ISODateTime;
}

/* ---------- enums ---------- */

export type InstitutionKind = "commercial" | "specialized" | "digital" | "foreign" | "other";
export type AccountType = "savings" | "fixed" | "tax_free" | "current" | "ewallet" | "cash" | "brokerage" | "other";
export type CategoryKind = "income" | "expense";
export type TxnKind = "income" | "expense" | "transfer" | "card_payment";
export type RateProductType = "savings" | "digital_savings" | "fixed" | "tax_free" | "special_fixed";
export type RateSource = "manual" | "bot" | "seed";
export type DcaFrequency = "monthly" | "weekly";
export type InterestMethod = "reducing" | "flat";
export type LoanKind = "home" | "car" | "card_installment" | "personal" | "student" | "product" | "other";
export type AssetType = "thai_fund" | "foreign_fund" | "thai_stock" | "foreign_stock" | "etf" | "gold" | "crypto" | "bond" | "other";
export type PriceSource = "google" | "sheet" | "sec" | "manual";

/* ---------- reference data ---------- */

export interface Institution {
  id: number;
  /** null = shared list; set = added by that user. */
  userId: number | null;
  code: string;
  nameTh: string;
  nameEn: string;
  kind: InstitutionKind;
  color: string;
  sortOrder: number;
  /** has interest rates, or is used by one of the user's accounts / cards */
  hasData: boolean;
}

export interface Category {
  id: number;
  name: string;
  kind: CategoryKind;
  icon: string;
  sortOrder: number;
  archived: boolean;
}

/* ---------- accounts ---------- */

export interface Account {
  id: number;
  name: string;
  type: AccountType;
  institutionId: number | null;
  /** ISO code; the opening balance and the account's transactions are in it */
  currency: string;
  openingBalance: string;
  openingDate: ISODate;
  /** Gross annual rate as a fraction ("0.015"). */
  interestRate: string | null;
  /** deposit product the account follows (its rate updates with the rates data) */
  rateId: number | null;
  taxFree: boolean;
  note: string | null;
  archived: boolean;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export interface AccountRow extends Account {
  institution: Institution | null;
  /** in THB (0 when a foreign account has no rate yet) · used by every total */
  balance: number;
  /** in the account's own currency */
  balanceLocal: number;
  /** THB per 1 unit of `currency` (1 for THB); null when no rate is stored */
  fxRate: number | null;
  rate: number;
  yearlyInterest: number;
  /** name of the linked deposit product */
  rateProduct: string | null;
  /** DCA debited from this account per month */
  dcaMonthly: number;
}

/* ---------- loans ---------- */

export interface Loan {
  id: number;
  name: string;
  kind: LoanKind;
  lender: string | null;
  principal: string;
  annualRate: string;
  method: InterestMethod;
  termMonths: number;
  firstPaymentDate: ISODate | null;
  paymentOverride: string | null;
  cardId: number | null;
  note: string | null;
  archived: boolean;
  createdAt: ISODateTime;
}

export interface LoanStatus {
  payment: number;
  paid: number;
  remaining: number;
  balance: number;
  totalInterest: number;
  remainingInterest: number;
  lastPaymentDate: ISODate | null;
  done: boolean;
}

export interface LoanRow extends Loan {
  status: LoanStatus;
}

/* ---------- insurance ---------- */

export type { InsuranceKind, InsuranceTaxType, PremiumFrequency } from "@thasset/core";

export interface InsurancePolicy {
  id: number;
  userId: number;
  name: string;
  insurer: string | null;
  kind: import("@thasset/core").InsuranceKind;
  /** one premium payment */
  premium: string;
  frequency: import("@thasset/core").PremiumFrequency;
  sumInsured: string | null;
  startDate: ISODate;
  payYears: number | null;
  endDate: ISODate | null;
  taxType: import("@thasset/core").InsuranceTaxType;
  note: string | null;
  createdAt: ISODateTime;
}

export interface InsuranceRow extends InsurancePolicy {
  status: {
    /** cover still running */
    active: boolean;
    nextPremium: ISODate | null;
    /** premiums a year at its frequency (0 once paid up / single premium) */
    yearly: number;
    /** premiums falling in this calendar year */
    paidThisYear: number;
  };
}

/* ---------- credit cards ---------- */

export interface CreditCard {
  id: number;
  name: string;
  institutionId: number | null;
  creditLimit: string;
  statementDay: number;
  dueDay: number;
  openingBalance: string;
  interestRate: string;
  /** cash / personal-loan line on the card (cashLimit 0 = none) */
  cashLimit: string;
  cashRate: string;
  cashMinPercent: string;
  cashOpeningBalance: string;
  /** statements cut on or before this date are marked paid (status only) */
  paidStatementDate: ISODate | null;
  archived: boolean;
  createdAt: ISODateTime;
}

/** Paying only the minimum each month (BOT rules). */
export interface PayoffPlan {
  monthlyInterest: number;
  minPayment: number;
  /** months to clear; null = the minimum never covers the interest */
  months: number | null;
  totalInterest: number;
  minPercent: number;
}

export interface CardCycle {
  statementDate: ISODate;
  dueDate: ISODate;
  periodStart: ISODate;
}

export interface CardRow extends CreditCard {
  institution: Institution | null;
  outstanding: number;
  installmentBalance: number;
  installmentMonthly: number;
  available: number;
  utilization: number;
  cycle: CardCycle;
  /** the bill to pay next: the oldest closed statement not yet due and not paid off, else the open cycle */
  nextDue: CardCycle;
  /** what is left to pay on that closed statement (0 = paid); null when nextDue is the open cycle */
  nextDueAmount: number | null;
  cycleSpent: number;
  loans: LoanRow[];
  creditPlan: PayoffPlan;
  cashOutstanding: number;
  cashAvailable: number;
  cashPlan: PayoffPlan | null;
}

/* ---------- transactions ---------- */

export interface Transaction {
  id: number;
  date: ISODate;
  kind: TxnKind;
  /** in the account's currency (card entries: THB) */
  amount: string;
  /** THB value, for an account in another currency (null = `amount` is THB) */
  amountThb: string | null;
  /** a transfer between currencies: what arrived, in the destination account's currency */
  toAmount: string | null;
  /** a card charge made in another currency */
  foreignAmount: string | null;
  foreignCurrency: string | null;
  accountId: number | null;
  cardId: number | null;
  /** which line of the card: the card itself, or its cash / loan line */
  cardLine: "credit" | "cash";
  toAccountId: number | null;
  /** a DCA round: the investment the money went into (a transfer with no destination account) */
  holdingId: number | null;
  categoryId: number | null;
  note: string | null;
  createdAt: ISODateTime;
}

/** A standing monthly transfer between two accounts (posted by a daily job as a normal transfer). */
export interface RecurringTransfer {
  id: number;
  kind: "income" | "expense" | "transfer";
  /** null for an expense charged to a card */
  accountId: number | null;
  cardId: number | null;
  /** a transfer's destination */
  toAccountId: number | null;
  categoryId: number | null;
  amount: string;
  /** 1–31; in shorter months it falls on the last day */
  day: number;
  startDate: ISODate;
  /** last day it may post on; null = no end */
  endDate: ISODate | null;
  note: string | null;
  lastPostedDate: ISODate | null;
  /** next date it will post on; null once it has ended */
  nextDate: ISODate | null;
  createdAt: ISODateTime;
}

export interface CashflowMonth {
  /** "YYYY-MM" */
  month: string;
  income: number;
  expense: number;
}

export interface CategoryTotal {
  category: Category | null;
  total: number;
}

/* ---------- investments ---------- */

export interface Holding {
  id: number;
  name: string;
  assetType: AssetType;
  priceSource: PriceSource;
  googleTicker: string | null;
  secProjId: string | null;
  secFundClass: string | null;
  units: string;
  costTotal: string;
  currency: string;
  manualPrice: string | null;
  /** DCA per round, how often, and the account it's debited from */
  dcaAmount: string;
  dcaFrequency: DcaFrequency;
  dcaAccountId: number | null;
  /** weekly: ISO weekday 1 (Mon) – 7 (Sun); monthly: day of month 1–31 (31 = last day) */
  dcaDay: number | null;
  /** last day of the plan (null = no end) */
  dcaEndDate: ISODate | null;
  /** DCA per month: the amount, or weekly × 52 / 12 */
  monthlyDca: string;
  note: string | null;
  archived: boolean;
  createdAt: ISODateTime;
}

export interface HoldingRow extends Omit<Holding, "units"> {
  units: number;
  price: number;
  priceDate: ISODate | null;
  fxRate: number | null;
  /** when and where the FX rate came from ("bot", "sheet", "google"); null for THB */
  fxDate: ISODate | null;
  fxSource: string | null;
  /** price in THB; null when the FX rate is missing */
  priceThb: number | null;
  valueLocal: number;
  /** THB; null when the FX rate is missing. */
  value: number | null;
  cost: number;
  /** cost in the holding's currency (given, or THB cost ÷ today's rate); = cost for THB */
  costLocal: number | null;
  /** SEC fund dividends paid in the last 12 months (per unit, × current units, yield on today's price) */
  dividend12m: { perUnit: number; amount: number; lastDate: ISODate; times: number; yield: number | null } | null;
  /** true when the user entered costLocal (else it is derived) */
  costLocalGiven: boolean;
  /** gain from the price alone, in the holding's currency */
  gainLocal: number | null;
  gainLocalPct: number | null;
  /** THB gain from the currency move (null for THB holdings) */
  fxGain: number | null;
  gain: number | null;
  gainPct: number | null;
  /** SEC funds: how many business days after the NAV date the NAV is published */
  navLag: NavLag | null;
}

/** Bank of Thailand daily average exchange rate, THB per 1 unit. */
export interface ExchangeRate {
  currency: string;
  nameTh: string | null;
  nameEn: string | null;
  buyingSight: number | null;
  buyingTransfer: number | null;
  selling: number | null;
  mid: number | null;
  previousMid: number | null;
}

export interface ExchangeRateBoard {
  date: ISODate | null;
  previous: ISODate | null;
  rows: ExchangeRate[];
}

export interface SaveHoldingResult {
  id: number;
  /** Set when the price source is not manual. */
  refresh?: { ok: true; price: number; date: ISODate } | { ok: false; error: string };
}

/** A US-listed stock / ETF from ticker search. */
export interface UsSymbol {
  symbol: string;
  name: string;
  /** Google Finance exchange code */
  exchange: string;
  etf: boolean;
}

export interface SecFund {
  projId: string;
  abbr: string;
  nameTh: string | null;
  nameEn: string | null;
  company: string | null;
  fundClass: string | null;
  status: string | null;
}

/* ---------- deposit rates ---------- */

export interface InterestRate {
  id: number;
  /** null = shared (seed / BOT); set = the user's own row. */
  userId: number | null;
  institutionId: number;
  product: string;
  productType: RateProductType;
  termMonths: number | null;
  rate: string;
  minDeposit: string | null;
  maxDeposit: string | null;
  conditions: string | null;
  /** other product the bank requires alongside */
  requires: string | null;
  source: RateSource;
  sourceUrl: string | null;
  effectiveDate: ISODate | null;
  updatedAt: ISODateTime;
}

/** One section of a product's full details (as the BOT comparison export lists them). */
export interface RateDetailSection {
  title: string;
  items: { label: string; value: string }[];
}

export interface RateDetails {
  id: number;
  product: string;
  sourceUrl: string | null;
  sections: RateDetailSection[];
}

export interface RateRow extends InterestRate {
  institution: Institution;
  /** last day new accounts can be opened, read from the bank's wording; null = no end given */
  openUntil: ISODate | null;
  /** balance tiers from the conditions ("ขึ้นกับยอดเงินฝาก"); `rate` is then the best rate a balance can get */
  tiers: RateTiers | null;
}

/* ---------- retirement ---------- */

export interface RetirementPlan {
  id: number;
  birthYear: number;
  retireAge: number;
  lifeExpectancy: number;
  inflation: string;
  monthlyExpense: string;
  lumpSum: string;
  updatedAt: ISODateTime;
  /** When the user last saved the plan; null = never (the fields show placeholders, defaults apply). */
  savedAt: ISODateTime | null;
}

/** What a plan uses until the user saves one, and for any field left empty (the form's placeholders). */
export const RETIREMENT_PLAN_DEFAULTS = {
  birthYear: 1990,
  retireAge: 60,
  lifeExpectancy: 90,
  /** percent */
  inflation: 2,
  monthlyExpense: 40000,
  lumpSum: 1000000,
} as const;

export interface RetirementAssumptions {
  /** value-weighted expected return of the retirement money (investments + retirement accounts) */
  preReturn: number;
  /** how many baht that average is based on; 0 = nothing invested yet (deposit rate used) */
  preBasis: number;
  /** after-tax typical 12-month fixed deposit rate: low-risk money in retirement */
  postReturn: number;
  /** gross median of the official 12-month fixed rates, and how many banks */
  fixed12: { median: number | null; count: number };
  /** social security old-age pension per month (today's money) */
  pension: { monthly: number; years: number; scheme: string };
  /** rent received per month (last 12 months, rent categories) */
  rent: number;
  /** pension + rent */
  monthlyIncome: number;
  /** provident fund: your monthly contribution, added to monthly saving */
  pvdMonthly: number;
  /**
   * money put aside each month: average income − expense over the months with transactions
   * (last 12), else the monthly DCA of the investments, else nothing yet
   */
  saving: { monthly: number; basis: "cashflow" | "dca" | "none"; months: number };
  /** yearly rise of that saving: salary over the last 12 months vs the 12 before (0–10%), else 3% */
  savingGrowth: { rate: number; basis: "salary" | "default" };
}

export interface RetirementProjection {
  plan: RetirementPlan;
  currentAge: number;
  result: RetirementResult;
  breakdown: { fromAccounts: number; fromHoldings: number };
  /** Returns and retirement income worked out from the user's data (not typed in). */
  assumptions: RetirementAssumptions;
  /** Average monthly income − expense over the last 3 months with activity. */
}

/* ---------- jobs & settings ---------- */

export interface JobResult {
  ok: boolean;
  updated: number;
  failed: { name: string; error: string }[];
  message: string;
}

export interface JobRun {
  id: number;
  job: string;
  ok: boolean;
  message: string | null;
  details: unknown;
  ranAt: ISODateTime;
}

export type DataSourceKey = "google" | "sheet" | "sec" | "bot";

/** The user's Google Sheet for prices (GOOGLEFINANCE, published as CSV). */
/** Result of an admin importing a deposit comparison table. */
export interface RateImportResult {
  saved: number;
  /** institutions that weren't in the list and were added */
  newInstitutions: string[];
  /** old shared manual rates removed ("replace" was ticked) */
  removed: number;
  skipped: { line: number; reason: "no_product" | "no_rate" | "many_banks" | "foreign_currency" | "not_deposit" }[];
}

export interface PriceSheetStatus {
  /** saved link, or null */
  url: string | null;
  /** tab-separated rows to paste at A1: the user's "sheet" holdings + their currencies */
  template: string;
  /** holdings priced from the sheet */
  holdings: number;
  /** prices read from the sheet just now (null when no link or it failed) */
  found: number | null;
  /** tickers of sheet holdings that the sheet doesn't have yet */
  missing: string[];
  error: string | null;
  /** holdings with a Google ticker that can be switched to / from the sheet here */
  choices: { id: number; name: string; ticker: string; useSheet: boolean }[];
}

export interface DataSource {
  key: DataSourceKey;
  name: string;
  ok: boolean;
  note: string;
}

/* ---------- auth ---------- */

/** The signed-in account. Guests have no username (their browser holds the only key). */
export interface Me {
  id: number;
  username: string | null;
  /** from Google, when linked */
  email: string | null;
  /** username, else email */
  displayName: string | null;
  isGuest: boolean;
  /** has a password (Google-only accounts don't) */
  hasPassword: boolean;
  /** signed in / linked with Google */
  google: boolean;
  /** Manages server-wide settings (data-source keys, shared rates/banks). */
  isAdmin: boolean;
}

/** A data-source API key, as the Settings page sees it (never the key itself). */
export type IntegrationKey = "sec" | "sec_secondary" | "bot" | "google_client_id" | "google_client_secret";

/** Sign-in options the login page can offer. */
export interface AuthProviders {
  /** Google OAuth client id (public), or null when not set up */
  googleClientId: string | null;
}

/** Body for POST /auth/google: the code Google returned to the client's callback. */
export interface GoogleSignIn {
  code: string;
  redirectUri: string;
  codeVerifier: string;
  nonce: string;
}
export interface Integration {
  key: IntegrationKey;
  configured: boolean;
  /** Set by an env var on the server: read-only here. */
  fromEnv: boolean;
  /** Last 4 characters, for recognising which key is saved. */
  hint: string | null;
}

/** What the server sends the US SEC as its User-Agent (admin only). */
export interface EdgarContact {
  contact: string | null;
  /** Set by an env var on the server: read-only here. */
  fromEnv: boolean;
}

/** Result of testing the stock screener's data sources from the server. */
export interface SourceCheck {
  ok: boolean;
  message: string;
}

export interface LoginResponse {
  token: string;
  /** Seconds. */
  maxAge: number;
}

/**
 * Category icon keys, stored in categories.icon. The client maps each to a Phosphor icon
 * (components/CategoryIcon); the API rejects anything else.
 */
export const CATEGORY_ICON_KEYS = [
  // income
  "briefcase", "gift", "puzzle", "sprout", "rent", "refund", "coins", "piggy-bank", "chart",
  // spending
  "food", "coffee", "groceries", "train", "car", "fuel", "home", "bulb", "phone", "shopping",
  "clothes", "health", "shield", "books", "travel", "game", "family", "baby", "pet", "heart",
  "receipt", "bank", "tools", "other",
] as const;
export type CategoryIconKey = (typeof CATEGORY_ICON_KEYS)[number];
export const isCategoryIcon = (v: string): v is CategoryIconKey => (CATEGORY_ICON_KEYS as readonly string[]).includes(v);

/* ---------- tax ---------- */

export type IncomeKind = "salary" | "freelance" | "business";
export type SsoScheme = "s33" | "s39" | "s40" | "none";

export interface TaxProfile {
  kind: IncomeKind;
  annualIncome: number;
  /** provident fund, % of salary */
  pvdPercent: number;
  sso: SsoScheme;
  /** yearly; null = typical for the scheme */
  ssoAmount: number | null;
  otherDeductions: number;
  withheld: number;
  children?: number;
  /** 2nd child onward born 2018+ */
  childrenBonus?: number;
  parents?: number;
  /** null / missing = use the amount found in the user's data */
  rmf?: number | null;
  thaiEsg?: number | null;
  mortgageInterest?: number | null;
  donations?: number | null;
  donationsDouble?: number;
  /** premiums paid this year */
  lifeInsurance?: number | null;
  healthInsurance?: number | null;
  parentsHealthInsurance?: number | null;
  pensionInsurance?: number | null;
  /** Easy e-Receipt: general shops, community enterprise / OTOP shops */
  easyReceipt?: number;
  easyReceiptCommunity?: number;
}

/** Deductions estimated from the user's records (null = nothing found). */
export interface TaxDataDeductions {
  /** RMF holdings: monthly DCA × 12 */
  rmf: number | null;
  /** ThaiESG holdings: monthly DCA × 12 */
  thaiEsg: number | null;
  /** this year's expenses in a mortgage-interest category */
  mortgageInterest: number | null;
  /** this year's expenses in a donation category */
  donations: number | null;
  /** premiums paid that year on the insurance page, by deduction */
  lifeInsurance?: number | null;
  healthInsurance?: number | null;
  parentsHealthInsurance?: number | null;
  pensionInsurance?: number | null;
}

/** One saved tax year, for the history table. */
export interface TaxYearRow {
  year: number;
  income: number;
  taxable: number;
  tax: number;
  effectiveRate: number;
  withheld: number;
  /** > 0 to pay when filing · < 0 refund */
  balance: number;
}

export interface TaxSummary {
  /** the tax year shown */
  year: number;
  /** false: profile is an estimate from recorded income */
  saved: boolean;
  /** income recorded that year (this year: the last 12 months) */
  incomeFromData: number;
  /** every year with saved data, newest first */
  history: TaxYearRow[];
  profile: TaxProfile;
  fromData: TaxDataDeductions;
  result: {
    income: number; expenses: number; personal: number; sso: number; pvd: number; other: number;
    children: number; parents: number; mortgage: number; rmf: number; thaiEsg: number; donations: number;
    lifeInsurance: number; healthInsurance: number; parentsHealthInsurance: number; pensionInsurance: number; easyReceipt: number;
    totalDeductions: number; taxable: number;
    /** to = null for the open-ended top band */
    bands: { from: number; to: number | null; rate: number; amount: number; tax: number }[];
    bracketTax: number; minimumTax: number; tax: number; marginalRate: number; effectiveRate: number;
    monthly: number; withheld: number; balance: number;
  };
}

/* ---------- Thai fund detail (SEC Thailand) ---------- */

export interface SecFundProfile {
  companyEn: string | null;
  policy: string | null;
  investmentPolicy: string | null;
  managementStyle: string | null;
  country: string | null;
  feederMaster: string | null;
  feederCountry: string | null;
  fxHedging: string | null;
  initDate: ISODate | null;
  retailType: string | null;
  taxIncentive: string | null;
  classDescription: string | null;
}

/**
 * When a fund's NAV comes out. Thai funds publish day T's NAV on the next business day (T+1);
 * funds that invest abroad wait for the foreign prices, so they come one day later (T+2).
 * SEC invest_country_flag: 1 = abroad, 3 = Thailand, 4 = Thailand and abroad.
 */
export type NavLag = "T+1" | "T+2";
export function navLag(p: Pick<SecFundProfile, "country" | "feederMaster"> | null | undefined): NavLag | null {
  if (!p) return null;
  if (p.country === "1" || p.feederMaster) return "T+2";
  return p.country === "3" || p.country === "4" ? "T+1" : null;
}

export interface SecFactsheet {
  asOf: ISODate | null;
  risk: { level: number | null; code: string | null; description: string | null } | null;
  returns: { period: string; fund: number | null; benchmark: number | null; volatility: number | null; benchmarkVolatility: number | null }[];
  fees: { name: string; max: number | null; actual: number | null }[];
  allocation: { name: string; percent: number }[];
  topHoldings: { name: string; percent: number }[];
  benchmarks: string[];
  urls: { factsheet: string | null; prospectus: string | null };
}

export interface SecFundDetail {
  projId: string;
  fundClass: string | null;
  classes: string[];
  abbr: string;
  nameTh: string | null;
  nameEn: string | null;
  company: string | null;
  status: string | null;
  profile: SecFundProfile | null;
  factsheet: SecFactsheet | null;
  factsheetError: string | null;
  dividends: { fundClass: string; payDate: ISODate; perUnit: number }[];
}

/**
 * The app's timezone (dates, "today", month boundaries, schedules). APP_TIMEZONE wins; then TZ, except on Vercel
 * where TZ is reserved and fixed to UTC; else Asia/Bangkok. Apply it at process start with `process.env.TZ = …`.
 */
export function appTimezone(env: Record<string, string | undefined>): string {
  const tz = env.APP_TIMEZONE || (env.VERCEL ? undefined : env.TZ);
  return tz && !tz.startsWith(":") ? tz : "Asia/Bangkok";
}
