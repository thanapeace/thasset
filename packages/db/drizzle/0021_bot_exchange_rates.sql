CREATE TABLE "exchange_rates" (
	"id" serial PRIMARY KEY NOT NULL,
	"date" date NOT NULL,
	"currency" text NOT NULL,
	"name_th" text,
	"name_en" text,
	"buying_sight" numeric(20, 6),
	"buying_transfer" numeric(20, 6),
	"selling" numeric(20, 6),
	"mid" numeric(20, 6),
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "fx_rates" ADD COLUMN "source" text DEFAULT 'google' NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "exchange_rates_key" ON "exchange_rates" USING btree ("currency","date");