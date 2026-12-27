import { dcaDueDates, monthlyDueDates } from "@thasset/core";
import { type DB, accounts, creditCards, exchangeRates, fxRates, recurringTransfers, secDividends, secFunds, symbols, getSettings, getUserSetting, holdings, institutions, interestRates, jobRuns, prices, orm, SETTING, transactions, USER_SETTING } from "@thasset/db";
import { fetchAllSecFunds, fetchSecDividends, fetchBotFx, fetchFxToThb, fetchGoogleQuote, fetchPriceSheet, fetchSecNav, fetchUsSymbols, type PriceSheet, type SecKey } from "@thasset/market";

/**
 * SEC Open API keys, primary first. Env (SEC_API_KEY / SEC_API_KEY_SECONDARY) wins over the
 * keys saved from the Settings page.
 */
export async function secKeys(db: DB): Promise<string[]> {
  const envKeys = [process.env.SEC_API_KEY, process.env.SEC_API_KEY_SECONDARY].filter((k): k is string => Boolean(k));
  if (envKeys.length) return envKeys;
  const s = await getSettings(db, [SETTING.SEC_API_KEY, SETTING.SEC_API_KEY_SECONDARY]);
  return [s[SETTING.SEC_API_KEY], s[SETTING.SEC_API_KEY_SECONDARY]].filter((k): k is string => Boolean(k));
}

/** BOT API token for exchange rates (env BOT_API_TOKEN, else Settings). Deposit rates come from the Excel import. */
export async function botConfig(db: DB): Promise<{ token: string | null }> {
  const token = process.env.BOT_API_TOKEN || (await getSettings(db, [SETTING.BOT_API_TOKEN]))[SETTING.BOT_API_TOKEN] || null;
  return { token };
}

const { and, eq, inArray, isNull, ne, sql } = orm;

export interface JobResult {
  ok: boolean;
  updated: number;
  failed: { name: string; error: string }[];
  message: string;
}

function today() {
  return new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Bangkok" });
}

/** userId: who pressed the button; omitted for scheduled runs. */
async function log(db: DB, job: string, r: JobResult, userId?: number) {
  await db.insert(jobRuns).values({ job, userId, ok: r.ok, message: r.message, details: { failed: r.failed, updated: r.updated } });
}

/** The user's published price sheet; null when none is set. Errors propagate (caller decides). */
export async function loadPriceSheet(db: DB, userId: number): Promise<PriceSheet | null> {
  const link = await getUserSetting(db, userId, USER_SETTING.PRICE_SHEET_URL);
  return link ? fetchPriceSheet(link) : null;
}

/**
 * Refresh one holding's price: Google Sheet (falls back to the Google Finance page when the
 * ticker isn't in the sheet), Google Finance page, or SEC. Manual holdings are skipped.
 * `sheet`: the user's sheet if already loaded (undefined = load it here when needed).
 */
export async function refreshHolding(db: DB, id: number, secKey?: SecKey, sheet?: PriceSheet | null): Promise<{ price: number; date: string }> {
  const [h] = await db.select().from(holdings).where(eq(holdings.id, id));
  if (!h) throw new Error("ไม่พบรายการ");
  let price: number;
  let date = today();
  let currency = h.currency;
  if (h.priceSource === "sheet") {
    if (!h.googleTicker) throw new Error("ยังไม่ได้ใส่ Google ticker");
    const s = sheet === undefined ? await loadPriceSheet(db, h.userId) : sheet;
    const q = s?.get(h.googleTicker.toUpperCase()) ?? (await fetchGoogleQuote(h.googleTicker));
    price = q.price;
    currency = q.currency ?? h.currency;
  } else if (h.priceSource === "google") {
    if (!h.googleTicker) throw new Error("ยังไม่ได้ใส่ Google ticker");
    const q = await fetchGoogleQuote(h.googleTicker);
    price = q.price;
    currency = q.currency ?? h.currency;
  } else if (h.priceSource === "sec") {
    const keys = secKey ?? (await secKeys(db));
    if (!keys.length) throw new Error("ยังไม่ได้เชื่อมต่อ ก.ล.ต.");
    if (!h.secProjId) throw new Error("ยังไม่ได้เลือกกองทุนจาก ก.ล.ต.");
    const nav = await fetchSecNav(h.secProjId, keys, h.secFundClass);
    price = nav.nav;
    date = nav.navDate;
    currency = "THB";
  } else {
    throw new Error("รายการนี้ใช้ราคากรอกเอง");
  }
  await db.insert(prices)
    .values({ holdingId: h.id, date, price: String(price), currency, source: h.priceSource })
    .onConflictDoUpdate({ target: [prices.holdingId, prices.date], set: { price: String(price), currency, fetchedAt: new Date() } });
  if (currency !== h.currency) await db.update(holdings).set({ currency }).where(eq(holdings.id, h.id));
  return { price, date };
}

/** Every user's holdings (scheduled run), or only `userId`'s (their "refresh all" button). */
export async function refreshAllPrices(db: DB, userId?: number): Promise<JobResult> {
  const mine = userId === undefined ? undefined : eq(holdings.userId, userId);
  const list = await db.select().from(holdings).where(and(eq(holdings.archived, false), ne(holdings.priceSource, "manual"), mine));
  const failed: JobResult["failed"] = [];
  let updated = 0;
  const keys = await secKeys(db);
  // each user's sheet, fetched once per run (only for users with sheet-priced holdings)
  const sheets = new Map<number, PriceSheet | null>();
  for (const uid of new Set(list.filter((h) => h.priceSource === "sheet").map((h) => h.userId))) {
    try {
      sheets.set(uid, await loadPriceSheet(db, uid));
    } catch (e) {
      sheets.set(uid, null); // fall back to Google Finance pages
      failed.push({ name: "Google Sheet", error: (e as Error).message });
    }
  }
  for (const h of list) {
    try {
      await refreshHolding(db, h.id, keys, sheets.get(h.userId) ?? null);
      updated++;
    } catch (e) {
      failed.push({ name: h.name, error: (e as Error).message });
    }
    // sheet lookups hit no external site; be polite to the others
    if (!(h.priceSource === "sheet" && sheets.get(h.userId)?.has(h.googleTicker?.toUpperCase() ?? ""))) await new Promise((r) => setTimeout(r, 600));
  }
  // dividends for SEC-priced funds, once per fund (a failure here doesn't fail the price run)
  if (keys.length) {
    for (const projId of new Set(list.filter((h) => h.priceSource === "sec" && h.secProjId).map((h) => h.secProjId!))) {
      try {
        await saveSecDividends(db, projId, await fetchSecDividends(projId, keys));
      } catch (e) {
        failed.push({ name: `ปันผล ${projId}`, error: (e as Error).message });
      }
    }
  }
  // FX for every non-THB currency in use: Bank of Thailand first (published business days),
  // then the user's sheet, then Google Finance
  const currencies = [...new Set([
    ...(await db.select({ c: holdings.currency }).from(holdings).where(mine)).map((x) => x.c),
    ...(await db.select({ c: accounts.currency }).from(accounts).where(userId === undefined ? undefined : eq(accounts.userId, userId))).map((x) => x.c),
  ])].filter((c) => c !== "THB");
  const bot = currencies.length ? await refreshBotFx(db).catch(() => null) : null;
  for (const c of currencies) {
    try {
      if (bot?.ok && (await latestBotFx(db, c))) continue;
      const fromSheet = [...sheets.values()].find((s) => s?.has(`${c}-THB`))?.get(`${c}-THB`)?.price;
      const rate = fromSheet ?? (await fetchFxToThb(c));
      const source = fromSheet ? "sheet" : "google";
      await db.insert(fxRates).values({ currency: c, date: today(), rate: String(rate), source })
        .onConflictDoUpdate({ target: [fxRates.currency, fxRates.date], set: { rate: String(rate), source } });
    } catch (e) {
      failed.push({ name: `FX ${c}`, error: (e as Error).message });
    }
  }
  const r: JobResult = {
    ok: failed.length === 0,
    updated,
    failed,
    message: `อัปเดตราคา ${updated}/${list.length} รายการ${failed.length ? `, ล้มเหลว ${failed.length}` : ""}`,
  };
  await log(db, "prices", r, userId);
  return r;
}

/** Refreshes the shared US stock / ETF list for ticker search (whole list, or nothing on failure). */
export async function refreshUsSymbols(db: DB, userId?: number): Promise<JobResult> {
  let r: JobResult;
  try {
    const list = await fetchUsSymbols();
    const started = new Date();
    for (let i = 0; i < list.length; i += 1000) {
      await db.insert(symbols).values(list.slice(i, i + 1000).map((s) => ({ ...s, updatedAt: started })))
        .onConflictDoUpdate({
          target: [symbols.symbol, symbols.exchange],
          set: { name: orm.sql`excluded.name`, etf: orm.sql`excluded.etf`, updatedAt: started },
        });
    }
    // delisted: not in today's files
    const gone = await db.delete(symbols).where(orm.lt(symbols.updatedAt, started)).returning({ id: symbols.id });
    r = { ok: true, updated: list.length, failed: [], message: `หุ้น/ETF สหรัฐ ${list.length.toLocaleString()} รายการ${gone.length ? ` (ลบ ${gone.length})` : ""}` };
  } catch (e) {
    r = { ok: false, updated: 0, failed: [], message: `ดึงรายชื่อหุ้นสหรัฐไม่สำเร็จ: ${(e as Error).message}` };
  }
  await log(db, "us-symbols", r, userId);
  return r;
}

/** A BOT mid rate for `currency` from the last 7 days, or null. */
/**
 * THB per 1 unit of `currency` on `date` (the latest stored rate on or before it, else the earliest
 * after it); 1 for THB; null when no rate is stored at all.
 */
export async function thbRate(db: DB, currency: string, date = today()): Promise<number | null> {
  if (currency === "THB") return 1;
  const [before] = await db.select({ rate: fxRates.rate }).from(fxRates)
    .where(and(eq(fxRates.currency, currency), orm.lte(fxRates.date, date))).orderBy(orm.desc(fxRates.date)).limit(1);
  if (before) return Number(before.rate);
  const [after] = await db.select({ rate: fxRates.rate }).from(fxRates)
    .where(eq(fxRates.currency, currency)).orderBy(orm.asc(fxRates.date)).limit(1);
  return after ? Number(after.rate) : null;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

async function latestBotFx(db: DB, currency: string): Promise<boolean> {
  const since = new Date(Date.now() - 7 * 86_400_000).toLocaleDateString("sv-SE", { timeZone: "Asia/Bangkok" });
  const [row] = await db.select({ id: exchangeRates.id }).from(exchangeRates)
    .where(and(eq(exchangeRates.currency, currency), orm.gte(exchangeRates.date, since), orm.isNotNull(exchangeRates.mid))).limit(1);
  return Boolean(row);
}

/**
 * Bank of Thailand daily average exchange rates for the last 10 days (every currency), saved to
 * exchange_rates; the mid rate also goes to fx_rates (source "bot") for valuing holdings.
 */
export async function refreshBotFx(db: DB, userId?: number): Promise<JobResult> {
  // the Exchange Rates plan may be on another portal app with its own key: BOT_FX_TOKEN, else the shared token
  const token = process.env.BOT_FX_TOKEN || (await botConfig(db)).token;
  if (!token) return { ok: false, updated: 0, failed: [], message: "BOT exchange rates: no BOT_API_TOKEN" };
  const end = today();
  const start = new Date(Date.now() - 10 * 86_400_000).toLocaleDateString("sv-SE", { timeZone: "Asia/Bangkok" });
  let r: JobResult;
  try {
    const rows = await fetchBotFx(token, start, end);
    const s = (n: number | null) => (n === null ? null : String(n));
    for (const x of rows) {
      const v = { nameTh: x.nameTh, nameEn: x.nameEn, buyingSight: s(x.buyingSight), buyingTransfer: s(x.buyingTransfer), selling: s(x.selling), mid: s(x.mid), updatedAt: new Date() };
      await db.insert(exchangeRates).values({ date: x.date, currency: x.currency, ...v })
        .onConflictDoUpdate({ target: [exchangeRates.currency, exchangeRates.date], set: v });
      if (x.mid !== null) {
        await db.insert(fxRates).values({ currency: x.currency, date: x.date, rate: String(x.mid), source: "bot" })
          .onConflictDoUpdate({ target: [fxRates.currency, fxRates.date], set: { rate: String(x.mid), source: "bot" } });
      }
    }
    const days = new Set(rows.map((x) => x.date)).size;
    r = { ok: true, updated: rows.length, failed: [], message: `อัตราแลกเปลี่ยน ธปท. ${rows.length} รายการ (${days} วัน)` };
  } catch (e) {
    r = { ok: false, updated: 0, failed: [{ name: "BOT FX", error: (e as Error).message }], message: (e as Error).message };
  }
  await log(db, "bot-fx", r, userId);
  return r;
}

/** SEC Thailand open-fund list → sec_funds (for typo-tolerant fund search); stale rows removed. */
export async function refreshSecFunds(db: DB, userId?: number): Promise<JobResult> {
  const keys = await secKeys(db);
  if (!keys.length) return { ok: false, updated: 0, failed: [], message: "SEC funds: no SEC_API_KEY" };
  let r: JobResult;
  try {
    const started = new Date();
    const funds = await fetchAllSecFunds(keys);
    for (let i = 0; i < funds.length; i += 500) {
      const chunk = funds.slice(i, i + 500).map((f) => ({
        projId: f.projId, fundClass: f.fundClass ?? "", abbr: f.abbr, nameTh: f.nameTh, nameEn: f.nameEn,
        company: f.company, status: f.status, profile: f.profile ?? null, updatedAt: new Date(),
      }));
      await db.insert(secFunds).values(chunk).onConflictDoUpdate({
        target: [secFunds.projId, secFunds.fundClass],
        set: { abbr: orm.sql`excluded.abbr`, nameTh: orm.sql`excluded.name_th`, nameEn: orm.sql`excluded.name_en`, company: orm.sql`excluded.company`, status: orm.sql`excluded.status`, profile: orm.sql`excluded.profile`, updatedAt: orm.sql`excluded.updated_at` },
      });
    }
    await db.delete(secFunds).where(orm.lt(secFunds.updatedAt, started));
    r = { ok: true, updated: funds.length, failed: [], message: `กองทุน ก.ล.ต. ${funds.length} รายการ` };
  } catch (e) {
    r = { ok: false, updated: 0, failed: [{ name: "SEC funds", error: (e as Error).message }], message: (e as Error).message };
  }
  await log(db, "sec-funds", r, userId);
  return r;
}

async function saveSecDividends(db: DB, projId: string, rows: Awaited<ReturnType<typeof fetchSecDividends>>) {
  for (const d of rows) {
    const v = { bookCloseDate: d.bookCloseDate, perUnit: String(d.perUnit) };
    await db.insert(secDividends).values({ projId, fundClass: d.fundClass, payDate: d.payDate, ...v })
      .onConflictDoUpdate({ target: [secDividends.projId, secDividends.fundClass, secDividends.payDate], set: v });
  }
}

/**
 * Post standing monthly transfers that have come due (every user's, or only `userId`'s) as ordinary
 * transfer transactions, catching up any missed months. Each schedule's new rows and its
 * lastPostedDate move together in one DB transaction, and lastPostedDate only advances from the value
 * read here, so two runs at once never post the same month twice. Schedules touching an archived
 * account are left alone until it is restored.
 */
export async function postRecurringTransfers(db: DB, userId?: number, on = today()): Promise<JobResult> {
  const list = await db.select().from(recurringTransfers).where(userId === undefined ? undefined : eq(recurringTransfers.userId, userId));
  const failed: JobResult["failed"] = [];
  let updated = 0;
  const ids = [...new Set(list.flatMap((r) => [r.accountId, r.toAccountId]).filter((x): x is number => x !== null))];
  const cardIds = [...new Set(list.map((r) => r.cardId).filter((x): x is number => x !== null))];
  const archived = new Set(
    ids.length ? (await db.select({ id: accounts.id }).from(accounts).where(and(inArray(accounts.id, ids), eq(accounts.archived, true)))).map((a) => a.id) : [],
  );
  const archivedCards = new Set(
    cardIds.length ? (await db.select({ id: creditCards.id }).from(creditCards).where(and(inArray(creditCards.id, cardIds), eq(creditCards.archived, true)))).map((c) => c.id) : [],
  );
  const accIds = [...new Set(list.flatMap((r) => [r.accountId, r.toAccountId]).filter((x): x is number => x !== null))];
  const curOf = new Map(accIds.length ? (await db.select({ id: accounts.id, c: accounts.currency }).from(accounts).where(inArray(accounts.id, accIds))).map((a) => [a.id, a.c]) : []);
  for (const r of list) {
    const due = monthlyDueDates(r, r.lastPostedDate, on);
    if (!due.length) continue;
    if ((r.accountId !== null && archived.has(r.accountId)) || (r.toAccountId !== null && archived.has(r.toAccountId)) || (r.cardId !== null && archivedCards.has(r.cardId))) {
      failed.push({ name: r.note || `#${r.id}`, error: "account or card archived" });
      continue;
    }
    try {
      // an account in another currency: each entry carries its THB value (and a transfer between
      // currencies what arrives), at the rate of its own date
      const from = r.accountId !== null ? curOf.get(r.accountId) ?? "THB" : "THB";
      const to = r.kind === "transfer" && r.toAccountId !== null ? curOf.get(r.toAccountId) ?? "THB" : from;
      const fx = await Promise.all(due.map(async (date) => {
        const [a, b] = await Promise.all([thbRate(db, from, date), thbRate(db, to, date)]);
        if (a === null || b === null) throw new Error(`no ${a === null ? from : to} exchange rate`);
        return {
          amountThb: from === "THB" ? null : String(round2(Number(r.amount) * a)),
          toAmount: from === to ? null : String(round2((Number(r.amount) * a) / b)),
        };
      }));
      const posted = await db.transaction(async (tx) => {
        const moved = await tx.update(recurringTransfers).set({ lastPostedDate: due.at(-1)! })
          .where(and(eq(recurringTransfers.id, r.id), sql`${recurringTransfers.lastPostedDate} is not distinct from ${r.lastPostedDate}`))
          .returning({ id: recurringTransfers.id });
        if (!moved.length) return 0; // another run got there first
        await tx.insert(transactions).values(due.map((date, i) => ({
          ...fx[i]!,
          userId: r.userId, date, kind: r.kind, amount: r.amount, accountId: r.accountId, cardId: r.cardId, cardLine: "credit" as const,
          toAccountId: r.kind === "transfer" ? r.toAccountId : null, categoryId: r.kind === "transfer" ? null : r.categoryId, note: r.note,
        })));
        return due.length;
      });
      updated += posted;
    } catch (e) {
      failed.push({ name: r.note || `#${r.id}`, error: (e as Error).message });
    }
  }
  const res: JobResult = {
    ok: failed.length === 0,
    updated,
    failed,
    message: `recurring: ${updated} posted${failed.length ? `, ${failed.length} skipped` : ""}`,
  };
  if (updated || failed.length) await log(db, "recurring", res, userId);
  return res;
}

/** The holding's price for a round on `date`: the latest known by then, else the first one after it. */
export async function holdingPriceOn(db: DB, h: typeof holdings.$inferSelect, date: string): Promise<number | null> {
  if (h.priceSource === "manual") return Number(h.manualPrice) || null;
  const [before] = await db.select({ price: prices.price }).from(prices)
    .where(and(eq(prices.holdingId, h.id), orm.lte(prices.date, date))).orderBy(orm.desc(prices.date)).limit(1);
  const [row] = before ? [before] : await db.select({ price: prices.price }).from(prices)
    .where(eq(prices.holdingId, h.id)).orderBy(orm.asc(prices.date)).limit(1);
  return Number(row?.price ?? h.manualPrice) || null;
}

/** The columns a purchase adds to a holding: its baht cost, cost in its own currency, and units. */
export function addPurchase(p: { thb: number; local: number; units: number }) {
  return {
    units: sql`${holdings.units} + ${p.units.toFixed(6)}::numeric`,
    costTotal: sql`${holdings.costTotal} + ${String(round2(p.thb))}::numeric`,
    // null = not given (derived from the baht cost): stays that way
    costLocal: sql`${holdings.costLocal} + ${String(round2(p.local))}::numeric`,
  };
}

/**
 * Post the DCA rounds that have come due (every user's, or only `userId`'s): the money leaves the debit
 * account as a transfer into the holding (so it isn't an expense), and the holding's cost and units go up
 * by the round. Units are an estimate at the last known price; the user corrects them from the fund house.
 * dcaPostedThrough moves in the same DB transaction, and only from the value read here, so a missed run
 * catches up and nothing posts twice. A plan from before rounds were posted starts after the later of the
 * day the holding was added and the account's opening date: earlier rounds are in the figures typed in then.
 */
export async function postDca(db: DB, userId?: number, on = today()): Promise<JobResult> {
  const list = await db.select({ h: holdings, account: accounts }).from(holdings)
    .innerJoin(accounts, and(eq(accounts.id, holdings.dcaAccountId), eq(accounts.userId, holdings.userId)))
    .where(and(eq(holdings.archived, false), orm.gt(holdings.dcaAmount, "0"), userId === undefined ? undefined : eq(holdings.userId, userId)));
  const failed: JobResult["failed"] = [];
  let updated = 0;
  for (const { h, account } of list) {
    const added = h.createdAt.toLocaleDateString("sv-SE", { timeZone: "Asia/Bangkok" });
    const settled = h.dcaPostedThrough ?? added;
    const after = settled > account.openingDate ? settled : account.openingDate;
    const due = dcaDueDates({ frequency: h.dcaFrequency, day: h.dcaDay ?? 1, endDate: h.dcaEndDate }, after, on);
    if (!due.length) continue;
    try {
      if (account.archived) throw new Error("account archived");
      const thb = Number(h.dcaAmount);
      const rounds = await Promise.all(due.map(async (date) => {
        const [accountFx, holdingFx, price] = await Promise.all([thbRate(db, account.currency, date), thbRate(db, h.currency, date), holdingPriceOn(db, h, date)]);
        if (!accountFx || !holdingFx) throw new Error(`no ${accountFx ? h.currency : account.currency} exchange rate`);
        if (!price) throw new Error("no price yet");
        return { date, amount: round2(thb / accountFx), local: thb / holdingFx, units: thb / holdingFx / price };
      }));
      updated += await db.transaction(async (tx) => {
        const moved = await tx.update(holdings).set({
          dcaPostedThrough: due.at(-1)!,
          ...addPurchase({ thb: thb * due.length, local: rounds.reduce((s, r) => s + r.local, 0), units: rounds.reduce((s, r) => s + r.units, 0) }),
        }).where(and(eq(holdings.id, h.id), sql`${holdings.dcaPostedThrough} is not distinct from ${h.dcaPostedThrough}::date`))
          .returning({ id: holdings.id });
        if (!moved.length) return 0; // another run got there first
        await tx.insert(transactions).values(rounds.map((r) => ({
          userId: h.userId, date: r.date, kind: "transfer" as const, amount: String(r.amount),
          amountThb: account.currency === "THB" ? null : String(thb),
          accountId: account.id, holdingId: h.id, note: `DCA ${h.name}`,
        })));
        return rounds.length;
      });
    } catch (e) {
      failed.push({ name: h.name, error: (e as Error).message });
    }
  }
  const res: JobResult = {
    ok: failed.length === 0,
    updated,
    failed,
    message: `dca: ${updated} posted${failed.length ? `, ${failed.length} skipped` : ""}`,
  };
  if (updated || failed.length) await log(db, "dca", res, userId);
  return res;
}

export * from "./screener/edgar";
