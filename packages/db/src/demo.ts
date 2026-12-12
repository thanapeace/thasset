/**
 * Demo account: one user with about six months of made-up data that touches every feature
 * (accounts, cards with a cash line, installments, insurance, funds / stocks with DCA,
 * a year of income & expenses, tax profile, retirement plan).
 *
 *   DEMO_PASSWORD=... pnpm db:demo          (DATABASE_URL picks the database)
 *
 * Re-running replaces the demo user's data (the user is deleted and created again). It refuses to
 * touch an admin account. DEMO_USERNAME changes the login name (default "demo").
 */
import { randomBytes, scrypt } from "node:crypto";
import { promisify } from "node:util";
import { and, asc, desc, eq, inArray, isNull, or } from "drizzle-orm";
import { createDb } from "./client";
import {
  accounts, categories, creditCards, holdings, institutions, insurancePolicies, interestRates, loans, prices, retirementPlan, secFunds, transactions, users,
} from "./schema";
import { seedUser } from "./seed-data";
import { setUserSetting, taxProfileKey } from "./settings";

const scryptAsync = promisify(scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;
/** same format as the API (apps/api/src/auth/auth.service.ts) */
async function hashPassword(pw: string) {
  const salt = randomBytes(16);
  return `scrypt$${salt.toString("hex")}$${(await scryptAsync(pw, salt, 64)).toString("hex")}`;
}

/** deterministic "random" so every run gives the same data */
let seedState = 20261212;
const rnd = () => ((seedState = (seedState * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const between = (lo: number, hi: number) => Math.round(lo + rnd() * (hi - lo));
const pick = <T,>(xs: readonly T[]) => xs[Math.floor(rnd() * xs.length)]!;

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** day `day` of the month `back` months before this one (clamped to the month's last day) */
function dayOf(back: number, day: number) {
  const now = new Date();
  const first = new Date(now.getFullYear(), now.getMonth() - back, 1);
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  return new Date(first.getFullYear(), first.getMonth(), Math.min(day, last));
}

const MONTHS = 6;

async function main() {
  const username = (process.env.DEMO_USERNAME ?? "demo").toLowerCase();
  const password = process.env.DEMO_PASSWORD;
  if (!password || password.length < 8) throw new Error("Set DEMO_PASSWORD (8+ characters) for the demo user");
  const db = createDb();
  try {
    const [existing] = await db.select().from(users).where(eq(users.username, username));
    if (existing?.isAdmin) throw new Error(`"${username}" is an admin account; pick another DEMO_USERNAME`);
    if (existing) await db.delete(users).where(eq(users.id, existing.id)); // cascades to all their data

    const [user] = await db.insert(users).values({ username, passwordHash: await hashPassword(password) }).returning();
    const uid = user!.id;
    await seedUser(db, uid, "th");

    // ---- categories (seeded) + one for donations so the tax page picks them up
    await db.insert(categories).values({ userId: uid, name: "ทำบุญ/บริจาค", kind: "expense", icon: "gift", sortOrder: 50 });
    const cats = await db.select().from(categories).where(eq(categories.userId, uid));
    const cat = (name: string) => cats.find((c) => c.name === name)!.id;

    // ---- shared bank list
    const banks = await db.select().from(institutions).where(and(isNull(institutions.userId), inArray(institutions.code, ["KBANK", "SCB", "KKP", "GSB", "BAY", "KTB"])));
    const bank = (code: string) => banks.find((b) => b.code === code)?.id ?? null;

    // ---- accounts (opening balances six months ago), each linked to a real deposit product when one is in
    // the rates data, so its rate updates by itself instead of being typed in
    const opened = iso(dayOf(MONTHS, 1));
    const product = async (code: string, types: ("savings" | "digital_savings" | "fixed" | "tax_free" | "special_fixed")[], term: number | null) => {
      const inst = bank(code);
      if (!inst) return null;
      const rows = await db.select().from(interestRates)
        .where(and(isNull(interestRates.userId), eq(interestRates.institutionId, inst), inArray(interestRates.productType, types)))
        .orderBy(desc(interestRates.rate));
      const hit = rows.find((r) => term === null || r.termMonths === term) ?? rows[0];
      if (!hit) console.warn(`  no ${types.join("/")} product for ${code} in the rates data: that account keeps a typed-in rate`);
      return hit ?? null;
    };
    const linked = (r: Awaited<ReturnType<typeof product>>, typed: string) =>
      r ? { rateId: r.id, interestRate: r.rate } : { interestRate: typed };
    const [kbankSav, kkpSav, scbFixed, gsbTaxFree] = await Promise.all([
      product("KBANK", ["savings"], null), product("KKP", ["savings", "digital_savings"], null),
      product("SCB", ["fixed"], 12), product("GSB", ["tax_free"], 24),
    ]);
    const acc = await db.insert(accounts).values([
      { userId: uid, name: "ออมทรัพย์ เงินเดือน", type: "savings", institutionId: bank("KBANK"), openingBalance: "48000", openingDate: opened, ...linked(kbankSav, "0.0025"), note: "บัญชีรับเงินเดือน" },
      { userId: uid, name: "เงินสำรองฉุกเฉิน", type: "savings", institutionId: bank("KKP"), openingBalance: "150000", openingDate: opened, ...linked(kkpSav, "0.015"), note: "เงินสำรองฉุกเฉิน 6 เดือน" },
      { userId: uid, name: "ฝากประจำ 12 เดือน", type: "fixed", institutionId: bank("SCB"), openingBalance: "200000", openingDate: opened, ...linked(scbFixed, "0.0185") },
      { userId: uid, name: "ฝากปลอดภาษี 24 เดือน", type: "tax_free", institutionId: bank("GSB"), openingBalance: "36000", openingDate: opened, ...linked(gsbTaxFree, "0.022"), taxFree: true },
      { userId: uid, name: "TrueMoney Wallet", type: "ewallet", openingBalance: "1500", openingDate: opened },
      { userId: uid, name: "เงินสด", type: "cash", openingBalance: "3000", openingDate: opened },
    ]).returning();
    const [salaryAcc, emergencyAcc, , taxFreeAcc, wallet, cash] = acc;

    // ---- credit cards (one with a cash / personal-loan line)
    const cards = await db.insert(creditCards).values([
      { userId: uid, name: "KBank Platinum", institutionId: bank("KBANK"), creditLimit: "120000", statementDay: 25, dueDay: 10, openingBalance: "8400" },
      { userId: uid, name: "Krungsri Now", institutionId: bank("BAY"), creditLimit: "80000", statementDay: 15, dueDay: 2, openingBalance: "0", cashLimit: "50000", cashRate: "0.25", cashOpeningBalance: "30000" },
    ]).returning();
    const [kbankCard, bayCard] = cards;

    // ---- six months of income & expenses
    type Txn = typeof transactions.$inferInsert;
    const txns: Txn[] = [];
    const add = (t: Omit<Txn, "userId">) => txns.push({ userId: uid, ...t });
    const food = ["ข้าวมันไก่", "กาแฟ", "ก๋วยเตี๋ยว", "Lineman", "ข้าวกะเพรา", "ชาบู", "Grab Food", "ขนม 7-11"];
    const shops = ["Shopee", "Lazada", "Uniqlo", "Central", "IKEA", "Watsons"];

    for (let back = MONTHS - 1; back >= 0; back--) {
      const isCurrent = back === 0;
      const today = new Date().getDate();
      const until = (d: number) => !isCurrent || d <= today; // nothing in the future
      // income
      if (until(25)) add({ date: iso(dayOf(back, 25)), kind: "income", amount: "65000", accountId: salaryAcc!.id, categoryId: cat("เงินเดือน"), note: "เงินเดือน" });
      if (until(12) && back % 2 === 0) add({ date: iso(dayOf(back, 12)), kind: "income", amount: String(between(4000, 9000)), accountId: salaryAcc!.id, categoryId: cat("รายได้เสริม"), note: "งานฟรีแลนซ์ออกแบบ" });
      if (until(30) && back === 3) add({ date: iso(dayOf(back, 30)), kind: "income", amount: "2850", accountId: emergencyAcc!.id, categoryId: cat("ดอกเบี้ย/ปันผล"), note: "ดอกเบี้ยรับ" });
      if (until(20) && back === 1) add({ date: iso(dayOf(back, 20)), kind: "income", amount: "65000", accountId: salaryAcc!.id, categoryId: cat("โบนัส"), note: "โบนัสปลายปี" });
      // fixed monthly costs
      if (until(1)) add({ date: iso(dayOf(back, 1)), kind: "expense", amount: "12000", accountId: salaryAcc!.id, categoryId: cat("ที่พัก/ค่าเช่า"), note: "ค่าเช่าคอนโด" });
      if (until(5)) add({ date: iso(dayOf(back, 5)), kind: "expense", amount: String(between(1400, 2300)), accountId: salaryAcc!.id, categoryId: cat("ค่าน้ำ ค่าไฟ เน็ต"), note: "ค่าไฟ + เน็ตบ้าน" });
      if (until(8)) add({ date: iso(dayOf(back, 8)), kind: "expense", amount: "599", cardId: kbankCard!.id, categoryId: cat("บันเทิง/ท่องเที่ยว"), note: "Netflix + Spotify" });
      if (until(3)) add({ date: iso(dayOf(back, 3)), kind: "expense", amount: "3000", accountId: salaryAcc!.id, categoryId: cat("ครอบครัว"), note: "ให้คุณแม่" });
      // savings: move to the emergency account, top up the wallet
      if (until(26)) add({ date: iso(dayOf(back, 26)), kind: "transfer", amount: "8000", accountId: salaryAcc!.id, toAccountId: emergencyAcc!.id, note: "ออมเงินทุกเดือน" });
      if (until(26)) add({ date: iso(dayOf(back, 26)), kind: "transfer", amount: "1000", accountId: salaryAcc!.id, toAccountId: taxFreeAcc!.id, note: "ฝากปลอดภาษีรายเดือน" });
      if (until(2)) add({ date: iso(dayOf(back, 2)), kind: "transfer", amount: "2000", accountId: salaryAcc!.id, toAccountId: wallet!.id, note: "เติม TrueMoney" });
      // the cash line is paid down a little each month (KBank card payments are added below)
      if (until(2)) add({ date: iso(dayOf(back, 2)), kind: "card_payment", amount: "2500", accountId: salaryAcc!.id, cardId: bayCard!.id, cardLine: "cash", note: "ผ่อนบัตรกดเงินสด" });
      // everyday spending
      for (let d = 1; d <= 28; d += between(1, 3)) {
        if (!until(d)) break;
        const from = pick(["card", "wallet", "cash", "acc"] as const);
        const pay = from === "card" ? { cardId: kbankCard!.id } : from === "wallet" ? { accountId: wallet!.id } : from === "cash" ? { accountId: cash!.id } : { accountId: salaryAcc!.id };
        add({ date: iso(dayOf(back, d)), kind: "expense", amount: String(between(60, 450)), ...pay, categoryId: cat("อาหาร"), note: pick(food) });
        if (rnd() < 0.35) add({ date: iso(dayOf(back, d)), kind: "expense", amount: String(between(40, 180)), accountId: wallet!.id, categoryId: cat("เดินทาง"), note: pick(["BTS", "MRT", "Grab", "วินมอเตอร์ไซค์"]) });
      }
      if (until(15)) add({ date: iso(dayOf(back, 15)), kind: "expense", amount: String(between(800, 4500)), cardId: kbankCard!.id, categoryId: cat("ช้อปปิ้ง"), note: pick(shops) });
      if (until(18) && back % 2 === 1) add({ date: iso(dayOf(back, 18)), kind: "expense", amount: String(between(500, 1800)), accountId: salaryAcc!.id, categoryId: cat("สุขภาพ"), note: pick(["หาหมอฟัน", "ยา", "ฟิตเนส"]) });
      if (until(14) && back % 3 === 0) add({ date: iso(dayOf(back, 14)), kind: "expense", amount: "1000", accountId: salaryAcc!.id, categoryId: cat("ทำบุญ/บริจาค"), note: "บริจาคมูลนิธิ (e-Donation)" });
      if (until(20) && back === 2) add({ date: iso(dayOf(back, 20)), kind: "expense", amount: "18500", cardId: kbankCard!.id, categoryId: cat("บันเทิง/ท่องเที่ยว"), note: "เที่ยวเชียงใหม่ 3 วัน" });
      if (until(6) && back === 4) add({ date: iso(dayOf(back, 6)), kind: "expense", amount: "2400", accountId: salaryAcc!.id, categoryId: cat("การศึกษา"), note: "คอร์สออนไลน์" });
    }
    // insurance premiums paid this year
    add({ date: iso(dayOf(4, 9)), kind: "expense", amount: "24000", accountId: salaryAcc!.id, categoryId: cat("ประกัน"), note: "เบี้ยประกันชีวิต" });
    add({ date: iso(dayOf(3, 9)), kind: "expense", amount: "18000", accountId: salaryAcc!.id, categoryId: cat("ประกัน"), note: "เบี้ยประกันสุขภาพ" });
    // pay the KBank card in full each month: last month's charges (the first payment also clears the opening balance)
    for (let back = MONTHS - 2; back >= 0; back--) {
      if (back === 0 && new Date().getDate() < 10) break;
      const prev = iso(dayOf(back + 1, 1)).slice(0, 7);
      const spent = txns.filter((t) => t.cardId === kbankCard!.id && t.kind === "expense" && t.date.startsWith(prev))
        .reduce((sum, t) => sum + Number(t.amount), 0) + (back === MONTHS - 2 ? 8400 : 0);
      add({ date: iso(dayOf(back, 10)), kind: "card_payment", amount: String(spent), accountId: salaryAcc!.id, cardId: kbankCard!.id, note: "จ่ายบัตร KBank เต็มจำนวน" });
    }
    for (let i = 0; i < txns.length; i += 500) await db.insert(transactions).values(txns.slice(i, i + 500));

    // ---- installments
    await db.insert(loans).values([
      { userId: uid, name: "รถยนต์ Honda City", kind: "car", lender: "กรุงศรี ออโต้", principal: "520000", annualRate: "0.0279", method: "flat", termMonths: 60, firstPaymentDate: iso(dayOf(20, 5)) },
      { userId: uid, name: "iPhone 17 ผ่อน 0%", kind: "card_installment", lender: "KBank", principal: "39900", annualRate: "0", method: "flat", termMonths: 10, firstPaymentDate: iso(dayOf(3, 25)), cardId: kbankCard!.id },
      { userId: uid, name: "กยศ.", kind: "student", lender: "กองทุนเงินให้กู้ยืมเพื่อการศึกษา", principal: "180000", annualRate: "0.01", method: "reducing", termMonths: 180, firstPaymentDate: iso(dayOf(70, 5)) },
    ]);

    // ---- insurance
    await db.insert(insurancePolicies).values([
      { userId: uid, name: "ประกันชีวิตสะสมทรัพย์ 15/8", insurer: "เมืองไทยประกันชีวิต", kind: "life", premium: "24000", frequency: "annual", sumInsured: "300000", startDate: iso(dayOf(28, 9)), payYears: 8, taxType: "life" },
      { userId: uid, name: "ประกันสุขภาพเหมาจ่าย", insurer: "AIA", kind: "health", premium: "18000", frequency: "annual", sumInsured: "5000000", startDate: iso(dayOf(15, 9)), taxType: "health" },
      { userId: uid, name: "ประกันบำนาญ 60/85", insurer: "FWD", kind: "pension", premium: "3000", frequency: "monthly", sumInsured: "500000", startDate: iso(dayOf(10, 1)), payYears: 25, taxType: "pension" },
      { userId: uid, name: "ประกันรถชั้น 1", insurer: "วิริยะประกันภัย", kind: "car", premium: "16500", frequency: "annual", sumInsured: "480000", startDate: iso(dayOf(8, 15)), taxType: "none" },
    ]);

    // ---- funds / stocks: Thai funds follow SEC NAV, the rest Google Finance (nothing typed in). Each gets a
    // starting price so the demo shows values at once; the daily price job keeps them current.
    // A fund missing from the SEC list (not loaded yet) falls back to a typed-in price.
    const fund = async (code: string) => {
      const [f] = await db.select().from(secFunds)
        .where(or(eq(secFunds.fundClass, code), and(eq(secFunds.abbr, code), inArray(secFunds.fundClass, ["", "main"]))))
        .orderBy(asc(secFunds.fundClass)).limit(1);
      if (!f) console.warn(`  ${code} isn't in the SEC fund list yet: it keeps a typed-in price (run the "funds" job, then db:demo again)`);
      return f ?? null;
    };
    type H = typeof holdings.$inferInsert;
    const secHolding = async (code: string, price: number, h: Omit<H, "userId" | "priceSource">) => {
      const f = await fund(code);
      return { row: { userId: uid, ...h, ...(f ? { priceSource: "sec" as const, secProjId: f.projId, secFundClass: f.fundClass || null } : { priceSource: "manual" as const, manualPrice: String(price) }) }, price, currency: "THB", source: (f ? "sec" : "manual") as "sec" | "manual" };
    };
    const googleHolding = (price: number, currency: string, h: Omit<H, "userId" | "priceSource" | "currency">) =>
      ({ row: { userId: uid, ...h, priceSource: "google" as const, currency }, price, currency, source: "google" as const });
    const dca = (amount: number, day: number) => ({ dcaAmount: String(amount), dcaFrequency: "monthly" as const, dcaDay: day, dcaAccountId: salaryAcc!.id, monthlyDca: String(amount) });
    const plan = [
      await secHolding("SCBS&P500", 16.8421, { name: "SCBS&P500", assetType: "foreign_fund", units: "4120.5530", costTotal: "62000", ...dca(3000, 26) }),
      await secHolding("K-CHANGE-SSF", 13.421, { name: "K-CHANGE-SSF", assetType: "foreign_fund", units: "2150.1100", costTotal: "28000" }),
      await secHolding("KKP GB THAI ESG", 10.315, { name: "KKP GB THAI ESG", assetType: "thai_fund", units: "1980.0000", costTotal: "20000", ...dca(2500, 25) }),
      await secHolding("K-USARMF", 15.9902, { name: "K-USARMF", assetType: "foreign_fund", units: "3050.7700", costTotal: "45000", ...dca(4000, 25) }),
      googleHolding(33.25, "THB", { name: "PTT", assetType: "thai_stock", googleTicker: "PTT:BKK", units: "800", costTotal: "27200" }),
      googleHolding(128.4, "USD", { name: "NVIDIA Corporation", assetType: "foreign_stock", googleTicker: "NVDA:NASDAQ", units: "12", costTotal: "41500", costLocal: "1180" }),
      googleHolding(245, "USD", { name: "SPDR Gold Shares", assetType: "gold", googleTicker: "GLD:NYSEARCA", units: "5", costTotal: "40100", costLocal: "1150" }),
      googleHolding(92000, "USD", { name: "Bitcoin", assetType: "crypto", googleTicker: "BTC-USD", units: "0.0085", costTotal: "22000", costLocal: "640" }),
    ];
    const hs = await db.insert(holdings).values(plan.map((p) => p.row)).returning();
    const priceDate = iso(dayOf(0, Math.max(1, new Date().getDate() - 1)));
    await db.insert(prices).values(hs.map((h, i) => ({
      holdingId: h.id, date: priceDate, price: String(plan[i]!.price), currency: plan[i]!.currency, source: plan[i]!.source,
    })));

    // ---- tax profile for this year
    const year = new Date().getFullYear();
    await setUserSetting(db, uid, taxProfileKey(year), JSON.stringify({
      kind: "salary", annualIncome: 845000, pvdPercent: 5, sso: "s33", ssoAmount: null, otherDeductions: 0, withheld: 21000,
      children: 0, parents: 1, easyReceipt: 50000,
    }));

    // ---- retirement plan (saved, so the form shows these values)
    await db.update(retirementPlan).set({
      birthYear: 1993, retireAge: 60, lifeExpectancy: 88, inflation: "0.025", monthlyExpense: "35000", lumpSum: "1500000",
      updatedAt: new Date(), savedAt: new Date(),
    }).where(eq(retirementPlan.userId, uid));

    console.log(`demo user "${username}" ready: ${acc.length} accounts, ${cards.length} cards, ${txns.length} transactions, ${hs.length} holdings`);
  } finally {
    await db.$client.end();
  }
}

main().catch((e) => {
  console.error((e as Error).message);
  process.exit(1);
});
