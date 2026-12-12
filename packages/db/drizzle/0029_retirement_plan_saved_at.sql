ALTER TABLE "retirement_plan" ADD COLUMN "saved_at" timestamp with time zone;--> statement-breakpoint
-- plans already changed from the defaults count as saved (keep showing their values)
UPDATE "retirement_plan" SET "saved_at" = "updated_at"
WHERE "birth_year" <> 1990 OR "retire_age" <> 60 OR "life_expectancy" <> 90
   OR "inflation" <> 0.02 OR "monthly_expense" <> 40000 OR "lump_sum" <> 1000000;
