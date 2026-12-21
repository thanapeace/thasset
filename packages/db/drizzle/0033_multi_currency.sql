ALTER TABLE "accounts" ADD COLUMN "currency" text DEFAULT 'THB' NOT NULL;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "amount_thb" numeric(16, 2);--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "to_amount" numeric(16, 2);--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "foreign_amount" numeric(16, 2);--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "foreign_currency" text;