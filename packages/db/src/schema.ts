import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean, date, integer, jsonb, numeric, pgEnum, pgTable, primaryKey, serial, text, timestamp, unique, uniqueIndex, index,
} from "drizzle-orm/pg-core";

const money = (name: string) => numeric(name, { precision: 16, scale: 2 });
const rate = (name: string) => numeric(name, { precision: 8, scale: 6 });
const qty = (name: string) => numeric(name, { precision: 20, scale: 6 });
const created = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updated = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();

export const institutionKind = pgEnum("institution_kind", ["commercial", "specialized", "digital", "foreign", "other"]);
export const accountType = pgEnum("account_type", ["savings", "fixed", "tax_free", "current", "ewallet", "cash", "brokerage", "other"]);
export const categoryKind = pgEnum("category_kind", ["income", "expense"]);
export const txnKind = pgEnum("txn_kind", ["income", "expense", "transfer", "card_payment"]);
export const rateProductType = pgEnum("rate_product_type", ["savings", "digital_savings", "fixed", "tax_free", "special_fixed"]);
export const rateSource = pgEnum("rate_source", ["manual", "bot", "seed"]);
export const dcaFrequency = pgEnum("dca_frequency", ["monthly", "weekly"]);
/** which line of a card a transaction uses: the credit card itself, or its cash / personal-loan line */
export const cardLine = pgEnum("card_line", ["credit", "cash"]);
export const interestMethod = pgEnum("interest_method", ["reducing", "flat"]);
export const loanKind = pgEnum("loan_kind", ["home", "car", "card_installment", "personal", "student", "product", "other"]);
export const assetType = pgEnum("asset_type", ["thai_fund", "foreign_fund", "thai_stock", "foreign_stock", "etf", "gold", "crypto", "bond", "other"]);
/** google = Google Finance page, sheet = the user's published Google Sheet (GOOGLEFINANCE), sec = SEC NAV. */
export const insuranceKind = pgEnum("insurance_kind", ["life", "health", "accident", "critical_illness", "pension", "savings", "car", "home", "travel", "other"]);
export const premiumFrequency = pgEnum("premium_frequency", ["monthly", "quarterly", "semiannual", "annual", "single"]);
/** the tax deduction a policy's premiums count toward */
export const insuranceTaxType = pgEnum("insurance_tax_type", ["none", "life", "health", "parents_health", "pension"]);
export const priceSource = pgEnum("price_source", ["google", "sec", "manual", "sheet"]);

/** Guests have no username/password; registering fills them in and keeps the data. */
export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  /** Lowercase login name; null for a guest. */
  username: text("username").unique(),
  /** scrypt$salt$hash; null for a guest or a Google-only account. */
  passwordHash: text("password_hash"),
  /** Google account id ("sub"); accounts are matched on this, never on email. */
  googleSub: text("google_sub").unique(),
  /** From Google, for display. */
  email: text("email"),
  isAdmin: boolean("is_admin").notNull().default(false),
  /** Bumped on password change: tokens carry it, so older sessions stop working. */
  tokenVersion: integer("token_version").notNull().default(0),
  createdAt: created(),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Owner column for per-user data; deleting the user deletes the rows. */
const owner = () => integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" });
/** Optional owner: null = shared reference data (seed / BOT), set = added by that user. */
const sharedOrOwner = () => integer("user_id").references(() => users.id, { onDelete: "cascade" });

export const institutions = pgTable("institutions", {
  id: serial("id").primaryKey(),
  userId: sharedOrOwner(),
  code: text("code").notNull(),
  nameTh: text("name_th").notNull(),
  nameEn: text("name_en").notNull(),
  kind: institutionKind("kind").notNull().default("commercial"),
  color: text("color").notNull().default("#525252"),
  sortOrder: integer("sort_order").notNull().default(100),
}, (t) => [unique("institutions_user_code").on(t.userId, t.code).nullsNotDistinct()]);

export const accounts = pgTable("accounts", {
  id: serial("id").primaryKey(),
  userId: owner(),
  name: text("name").notNull(),
  type: accountType("type").notNull().default("savings"),
  institutionId: integer("institution_id").references(() => institutions.id, { onDelete: "set null" }),
  /** ISO code; the opening balance and every amount on this account are in it (THB totals convert at BOT rates) */
  currency: text("currency").notNull().default("THB"),
  openingBalance: money("opening_balance").notNull().default("0"),
  openingDate: date("opening_date", { mode: "string" }).notNull().default(sql`CURRENT_DATE`),
  /** Gross annual rate as a fraction, e.g. 0.015 (typed in, or a copy of the linked rate) */
  interestRate: rate("interest_rate"),
  /** Deposit product this account follows; its rate updates with the rates data. */
  rateId: integer("rate_id").references((): AnyPgColumn => interestRates.id, { onDelete: "set null" }),
  taxFree: boolean("tax_free").notNull().default(false),
  note: text("note"),
  archived: boolean("archived").notNull().default(false),
  createdAt: created(),
  updatedAt: updated(),
});

export const creditCards = pgTable("credit_cards", {
  id: serial("id").primaryKey(),
  userId: owner(),
  name: text("name").notNull(),
  institutionId: integer("institution_id").references(() => institutions.id, { onDelete: "set null" }),
  creditLimit: money("credit_limit").notNull().default("0"),
  statementDay: integer("statement_day").notNull().default(25),
  dueDay: integer("due_day").notNull().default(10),
  openingBalance: money("opening_balance").notNull().default("0"),
  /** Default card interest, 16%/yr cap in Thailand. */
  interestRate: rate("interest_rate").notNull().default("0.16"),
  /** Cash / personal-loan line on the same card (0 = none): its own limit, rate (≤ 25%/yr), minimum payment */
  cashLimit: money("cash_limit").notNull().default("0"),
  cashRate: rate("cash_rate").notNull().default("0.25"),
  cashMinPercent: rate("cash_min_percent").notNull().default("0.03"),
  cashOpeningBalance: money("cash_opening_balance").notNull().default("0"),
  /** Statements cut on or before this date are marked paid (status only · the balance owed is unchanged). */
  paidStatementDate: date("paid_statement_date", { mode: "string" }),
  archived: boolean("archived").notNull().default(false),
  createdAt: created(),
});

export const categories = pgTable("categories", {
  id: serial("id").primaryKey(),
  userId: owner(),
  name: text("name").notNull(),
  kind: categoryKind("kind").notNull(),
  icon: text("icon").notNull().default("other"),
  sortOrder: integer("sort_order").notNull().default(100),
  archived: boolean("archived").notNull().default(false),
}, (t) => [uniqueIndex("categories_user_name_kind").on(t.userId, t.name, t.kind)]);

export const transactions = pgTable("transactions", {
  id: serial("id").primaryKey(),
  userId: owner(),
  date: date("date", { mode: "string" }).notNull(),
  kind: txnKind("kind").notNull(),
  /** in the account's currency (cards: THB, what the bank bills) */
  amount: money("amount").notNull(),
  /** THB value at the day's rate, for an account in another currency (null = `amount` is THB) */
  amountThb: money("amount_thb"),
  /** a transfer into an account in another currency: what arrives there, in its currency (null = `amount`) */
  toAmount: money("to_amount"),
  /** a card charge made in another currency: the original amount and currency (`amount` is the THB billed) */
  foreignAmount: money("foreign_amount"),
  foreignCurrency: text("foreign_currency"),
  /** Source account (income: destination) */
  accountId: integer("account_id").references(() => accounts.id, { onDelete: "cascade" }),
  /** Card charged (expense) or card paid (card_payment) */
  cardId: integer("card_id").references(() => creditCards.id, { onDelete: "cascade" }),
  cardLine: cardLine("card_line").notNull().default("credit"),
  /** Destination account for a transfer */
  toAccountId: integer("to_account_id").references(() => accounts.id, { onDelete: "cascade" }),
  categoryId: integer("category_id").references(() => categories.id, { onDelete: "set null" }),
  /** a DCA round (kind transfer, no destination account): the investment the money went into */
  holdingId: integer("holding_id").references((): AnyPgColumn => holdings.id, { onDelete: "set null" }),
  note: text("note"),
  createdAt: created(),
}, (t) => [index("transactions_user_date").on(t.userId, t.date), index("transactions_account").on(t.accountId), index("transactions_card").on(t.cardId)]);

/**
 * A standing monthly transaction: income into an account, an expense from an account or credit card, or
 * a transfer between two accounts (`kind`). A daily job posts it as an ordinary transaction on `day` of each month (the month's last day when it is shorter), from
 * `startDate` up to `endDate` (null = no end). `lastPostedDate` is the last date posted, so a missed
 * run catches up and nothing posts twice.
 */
export const recurringTransfers = pgTable("recurring_transfers", {
  id: serial("id").primaryKey(),
  userId: owner(),
  /** income, expense or transfer (never card_payment) */
  kind: txnKind("kind").notNull().default("transfer"),
  /** the account money comes from (income: goes into); null for an expense charged to a card */
  accountId: integer("account_id").references(() => accounts.id, { onDelete: "cascade" }),
  /** an expense charged to this card's credit line */
  cardId: integer("card_id").references(() => creditCards.id, { onDelete: "cascade" }),
  /** a transfer's destination account */
  toAccountId: integer("to_account_id").references(() => accounts.id, { onDelete: "cascade" }),
  categoryId: integer("category_id").references(() => categories.id, { onDelete: "set null" }),
  amount: money("amount").notNull(),
  /** 1–31; 31 = the last day of every month */
  day: integer("day").notNull(),
  startDate: date("start_date", { mode: "string" }).notNull(),
  endDate: date("end_date", { mode: "string" }),
  note: text("note"),
  lastPostedDate: date("last_posted_date", { mode: "string" }),
  createdAt: created(),
}, (t) => [index("recurring_transfers_user").on(t.userId)]);

export const loans = pgTable("loans", {
  id: serial("id").primaryKey(),
  userId: owner(),
  name: text("name").notNull(),
  kind: loanKind("kind").notNull().default("other"),
  lender: text("lender"),
  principal: money("principal").notNull(),
  annualRate: rate("annual_rate").notNull().default("0"),
  method: interestMethod("method").notNull().default("reducing"),
  termMonths: integer("term_months").notNull(),
  firstPaymentDate: date("first_payment_date", { mode: "string" }),
  paymentOverride: money("payment_override"),
  /** Installments billed to a credit card (ผ่อน 0%). */
  cardId: integer("card_id").references(() => creditCards.id, { onDelete: "set null" }),
  note: text("note"),
  archived: boolean("archived").notNull().default(false),
  createdAt: created(),
});

/** Insurance policies: premiums, cover, and the tax deduction they count toward. */
export const insurancePolicies = pgTable("insurance_policies", {
  id: serial("id").primaryKey(),
  userId: owner(),
  name: text("name").notNull(),
  insurer: text("insurer"),
  kind: insuranceKind("kind").notNull().default("other"),
  /** one premium payment */
  premium: money("premium").notNull(),
  frequency: premiumFrequency("frequency").notNull().default("annual"),
  sumInsured: money("sum_insured"),
  /** first premium */
  startDate: date("start_date", { mode: "string" }).notNull(),
  /** years of premiums (null: until the cover ends) */
  payYears: integer("pay_years"),
  /** cover ends (null: no end) */
  endDate: date("end_date", { mode: "string" }),
  taxType: insuranceTaxType("tax_type").notNull().default("none"),
  note: text("note"),
  createdAt: created(),
}, (t) => [index("insurance_policies_user").on(t.userId)]);

export const interestRates = pgTable("interest_rates", {
  id: serial("id").primaryKey(),
  userId: sharedOrOwner(),
  institutionId: integer("institution_id").notNull().references(() => institutions.id, { onDelete: "cascade" }),
  product: text("product").notNull(),
  productType: rateProductType("product_type").notNull(),
  termMonths: integer("term_months"),
  /** Gross annual rate as a fraction */
  rate: rate("rate").notNull(),
  minDeposit: money("min_deposit"),
  maxDeposit: money("max_deposit"),
  conditions: text("conditions"),
  /** other product the bank requires alongside (BOT: "ต้องซื้อ / ใช้ผลิตภัณฑ์อื่นควบคู่") */
  requires: text("requires"),
  /** every field of the product as the source lists it, in sections (BOT export: fees, conditions, insurance …) */
  details: jsonb("details").$type<{ title: string; items: { label: string; value: string }[] }[]>(),
  source: rateSource("source").notNull().default("manual"),
  sourceUrl: text("source_url"),
  effectiveDate: date("effective_date", { mode: "string" }),
  updatedAt: updated(),
}, (t) => [unique("interest_rates_key").on(t.userId, t.institutionId, t.product, t.termMonths, t.source).nullsNotDistinct()]);

export const holdings = pgTable("holdings", {
  id: serial("id").primaryKey(),
  userId: owner(),
  name: text("name").notNull(),
  assetType: assetType("asset_type").notNull().default("thai_fund"),
  priceSource: priceSource("price_source").notNull().default("manual"),
  /** Google Finance ticker, e.g. "PTT:BKK", "VOO:NYSEARCA" */
  googleTicker: text("google_ticker"),
  /** SEC Thailand project id (proj_id) and optional share class */
  secProjId: text("sec_proj_id"),
  secFundClass: text("sec_fund_class"),
  units: qty("units").notNull().default("0"),
  /** total cost in THB (what the money cost in baht, FX at purchase included) */
  costTotal: money("cost_total").notNull().default("0"),
  /** total cost in the holding's own currency (non-THB holdings); null = not given */
  costLocal: money("cost_local"),
  currency: text("currency").notNull().default("THB"),
  manualPrice: qty("manual_price"),
  /** DCA amount per round (THB), how often, and the account it's debited from */
  dcaAmount: money("dca_amount").notNull().default("0"),
  dcaFrequency: dcaFrequency("dca_frequency").notNull().default("monthly"),
  dcaAccountId: integer("dca_account_id").references(() => accounts.id, { onDelete: "set null" }),
  /** weekly: ISO weekday 1 (Mon) – 7 (Sun); monthly: day of month 1–31 (31 = the last day) */
  dcaDay: integer("dca_day"),
  /** last day of the DCA plan; after it the DCA no longer counts (null = no end) */
  dcaEndDate: date("dca_end_date"),
  /** DCA rounds up to this date are settled (posted, or before the plan was set); null = none yet, see postDca */
  dcaPostedThrough: date("dca_posted_through", { mode: "string" }),
  /** DCA per month (THB): the amount, or weekly × 52 / 12 — kept for totals, tax and retirement */
  monthlyDca: money("monthly_dca").notNull().default("0"),
  note: text("note"),
  archived: boolean("archived").notNull().default(false),
  createdAt: created(),
});

export const prices = pgTable("prices", {
  id: serial("id").primaryKey(),
  holdingId: integer("holding_id").notNull().references(() => holdings.id, { onDelete: "cascade" }),
  date: date("date", { mode: "string" }).notNull(),
  price: qty("price").notNull(),
  currency: text("currency").notNull().default("THB"),
  source: priceSource("source").notNull(),
  fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("prices_holding_date").on(t.holdingId, t.date)]);

export const fxRates = pgTable("fx_rates", {
  id: serial("id").primaryKey(),
  currency: text("currency").notNull(),
  date: date("date", { mode: "string" }).notNull(),
  /** THB per 1 unit of currency */
  rate: qty("rate").notNull(),
  /** "bot" (Bank of Thailand), "sheet" or "google" */
  source: text("source").notNull().default("google"),
}, (t) => [uniqueIndex("fx_currency_date").on(t.currency, t.date)]);

/** Bank of Thailand daily average exchange rates (all currencies), THB per 1 unit. */
export const exchangeRates = pgTable("exchange_rates", {
  id: serial("id").primaryKey(),
  date: date("date", { mode: "string" }).notNull(),
  currency: text("currency").notNull(),
  nameTh: text("name_th"),
  nameEn: text("name_en"),
  buyingSight: qty("buying_sight"),
  buyingTransfer: qty("buying_transfer"),
  selling: qty("selling"),
  mid: qty("mid"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("exchange_rates_key").on(t.currency, t.date)]);

export const retirementPlan = pgTable("retirement_plan", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().unique().references(() => users.id, { onDelete: "cascade" }),
  birthYear: integer("birth_year").notNull().default(1990),
  retireAge: integer("retire_age").notNull().default(60),
  lifeExpectancy: integer("life_expectancy").notNull().default(90),
  inflation: rate("inflation").notNull().default("0.02"),
  monthlyExpense: money("monthly_expense").notNull().default("40000"),
  lumpSum: money("lump_sum").notNull().default("1000000"),
  updatedAt: updated(),
  /** null until the user saves the plan: the form then shows placeholders instead of these defaults */
  savedAt: timestamp("saved_at", { withTimezone: true }),
});

export const jobRuns = pgTable("job_runs", {
  id: serial("id").primaryKey(),
  /** null = scheduled run; set = triggered by that user. */
  userId: sharedOrOwner(),
  job: text("job").notNull(),
  ok: boolean("ok").notNull(),
  message: text("message"),
  details: jsonb("details"),
  ranAt: timestamp("ran_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Server settings set from the app instead of .env: generated session secret, password hash,
 * data-source API keys. Keys: see SETTING in ./settings.ts. Env vars, when set, take precedence.
 */
export const appSettings = pgTable("app_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Per-user preferences (e.g. the published Google Sheet used for prices). */
export const userSettings = pgTable("user_settings", {
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  key: text("key").notNull(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.userId, t.key] })]);

/** US-listed stocks & ETFs (Nasdaq Trader symbol directory, refreshed daily): ticker search. */
export const symbols = pgTable("symbols", {
  id: serial("id").primaryKey(),
  symbol: text("symbol").notNull(),
  name: text("name").notNull(),
  /** Google Finance exchange code: NASDAQ, NYSE, NYSEARCA, NYSEAMERICAN, BATS */
  exchange: text("exchange").notNull(),
  etf: boolean("etf").notNull().default(false),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [unique("symbols_key").on(t.symbol, t.exchange), index("symbols_name").on(t.name)]);

/** SEC Thailand fund list (active funds, one row per share class), synced daily for search. */
export const secFunds = pgTable("sec_funds", {
  id: serial("id").primaryKey(),
  projId: text("proj_id").notNull(),
  /** "" for single-class funds */
  fundClass: text("fund_class").notNull().default(""),
  abbr: text("abbr").notNull(),
  nameTh: text("name_th"),
  nameEn: text("name_en"),
  company: text("company"),
  status: text("status"),
  /** policy, management style, feeder fund, FX hedging … (SecFundProfile) */
  profile: jsonb("profile"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("sec_funds_key").on(t.projId, t.fundClass), index("sec_funds_abbr").on(t.abbr)]);

/** Dividends SEC Thailand reports per fund class (baht per unit), refreshed with prices. */
export const secDividends = pgTable("sec_dividends", {
  id: serial("id").primaryKey(),
  projId: text("proj_id").notNull(),
  fundClass: text("fund_class").notNull().default(""),
  bookCloseDate: date("book_close_date", { mode: "string" }),
  payDate: date("pay_date", { mode: "string" }).notNull(),
  perUnit: qty("per_unit").notNull(),
}, (t) => [uniqueIndex("sec_dividends_key").on(t.projId, t.fundClass, t.payDate)]);
