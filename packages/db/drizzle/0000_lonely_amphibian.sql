CREATE TYPE "public"."account_type" AS ENUM('savings', 'fixed', 'tax_free', 'current', 'ewallet', 'cash', 'brokerage', 'other');--> statement-breakpoint
CREATE TYPE "public"."asset_type" AS ENUM('thai_fund', 'foreign_fund', 'thai_stock', 'foreign_stock', 'etf', 'gold', 'crypto', 'bond', 'other');--> statement-breakpoint
CREATE TYPE "public"."category_kind" AS ENUM('income', 'expense');--> statement-breakpoint
CREATE TYPE "public"."institution_kind" AS ENUM('commercial', 'specialized', 'digital', 'foreign', 'other');--> statement-breakpoint
CREATE TYPE "public"."interest_method" AS ENUM('reducing', 'flat');--> statement-breakpoint
CREATE TYPE "public"."loan_kind" AS ENUM('home', 'car', 'card_installment', 'personal', 'student', 'product', 'other');--> statement-breakpoint
CREATE TYPE "public"."price_source" AS ENUM('google', 'sec', 'manual');--> statement-breakpoint
CREATE TYPE "public"."rate_product_type" AS ENUM('savings', 'digital_savings', 'fixed', 'tax_free', 'special_fixed');--> statement-breakpoint
CREATE TYPE "public"."rate_source" AS ENUM('manual', 'bot', 'seed');--> statement-breakpoint
CREATE TYPE "public"."txn_kind" AS ENUM('income', 'expense', 'transfer', 'card_payment');--> statement-breakpoint
CREATE TABLE "accounts" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"type" "account_type" DEFAULT 'savings' NOT NULL,
	"institution_id" integer,
	"account_no_last4" text,
	"opening_balance" numeric(16, 2) DEFAULT '0' NOT NULL,
	"opening_date" date DEFAULT CURRENT_DATE NOT NULL,
	"interest_rate" numeric(8, 6),
	"tax_free" boolean DEFAULT false NOT NULL,
	"for_retirement" boolean DEFAULT false NOT NULL,
	"note" text,
	"archived" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "categories" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"kind" "category_kind" NOT NULL,
	"icon" text DEFAULT '•' NOT NULL,
	"sort_order" integer DEFAULT 100 NOT NULL,
	"archived" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "credit_cards" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"institution_id" integer,
	"last4" text,
	"credit_limit" numeric(16, 2) DEFAULT '0' NOT NULL,
	"statement_day" integer DEFAULT 25 NOT NULL,
	"due_day" integer DEFAULT 10 NOT NULL,
	"opening_balance" numeric(16, 2) DEFAULT '0' NOT NULL,
	"interest_rate" numeric(8, 6) DEFAULT '0.16' NOT NULL,
	"archived" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fx_rates" (
	"id" serial PRIMARY KEY NOT NULL,
	"currency" text NOT NULL,
	"date" date NOT NULL,
	"rate" numeric(20, 6) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "holdings" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"asset_type" "asset_type" DEFAULT 'thai_fund' NOT NULL,
	"price_source" "price_source" DEFAULT 'manual' NOT NULL,
	"google_ticker" text,
	"sec_proj_id" text,
	"sec_fund_class" text,
	"units" numeric(20, 6) DEFAULT '0' NOT NULL,
	"cost_total" numeric(16, 2) DEFAULT '0' NOT NULL,
	"currency" text DEFAULT 'THB' NOT NULL,
	"manual_price" numeric(20, 6),
	"monthly_dca" numeric(16, 2) DEFAULT '0' NOT NULL,
	"expected_return" numeric(8, 6),
	"for_retirement" boolean DEFAULT true NOT NULL,
	"note" text,
	"archived" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "institutions" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"name_th" text NOT NULL,
	"name_en" text NOT NULL,
	"kind" "institution_kind" DEFAULT 'commercial' NOT NULL,
	"color" text DEFAULT '#525252' NOT NULL,
	"sort_order" integer DEFAULT 100 NOT NULL,
	CONSTRAINT "institutions_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "interest_rates" (
	"id" serial PRIMARY KEY NOT NULL,
	"institution_id" integer NOT NULL,
	"product" text NOT NULL,
	"product_type" "rate_product_type" NOT NULL,
	"term_months" integer,
	"rate" numeric(8, 6) NOT NULL,
	"min_deposit" numeric(16, 2),
	"max_deposit" numeric(16, 2),
	"conditions" text,
	"source" "rate_source" DEFAULT 'manual' NOT NULL,
	"source_url" text,
	"effective_date" date,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "interest_rates_key" UNIQUE NULLS NOT DISTINCT("institution_id","product","term_months","source")
);
--> statement-breakpoint
CREATE TABLE "job_runs" (
	"id" serial PRIMARY KEY NOT NULL,
	"job" text NOT NULL,
	"ok" boolean NOT NULL,
	"message" text,
	"details" jsonb,
	"ran_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "loans" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"kind" "loan_kind" DEFAULT 'other' NOT NULL,
	"lender" text,
	"principal" numeric(16, 2) NOT NULL,
	"annual_rate" numeric(8, 6) DEFAULT '0' NOT NULL,
	"method" "interest_method" DEFAULT 'reducing' NOT NULL,
	"term_months" integer NOT NULL,
	"first_payment_date" date,
	"payment_override" numeric(16, 2),
	"card_id" integer,
	"note" text,
	"archived" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "prices" (
	"id" serial PRIMARY KEY NOT NULL,
	"holding_id" integer NOT NULL,
	"date" date NOT NULL,
	"price" numeric(20, 6) NOT NULL,
	"currency" text DEFAULT 'THB' NOT NULL,
	"source" "price_source" NOT NULL,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "retirement_plan" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"birth_year" integer DEFAULT 1990 NOT NULL,
	"retire_age" integer DEFAULT 60 NOT NULL,
	"life_expectancy" integer DEFAULT 90 NOT NULL,
	"pre_return" numeric(8, 6) DEFAULT '0.05' NOT NULL,
	"post_return" numeric(8, 6) DEFAULT '0.03' NOT NULL,
	"inflation" numeric(8, 6) DEFAULT '0.02' NOT NULL,
	"monthly_saving" numeric(16, 2) DEFAULT '10000' NOT NULL,
	"saving_growth" numeric(8, 6) DEFAULT '0.03' NOT NULL,
	"monthly_expense" numeric(16, 2) DEFAULT '40000' NOT NULL,
	"monthly_income" numeric(16, 2) DEFAULT '0' NOT NULL,
	"lump_sum" numeric(16, 2) DEFAULT '1000000' NOT NULL,
	"other_assets" numeric(16, 2) DEFAULT '0' NOT NULL,
	"reinvest_freed_installments" boolean DEFAULT true NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "transactions" (
	"id" serial PRIMARY KEY NOT NULL,
	"date" date NOT NULL,
	"kind" "txn_kind" NOT NULL,
	"amount" numeric(16, 2) NOT NULL,
	"account_id" integer,
	"card_id" integer,
	"to_account_id" integer,
	"category_id" integer,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_institution_id_institutions_id_fk" FOREIGN KEY ("institution_id") REFERENCES "public"."institutions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "credit_cards" ADD CONSTRAINT "credit_cards_institution_id_institutions_id_fk" FOREIGN KEY ("institution_id") REFERENCES "public"."institutions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interest_rates" ADD CONSTRAINT "interest_rates_institution_id_institutions_id_fk" FOREIGN KEY ("institution_id") REFERENCES "public"."institutions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loans" ADD CONSTRAINT "loans_card_id_credit_cards_id_fk" FOREIGN KEY ("card_id") REFERENCES "public"."credit_cards"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prices" ADD CONSTRAINT "prices_holding_id_holdings_id_fk" FOREIGN KEY ("holding_id") REFERENCES "public"."holdings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_card_id_credit_cards_id_fk" FOREIGN KEY ("card_id") REFERENCES "public"."credit_cards"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_to_account_id_accounts_id_fk" FOREIGN KEY ("to_account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "categories_name_kind" ON "categories" USING btree ("name","kind");--> statement-breakpoint
CREATE UNIQUE INDEX "fx_currency_date" ON "fx_rates" USING btree ("currency","date");--> statement-breakpoint
CREATE UNIQUE INDEX "prices_holding_date" ON "prices" USING btree ("holding_id","date");--> statement-breakpoint
CREATE INDEX "transactions_date" ON "transactions" USING btree ("date");--> statement-breakpoint
CREATE INDEX "transactions_account" ON "transactions" USING btree ("account_id");--> statement-breakpoint
CREATE INDEX "transactions_card" ON "transactions" USING btree ("card_id");