-- Starter rates were a snapshot that goes stale; rates now come from the Bank of Thailand API
-- (source 'bot') or are added by users (source 'manual').
DELETE FROM "interest_rates" WHERE "source" = 'seed';
