import { interestRates, orm } from "@thasset/db";

/**
 * The text that holds a product's balance tiers: its "อัตราดอกเบี้ย ตามเงื่อนไข" and
 * "วิธีคิดอัตราดอกเบี้ย" fields from the BOT export (newlines kept), for parseRateTiers().
 */
export const tierText = orm.sql<string | null>`(select string_agg(i->>'value', E'\n') from jsonb_array_elements(${interestRates.details}) s, jsonb_array_elements(s->'items') i where i->>'label' in ('อัตราดอกเบี้ย ตามเงื่อนไข', 'วิธีคิดอัตราดอกเบี้ย'))`;
