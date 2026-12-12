-- typo-tolerant search (similarity / word_similarity) on stock names and tickers
CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "symbols_name_trgm" ON "symbols" USING gin (lower("name") gin_trgm_ops);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "symbols_symbol_trgm" ON "symbols" USING gin ("symbol" gin_trgm_ops);
