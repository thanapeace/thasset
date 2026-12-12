import type { DB } from "./client";
import { and, eq, isNull } from "drizzle-orm";
import { categories, institutions, interestRates, retirementPlan } from "./schema";

type Kind = "commercial" | "specialized" | "digital" | "foreign" | "other";

/** Thai banks (and a few digital brands). Colours are approximate brand colours — edit freely. */
export const INSTITUTIONS: { code: string; nameTh: string; nameEn: string; kind: Kind; color: string }[] = [
  { code: "BBL", nameTh: "กรุงเทพ", nameEn: "Bangkok Bank", kind: "commercial", color: "#1e4598" },
  { code: "KBANK", nameTh: "กสิกรไทย", nameEn: "Kasikornbank", kind: "commercial", color: "#138f2d" },
  { code: "KTB", nameTh: "กรุงไทย", nameEn: "Krungthai", kind: "commercial", color: "#1ba5e1" },
  { code: "SCB", nameTh: "ไทยพาณิชย์", nameEn: "SCB", kind: "commercial", color: "#4e2e7f" },
  { code: "BAY", nameTh: "กรุงศรีอยุธยา", nameEn: "Krungsri", kind: "commercial", color: "#fec43b" },
  { code: "TTB", nameTh: "ทีทีบี", nameEn: "ttb", kind: "commercial", color: "#0050f0" },
  { code: "UOB", nameTh: "ยูโอบี", nameEn: "UOB Thailand", kind: "commercial", color: "#0b3b8c" },
  { code: "CIMBT", nameTh: "ซีไอเอ็มบี ไทย", nameEn: "CIMB Thai", kind: "commercial", color: "#ec1c24" },
  { code: "KKP", nameTh: "เกียรตินาคินภัทร", nameEn: "KKP", kind: "commercial", color: "#635f98" },
  { code: "TCRB", nameTh: "ไทยเครดิต", nameEn: "Thai Credit", kind: "commercial", color: "#f57f29" },
  { code: "LHB", nameTh: "แลนด์ แอนด์ เฮ้าส์", nameEn: "LH Bank", kind: "commercial", color: "#6d6e71" },
  { code: "ICBCT", nameTh: "ไอซีบีซี (ไทย)", nameEn: "ICBC Thai", kind: "commercial", color: "#c4161c" },
  { code: "TISCO", nameTh: "ทิสโก้", nameEn: "TISCO", kind: "commercial", color: "#12549b" },
  { code: "BAAC", nameTh: "ธ.ก.ส.", nameEn: "BAAC", kind: "specialized", color: "#4b9b3f" },
  { code: "GHB", nameTh: "ธอส.", nameEn: "GH Bank", kind: "specialized", color: "#f58220" },
  { code: "GSB", nameTh: "ออมสิน", nameEn: "GSB", kind: "specialized", color: "#eb198d" },
  { code: "IBANK", nameTh: "อิสลามแห่งประเทศไทย", nameEn: "ibank", kind: "specialized", color: "#0b6e4f" },
  { code: "SMEB", nameTh: "ธพว. (SME D Bank)", nameEn: "SME D Bank", kind: "specialized", color: "#00843d" },
  { code: "MEGA", nameTh: "เมกะ สากลพาณิชย์", nameEn: "Mega ICBC", kind: "foreign", color: "#7a7a7a" },
  { code: "BOCT", nameTh: "แห่งประเทศจีน (ไทย)", nameEn: "Bank of China (Thai)", kind: "foreign", color: "#a71e22" },
  { code: "SMTB", nameTh: "ซูมิโตโม มิตซุย ทรัสต์ (ไทย)", nameEn: "SMTB Thai", kind: "foreign", color: "#7a7a7a" },
  { code: "KEPT", nameTh: "Kept by Krungsri", nameEn: "Kept", kind: "digital", color: "#2b2b2b" },
  { code: "CLICX", nameTh: "ClicX", nameEn: "ClicX", kind: "digital", color: "#2b2b2b" },
  { code: "TRUEMONEY", nameTh: "ทรูมันนี่", nameEn: "TrueMoney", kind: "other", color: "#ff8300" },
  { code: "OTHER", nameTh: "อื่นๆ", nameEn: "Other", kind: "other", color: "#a3a3a3" },
];

/** icon = a key of CATEGORY_ICON_KEYS (@thasset/shared), drawn with Phosphor icons in the client. */
export const CATEGORIES: { name: string; nameEn: string; kind: "income" | "expense"; icon: string }[] = [
  { name: "เงินเดือน", nameEn: "Salary", kind: "income", icon: "briefcase" },
  { name: "โบนัส", nameEn: "Bonus", kind: "income", icon: "gift" },
  { name: "รายได้เสริม", nameEn: "Side income", kind: "income", icon: "puzzle" },
  { name: "ดอกเบี้ย/ปันผล", nameEn: "Interest / dividends", kind: "income", icon: "sprout" },
  { name: "ค่าเช่ารับ", nameEn: "Rental income", kind: "income", icon: "rent" },
  { name: "คืนเงิน/อื่นๆ", nameEn: "Refunds / other", kind: "income", icon: "refund" },
  { name: "อาหาร", nameEn: "Food", kind: "expense", icon: "food" },
  { name: "เดินทาง", nameEn: "Transport", kind: "expense", icon: "train" },
  { name: "ที่พัก/ค่าเช่า", nameEn: "Housing / rent", kind: "expense", icon: "home" },
  { name: "ค่าน้ำ ค่าไฟ เน็ต", nameEn: "Utilities & internet", kind: "expense", icon: "bulb" },
  { name: "ช้อปปิ้ง", nameEn: "Shopping", kind: "expense", icon: "shopping" },
  { name: "สุขภาพ", nameEn: "Health", kind: "expense", icon: "health" },
  { name: "ประกัน", nameEn: "Insurance", kind: "expense", icon: "shield" },
  { name: "การศึกษา", nameEn: "Education", kind: "expense", icon: "books" },
  { name: "บันเทิง/ท่องเที่ยว", nameEn: "Entertainment / travel", kind: "expense", icon: "travel" },
  { name: "ครอบครัว", nameEn: "Family", kind: "expense", icon: "family" },
  { name: "ผ่อนชำระ", nameEn: "Installments", kind: "expense", icon: "receipt" },
  { name: "ภาษี/ค่าธรรมเนียม", nameEn: "Taxes / fees", kind: "expense", icon: "bank" },
  { name: "อื่นๆ", nameEn: "Other", kind: "expense", icon: "other" },
];

/**
 * Deposit products the BOT comparison file leaves out, from the provider's own site
 * (source "seed": an admin re-import with "replace" never removes them). Check the links when rates change.
 */
export const EXTRA_RATES: {
  institution: string; product: string; productType: "savings" | "digital_savings"; rate: string;
  maxDeposit: string | null; conditions: string; sourceUrl: string; effectiveDate: string;
}[] = [
  {
    institution: "KEPT", product: "Kept Grow", productType: "digital_savings", rate: "0.01275", maxDeposit: "2000000",
    conditions: "เดือนที่ 1–18: 1.25% · เดือนที่ 19–24: 1.35% (เฉลี่ย 1.275%) · ถอนได้ไม่จำกัด",
    sourceUrl: "https://www.keptbykrungsri.com/grow-savings", effectiveDate: "2026-06-05",
  },
  {
    institution: "KEPT", product: "Kept Fun", productType: "digital_savings", rate: "0.001", maxDeposit: null,
    conditions: "กระปุกเก็บเงินในแอป Kept", sourceUrl: "https://www.keptbykrungsri.com/home", effectiveDate: "2026-06-05",
  },
];

/** Shared reference data (the bank list + EXTRA_RATES). Idempotent; runs on every API start. Other rates come from BOT or admins. */
export async function seed(db: DB) {
  await db.insert(institutions)
    .values(INSTITUTIONS.map((i, n) => ({ ...i, sortOrder: n })))
    .onConflictDoNothing();
  for (const r of EXTRA_RATES) {
    const [inst] = await db.select({ id: institutions.id }).from(institutions)
      .where(and(eq(institutions.code, r.institution), isNull(institutions.userId)));
    if (!inst) continue;
    const { institution: _, ...row } = r;
    await db.insert(interestRates)
      .values({ ...row, institutionId: inst.id, userId: null, termMonths: null, source: "seed" })
      .onConflictDoUpdate({
        target: [interestRates.userId, interestRates.institutionId, interestRates.product, interestRates.termMonths, interestRates.source],
        set: { rate: row.rate, maxDeposit: row.maxDeposit, conditions: row.conditions, sourceUrl: row.sourceUrl, effectiveDate: row.effectiveDate, updatedAt: new Date() },
      });
  }
}

/** A new user's starting data: default categories (named in `locale`) + a retirement plan. Idempotent. */
export async function seedUser(db: DB, userId: number, locale: "th" | "en" = "th") {
  await db.insert(categories)
    .values(CATEGORIES.map((c, n) => ({
      name: locale === "en" ? c.nameEn : c.name, kind: c.kind, icon: c.icon, userId, sortOrder: n,
    })))
    .onConflictDoNothing();
  await db.insert(retirementPlan).values({ userId }).onConflictDoNothing();
}
