CREATE TYPE "public"."insurance_kind" AS ENUM('life', 'health', 'accident', 'critical_illness', 'pension', 'savings', 'car', 'home', 'travel', 'other');--> statement-breakpoint
CREATE TYPE "public"."insurance_tax_type" AS ENUM('none', 'life', 'health', 'parents_health', 'pension');--> statement-breakpoint
CREATE TYPE "public"."premium_frequency" AS ENUM('monthly', 'quarterly', 'semiannual', 'annual', 'single');--> statement-breakpoint
CREATE TABLE "insurance_policies" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"name" text NOT NULL,
	"insurer" text,
	"kind" "insurance_kind" DEFAULT 'other' NOT NULL,
	"premium" numeric(16, 2) NOT NULL,
	"frequency" "premium_frequency" DEFAULT 'annual' NOT NULL,
	"sum_insured" numeric(16, 2),
	"start_date" date NOT NULL,
	"pay_years" integer,
	"end_date" date,
	"tax_type" "insurance_tax_type" DEFAULT 'none' NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "insurance_policies" ADD CONSTRAINT "insurance_policies_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "insurance_policies_user" ON "insurance_policies" USING btree ("user_id");