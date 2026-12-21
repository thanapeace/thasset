ALTER TABLE "recurring_transfers" ALTER COLUMN "account_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "recurring_transfers" ALTER COLUMN "to_account_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "recurring_transfers" ADD COLUMN "kind" "txn_kind" DEFAULT 'transfer' NOT NULL;--> statement-breakpoint
ALTER TABLE "recurring_transfers" ADD COLUMN "card_id" integer;--> statement-breakpoint
ALTER TABLE "recurring_transfers" ADD COLUMN "category_id" integer;--> statement-breakpoint
ALTER TABLE "recurring_transfers" ADD CONSTRAINT "recurring_transfers_card_id_credit_cards_id_fk" FOREIGN KEY ("card_id") REFERENCES "public"."credit_cards"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recurring_transfers" ADD CONSTRAINT "recurring_transfers_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE set null ON UPDATE no action;