CREATE TABLE "symbols" (
	"id" serial PRIMARY KEY NOT NULL,
	"symbol" text NOT NULL,
	"name" text NOT NULL,
	"exchange" text NOT NULL,
	"etf" boolean DEFAULT false NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "symbols_key" UNIQUE("symbol","exchange")
);
--> statement-breakpoint
CREATE INDEX "symbols_name" ON "symbols" USING btree ("name");