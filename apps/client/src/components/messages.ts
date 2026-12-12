import { defineMessages } from "@/i18n";

/** App shell: navigation, sidebar, theme & language picker. */
export const shell = defineMessages({
  th: {
    tagline: "การเงินส่วนตัว",
    nav: { home: "ภาพรวม", transactions: "รายรับ–รายจ่าย", accounts: "บัญชีธนาคาร", creditCards: "บัตรเครดิต", loans: "การผ่อน", insurance: "ประกัน", investments: "กองทุน/หุ้น", depositRates: "อัตราดอกเบี้ยเงินฝาก", retirement: "วางแผนเกษียณ", tax: "ภาษี", settings: "ตั้งค่า" },
    expand: "ขยายแถบเมนู", collapse: "ย่อแถบเมนู",
    register: "สมัครสมาชิก", guest: "ผู้ใช้ทั่วไป (ยังไม่สมัคร)", admin: "ผู้ดูแลระบบ", tagAdmin: "แอดมิน", tagGuest: "ผู้เยี่ยมชม", registerHint: "สมัครสมาชิกเพื่อเก็บข้อมูล", logout: "ออกจากระบบ",
    appearance: "การแสดงผล", theme: "ธีม", mode: "โหมด", language: "ภาษา",
    money: "สกุลเงิน", currency: "สกุลเงิน",
    units: { symbol: "฿", name: "ชื่อ", code: "THB", none: "ไม่แสดง" },
    unitStyle: "รูปแบบหน่วย",
    moneyHint: "แปลงจากบาทด้วยอัตรากลาง ธปท. ล่าสุด",
    modes: { light: "สว่าง", dark: "มืด", system: "ตามระบบ" },
  },
  en: {
    tagline: "Personal finance",
    nav: { home: "Overview", transactions: "Income & expenses", accounts: "Bank accounts", creditCards: "Credit cards", loans: "Installments", insurance: "Insurance", investments: "Funds & stocks", depositRates: "Deposit rates", retirement: "Retirement plan", tax: "Income tax", settings: "Settings" },
    expand: "Expand sidebar", collapse: "Collapse sidebar",
    register: "Sign up", guest: "Guest (not signed up)", admin: "Admin", tagAdmin: "Admin", tagGuest: "Guest", registerHint: "Sign up to keep your data", logout: "Sign out",
    appearance: "Appearance", theme: "Theme", mode: "Mode", language: "Language",
    money: "Currency", currency: "Currency",
    units: { symbol: "฿", name: "Name", code: "THB", none: "None" },
    unitStyle: "Unit style",
    moneyHint: "Converted from baht at the latest BOT mid rate",
    modes: { light: "Light", dark: "Dark", system: "System" },
  },
});
