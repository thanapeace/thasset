CREATE TABLE "sec_dividends" (
	"id" serial PRIMARY KEY NOT NULL,
	"proj_id" text NOT NULL,
	"fund_class" text DEFAULT '' NOT NULL,
	"book_close_date" date,
	"pay_date" date NOT NULL,
	"per_unit" numeric(20, 6) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "sec_dividends_key" ON "sec_dividends" USING btree ("proj_id","fund_class","pay_date");