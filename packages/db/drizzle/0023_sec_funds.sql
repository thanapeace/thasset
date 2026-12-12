CREATE TABLE "sec_funds" (
	"id" serial PRIMARY KEY NOT NULL,
	"proj_id" text NOT NULL,
	"fund_class" text DEFAULT '' NOT NULL,
	"abbr" text NOT NULL,
	"name_th" text,
	"name_en" text,
	"company" text,
	"status" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "sec_funds_key" ON "sec_funds" USING btree ("proj_id","fund_class");--> statement-breakpoint
CREATE INDEX "sec_funds_abbr" ON "sec_funds" USING btree ("abbr");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sec_funds_name_en_trgm" ON "sec_funds" USING gin (lower("name_en") gin_trgm_ops);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sec_funds_abbr_trgm" ON "sec_funds" USING gin ("abbr" gin_trgm_ops);
