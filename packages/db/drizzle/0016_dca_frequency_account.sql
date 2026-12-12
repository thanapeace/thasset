CREATE TYPE "public"."dca_frequency" AS ENUM('monthly', 'weekly');--> statement-breakpoint
ALTER TABLE "holdings" ADD COLUMN "dca_amount" numeric(16, 2) DEFAULT '0' NOT NULL;--> statement-breakpoint
ALTER TABLE "holdings" ADD COLUMN "dca_frequency" "dca_frequency" DEFAULT 'monthly' NOT NULL;--> statement-breakpoint
ALTER TABLE "holdings" ADD COLUMN "dca_account_id" integer;--> statement-breakpoint
ALTER TABLE "holdings" ADD CONSTRAINT "holdings_dca_account_id_accounts_id_fk" FOREIGN KEY ("dca_account_id") REFERENCES "public"."accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
UPDATE "holdings" SET "dca_amount" = "monthly_dca";