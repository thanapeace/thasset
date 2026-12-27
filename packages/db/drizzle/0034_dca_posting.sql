ALTER TABLE "holdings" ADD COLUMN "dca_posted_through" date;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "holding_id" integer;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_holding_id_holdings_id_fk" FOREIGN KEY ("holding_id") REFERENCES "public"."holdings"("id") ON DELETE set null ON UPDATE no action;