import { defineMessages } from "@/i18n";

/**
 * Label maps shared by server and client components (keep out of "use client" files).
 * Server: `(await getMessages(LABELS)).asset[type]`; client: `useMessages(LABELS).asset[type]`.
 */
export const LABELS = defineMessages({
  th: {
    asset: {
      thai_fund: "กองทุนรวมไทย", foreign_fund: "กองทุนต่างประเทศ", thai_stock: "หุ้นไทย", foreign_stock: "หุ้นต่างประเทศ",
      etf: "ETF", gold: "ทองคำ", crypto: "คริปโต", bond: "ตราสารหนี้/หุ้นกู้", other: "อื่นๆ",
    } as Record<string, string>,
    accountType: {
      savings: "ออมทรัพย์", fixed: "ฝากประจำ", tax_free: "ฝากประจำปลอดภาษี", current: "กระแสรายวัน",
      ewallet: "e-Wallet", cash: "เงินสด", brokerage: "บัญชีหลักทรัพย์ (เงินสด)", other: "อื่นๆ",
    } as Record<string, string>,
  },
  en: {
    asset: {
      thai_fund: "Thai mutual fund", foreign_fund: "Foreign fund", thai_stock: "Thai stock", foreign_stock: "Foreign stock",
      etf: "ETF", gold: "Gold", crypto: "Crypto", bond: "Bond / debenture", other: "Other",
    },
    accountType: {
      savings: "Savings", fixed: "Fixed deposit", tax_free: "Tax-free fixed deposit", current: "Current",
      ewallet: "e-Wallet", cash: "Cash", brokerage: "Brokerage (cash)", other: "Other",
    },
  },
});
