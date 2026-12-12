CREATE TABLE "users" (
	"id" serial PRIMARY KEY NOT NULL,
	"username" text,
	"password_hash" text,
	"is_admin" boolean DEFAULT false NOT NULL,
	"token_version" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_username_unique" UNIQUE("username")
);
--> statement-breakpoint
-- Existing single-user data (any install created before accounts existed) moves to user 1 "admin".
-- Its password: the one set in-app before this migration, else APP_PASSWORD on the next API start.
INSERT INTO "users" ("id", "username", "password_hash", "is_admin")
SELECT 1, 'admin', (SELECT "value" FROM "app_settings" WHERE "key" = 'password_hash'), true
WHERE EXISTS (SELECT 1 FROM "categories") OR EXISTS (SELECT 1 FROM "accounts") OR EXISTS (SELECT 1 FROM "retirement_plan");--> statement-breakpoint
SELECT setval(pg_get_serial_sequence('users', 'id'), GREATEST((SELECT max("id") FROM "users"), 1), EXISTS (SELECT 1 FROM "users"));--> statement-breakpoint
DELETE FROM "app_settings" WHERE "key" = 'password_hash';--> statement-breakpoint
ALTER TABLE "institutions" DROP CONSTRAINT "institutions_code_unique";--> statement-breakpoint
ALTER TABLE "interest_rates" DROP CONSTRAINT "interest_rates_key";--> statement-breakpoint
DROP INDEX "categories_name_kind";--> statement-breakpoint
DROP INDEX "transactions_date";--> statement-breakpoint
CREATE SEQUENCE IF NOT EXISTS "retirement_plan_id_seq" OWNED BY "retirement_plan"."id";--> statement-breakpoint
ALTER TABLE "retirement_plan" ALTER COLUMN "id" SET DEFAULT nextval('retirement_plan_id_seq');--> statement-breakpoint
SELECT setval('retirement_plan_id_seq', GREATEST((SELECT max("id") FROM "retirement_plan"), 1), EXISTS (SELECT 1 FROM "retirement_plan"));--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "user_id" integer;--> statement-breakpoint
UPDATE "accounts" SET "user_id" = 1;--> statement-breakpoint
ALTER TABLE "accounts" ALTER COLUMN "user_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "user_id" integer;--> statement-breakpoint
UPDATE "categories" SET "user_id" = 1;--> statement-breakpoint
ALTER TABLE "categories" ALTER COLUMN "user_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "credit_cards" ADD COLUMN "user_id" integer;--> statement-breakpoint
UPDATE "credit_cards" SET "user_id" = 1;--> statement-breakpoint
ALTER TABLE "credit_cards" ALTER COLUMN "user_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "holdings" ADD COLUMN "user_id" integer;--> statement-breakpoint
UPDATE "holdings" SET "user_id" = 1;--> statement-breakpoint
ALTER TABLE "holdings" ALTER COLUMN "user_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "institutions" ADD COLUMN "user_id" integer;--> statement-breakpoint
ALTER TABLE "interest_rates" ADD COLUMN "user_id" integer;--> statement-breakpoint
ALTER TABLE "job_runs" ADD COLUMN "user_id" integer;--> statement-breakpoint
ALTER TABLE "loans" ADD COLUMN "user_id" integer;--> statement-breakpoint
UPDATE "loans" SET "user_id" = 1;--> statement-breakpoint
ALTER TABLE "loans" ALTER COLUMN "user_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "retirement_plan" ADD COLUMN "user_id" integer;--> statement-breakpoint
UPDATE "retirement_plan" SET "user_id" = 1;--> statement-breakpoint
ALTER TABLE "retirement_plan" ALTER COLUMN "user_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "user_id" integer;--> statement-breakpoint
UPDATE "transactions" SET "user_id" = 1;--> statement-breakpoint
ALTER TABLE "transactions" ALTER COLUMN "user_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "categories" ADD CONSTRAINT "categories_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "credit_cards" ADD CONSTRAINT "credit_cards_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "holdings" ADD CONSTRAINT "holdings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "institutions" ADD CONSTRAINT "institutions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interest_rates" ADD CONSTRAINT "interest_rates_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_runs" ADD CONSTRAINT "job_runs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loans" ADD CONSTRAINT "loans_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "retirement_plan" ADD CONSTRAINT "retirement_plan_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "categories_user_name_kind" ON "categories" USING btree ("user_id","name","kind");--> statement-breakpoint
CREATE INDEX "transactions_user_date" ON "transactions" USING btree ("user_id","date");--> statement-breakpoint
ALTER TABLE "institutions" ADD CONSTRAINT "institutions_user_code" UNIQUE NULLS NOT DISTINCT("user_id","code");--> statement-breakpoint
ALTER TABLE "interest_rates" ADD CONSTRAINT "interest_rates_key" UNIQUE NULLS NOT DISTINCT("user_id","institution_id","product","term_months","source");--> statement-breakpoint
ALTER TABLE "retirement_plan" ADD CONSTRAINT "retirement_plan_user_id_unique" UNIQUE("user_id");