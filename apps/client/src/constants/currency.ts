/**
 * How summary figures show money: which currency (converted from THB at the Bank of Thailand
 * mid rate) and how the unit is written. Both are per-device cookies, like the theme.
 */
export const CURRENCY_COOKIE = "thasset_currency";
export const UNIT_COOKIE = "thasset_unit";

export const DISPLAY_CURRENCIES = ["THB", "USD", "EUR", "JPY", "GBP", "CNY", "SGD", "HKD", "AUD"] as const;
export type DisplayCurrency = (typeof DISPLAY_CURRENCIES)[number];

/** symbol "฿1,234" · name "1,234 บาท" · code "1,234 THB" · none "1,234" */
export const UNIT_STYLES = ["symbol", "name", "code", "none"] as const;
export type UnitStyle = (typeof UNIT_STYLES)[number];

export function parseCurrency(v: string | undefined): DisplayCurrency {
  return (DISPLAY_CURRENCIES as readonly string[]).includes(v ?? "") ? (v as DisplayCurrency) : "THB";
}

export function parseUnitStyle(v: string | undefined): UnitStyle {
  return (UNIT_STYLES as readonly string[]).includes(v ?? "") ? (v as UnitStyle) : "symbol";
}

/** Short Thai names (Intl says "บาทไทย", "เยนญี่ปุ่น"). English uses Intl's names. */
export const CURRENCY_NAME_TH: Record<DisplayCurrency, string> = {
  THB: "บาท", USD: "ดอลลาร์", EUR: "ยูโร", JPY: "เยน", GBP: "ปอนด์", CNY: "หยวน",
  SGD: "ดอลลาร์สิงคโปร์", HKD: "ดอลลาร์ฮ่องกง", AUD: "ดอลลาร์ออสเตรเลีย",
};

/** Currencies an account or a card charge can be in: baht plus those the Bank of Thailand publishes a rate for. */
export const MONEY_CURRENCIES = [
  "THB", "USD", "EUR", "JPY", "GBP", "CNY", "SGD", "HKD", "AUD", "CHF", "CAD", "NZD",
  "MYR", "IDR", "PHP", "INR", "BND", "DKK", "NOK", "SEK",
] as const;
