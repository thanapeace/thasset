CREATE TYPE "public"."card_line" AS ENUM('credit', 'cash');--> statement-breakpoint
ALTER TABLE "credit_cards" ADD COLUMN "cash_limit" numeric(16, 2) DEFAULT '0' NOT NULL;--> statement-breakpoint
ALTER TABLE "credit_cards" ADD COLUMN "cash_rate" numeric(8, 6) DEFAULT '0.25' NOT NULL;--> statement-breakpoint
ALTER TABLE "credit_cards" ADD COLUMN "cash_min_percent" numeric(8, 6) DEFAULT '0.03' NOT NULL;--> statement-breakpoint
ALTER TABLE "credit_cards" ADD COLUMN "cash_opening_balance" numeric(16, 2) DEFAULT '0' NOT NULL;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "card_line" "card_line" DEFAULT 'credit' NOT NULL;