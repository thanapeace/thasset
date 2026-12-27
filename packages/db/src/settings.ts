import { and, eq, inArray, like } from "drizzle-orm";
import type { DB } from "./client";
import { appSettings, userSettings } from "./schema";

/** app_settings keys. */
export const SETTING = {
  SESSION_SECRET: "session_secret",
  SEC_API_KEY: "sec_api_key",
  SEC_API_KEY_SECONDARY: "sec_api_key_secondary",
  BOT_API_TOKEN: "bot_api_token",
  /** who we are, sent to the US SEC as the User-Agent */
  SEC_EDGAR_CONTACT: "sec_edgar_contact",
  GOOGLE_CLIENT_ID: "google_client_id",
  GOOGLE_CLIENT_SECRET: "google_client_secret",
} as const;
export type SettingKey = (typeof SETTING)[keyof typeof SETTING];

export async function getSetting(db: DB, key: SettingKey): Promise<string | null> {
  const [row] = await db.select({ value: appSettings.value }).from(appSettings).where(eq(appSettings.key, key));
  return row?.value ?? null;
}

export async function getSettings(db: DB, keys: SettingKey[]): Promise<Partial<Record<SettingKey, string>>> {
  const rows = await db.select().from(appSettings).where(inArray(appSettings.key, keys));
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}

/** Upsert; an empty/null value deletes the key. */
export async function setSetting(db: DB, key: SettingKey, value: string | null): Promise<void> {
  if (!value) {
    await db.delete(appSettings).where(eq(appSettings.key, key));
    return;
  }
  await db
    .insert(appSettings)
    .values({ key, value })
    .onConflictDoUpdate({ target: appSettings.key, set: { value, updatedAt: new Date() } });
}

/** user_settings keys. */
export const USER_SETTING = {
  /** Published Google Sheet (CSV) with GOOGLEFINANCE prices. */
  PRICE_SHEET_URL: "price_sheet_url",
  /** JSON TaxProfile (income kind, provident fund, social security, …): legacy, before one per year. */
  TAX_PROFILE: "tax_profile",
} as const;
/** The tax profile saved for one tax year. */
export const taxProfileKey = (year: number) => `tax_profile:${year}` as const;
export type UserSettingKey = (typeof USER_SETTING)[keyof typeof USER_SETTING] | ReturnType<typeof taxProfileKey>;

export async function getUserSetting(db: DB, userId: number, key: UserSettingKey): Promise<string | null> {
  const [row] = await db.select({ value: userSettings.value }).from(userSettings)
    .where(and(eq(userSettings.userId, userId), eq(userSettings.key, key)));
  return row?.value ?? null;
}

/** A user's settings whose key starts with `prefix`. */
export async function getUserSettingsByPrefix(db: DB, userId: number, prefix: string): Promise<{ key: string; value: string }[]> {
  return db.select({ key: userSettings.key, value: userSettings.value }).from(userSettings)
    .where(and(eq(userSettings.userId, userId), like(userSettings.key, `${prefix}%`)));
}

/** Upsert; an empty/null value deletes the key. */
export async function setUserSetting(db: DB, userId: number, key: UserSettingKey, value: string | null): Promise<void> {
  const where = and(eq(userSettings.userId, userId), eq(userSettings.key, key));
  if (!value) {
    await db.delete(userSettings).where(where);
    return;
  }
  await db.insert(userSettings).values({ userId, key, value })
    .onConflictDoUpdate({ target: [userSettings.userId, userSettings.key], set: { value, updatedAt: new Date() } });
}
