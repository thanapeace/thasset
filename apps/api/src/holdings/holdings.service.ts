import { BadGatewayException, Inject, Injectable } from "@nestjs/common";
import { num as toNum, round2 } from "@thasset/core";
import { accounts, holdings, orm, prices, secDividends, secFunds, symbols, type DB } from "@thasset/db";
import { refreshAllPrices, refreshHolding, secKeys } from "@thasset/jobs";
import { fetchSecFactsheet, searchSecFunds, type SecFactsheet, type SecFund, type SecFundProfile } from "@thasset/market";
import { navLag, type SaveHoldingResult } from "@thasset/shared";
import { DATABASE } from "@/common/database/database.module";
import { type Body, bool, fail, num, optInt, optNum, optStr, str } from "@/common/utils/body";
import { todayISO } from "@/common/utils/date";
import { found, ownedOr404 } from "@/common/utils/owner";
import { localizeJobMessage, localizeJobResult } from "@/common/i18n/jobs";
import { tr } from "@/common/i18n/locale";

const { and, asc, eq, sql } = orm;

/** SEC fund search answers (shared reference data, same for everyone), kept 30 minutes. */
/** fund factsheets change monthly: keep each for 6 hours */
const SHEET_CACHE = new Map<string, { at: number; sheet: SecFactsheet }>();
const SHEET_CACHE_MS = 6 * 3_600_000;
const SEC_CACHE = new Map<string, { at: number; funds: Awaited<ReturnType<typeof searchSecFunds>> }>();
const SEC_CACHE_MS = 30 * 60_000;
const ASSET = ["thai_fund", "foreign_fund", "thai_stock", "foreign_stock", "etf", "gold", "crypto", "bond", "other"] as const;
/** Asset type a Google ticker implies: BTC-USD crypto, PTT:BKK Thai stock, else a foreign stock. */
function typeFromTicker(ticker: string): (typeof ASSET)[number] {
  if (/^[A-Z0-9]{2,10}-[A-Z]{3}$/.test(ticker)) return "crypto";
  if (ticker.endsWith(":BKK")) return "thai_stock";
  return "foreign_stock";
}

const SOURCES = ["google", "sheet", "sec", "manual"] as const;

@Injectable()
export class HoldingsService {
  constructor(@Inject(DATABASE) private readonly db: DB) {}

  /** Holdings with latest price, FX to THB and gain. `value` is null when the FX rate is missing. */
  async list(uid: number, includeArchived = false) {
    const d = this.db;
    const [hs, latest, fx, divs, funds] = await Promise.all([
      d.select().from(holdings).where(eq(holdings.userId, uid)).orderBy(asc(holdings.archived), asc(holdings.id)),
      d.execute(sql`select distinct on (p.holding_id) p.holding_id, p.price, p.date, p.currency, p.source
        from prices p join holdings h on h.id = p.holding_id where h.user_id = ${uid}
        order by p.holding_id, p.date desc`),
      // a Bank of Thailand rate from the last 7 days wins over a newer Google / sheet one
      d.execute(sql`select distinct on (currency) currency, rate, date, source from fx_rates
        order by currency, (source = 'bot' and date >= current_date - 7) desc, date desc`),
      // dividends paid in the last 12 months for the user's SEC funds, per class
      d.execute(sql`select d.proj_id, d.fund_class, sum(d.per_unit) as per_unit, max(d.pay_date) as last_date, count(*) as times
        from sec_dividends d where d.pay_date > current_date - 365
        and d.proj_id in (select sec_proj_id from holdings where user_id = ${uid} and sec_proj_id is not null)
        group by d.proj_id, d.fund_class`),
      // where the user's SEC funds invest, for when their NAV comes out (T+1 / T+2)
      d.execute(sql`select proj_id, fund_class, profile->>'country' as country, profile->>'feederMaster' as feeder_master
        from sec_funds where proj_id in (select sec_proj_id from holdings where user_id = ${uid} and sec_proj_id is not null)`),
    ]);
    type SF = { proj_id: string; fund_class: string; country: string | null; feeder_master: string | null };
    const fundRows = funds as unknown as SF[];
    /** the holding's class, else any class of the fund (they invest alike) */
    const lagFor = (projId: string | null, cls: string | null) => {
      if (!projId) return null;
      const rows = fundRows.filter((r) => r.proj_id === projId);
      const want = cls?.trim().toUpperCase();
      const r = rows.find((x) => x.fund_class.toUpperCase() === want) ?? rows[0];
      return r ? navLag({ country: r.country, feederMaster: r.feeder_master }) : null;
    };
    type D = { proj_id: string; fund_class: string; per_unit: string; last_date: string; times: string };
    const divRows = divs as unknown as D[];
    /** the holding's class, or (no class / "main") the fund's only paying class */
    const dividendFor = (projId: string | null, cls: string | null) => {
      if (!projId) return null;
      const rows = divRows.filter((r) => r.proj_id === projId);
      const want = cls?.trim().toUpperCase();
      const hit = want && want !== "MAIN" ? rows.find((r) => r.fund_class.toUpperCase() === want) : rows.length === 1 ? rows[0] : undefined;
      return hit ? { perUnit: toNum(hit.per_unit), lastDate: String(hit.last_date).slice(0, 10), times: Number(hit.times) } : null;
    };
    type P = { holding_id: number; price: string; date: string; currency: string; source: string };
    type F = { currency: string; rate: string; date: string; source: string };
    const priceBy = new Map((latest as unknown as P[]).map((p) => [Number(p.holding_id), p]));
    const fxRows = new Map((fx as unknown as F[]).map((f) => [f.currency, f]));
    const fxBy = new Map([...fxRows].map(([c, f]) => [c, toNum(f.rate)]));
    return hs
      .filter((h) => includeArchived || !h.archived)
      .map((h) => {
        const p = priceBy.get(h.id);
        const price = h.priceSource === "manual" || !p ? toNum(h.manualPrice) || (p ? toNum(p.price) : 0) : toNum(p.price);
        const priceDate = h.priceSource === "manual" ? null : p ? String(p.date).slice(0, 10) : null;
        const fxRate = h.currency === "THB" ? 1 : fxBy.get(h.currency) ?? null;
        const units = toNum(h.units);
        const valueLocal = units * price;
        const value = fxRate === null ? null : valueLocal * fxRate;
        const cost = toNum(h.costTotal);
        const gain = value === null ? null : value - cost;
        // non-THB: split the THB gain into the price move (in its own currency) and the currency move
        const costLocal = h.currency === "THB" ? cost : h.costLocal !== null ? toNum(h.costLocal) : fxRate ? cost / fxRate : null;
        const gainLocal = costLocal === null ? null : valueLocal - costLocal;
        const gainLocalPct = gainLocal !== null && costLocal ? gainLocal / costLocal : null;
        const fxGain = h.currency === "THB" || gain === null || gainLocal === null || fxRate === null ? null : gain - gainLocal * fxRate;
        const dv = dividendFor(h.secProjId, h.secFundClass);
        const dividend12m = dv ? { perUnit: dv.perUnit, amount: dv.perUnit * units, lastDate: dv.lastDate, times: dv.times, yield: price > 0 ? dv.perUnit / price : null } : null;
        const f = fxRows.get(h.currency);
        const fxDate = h.currency === "THB" || !f ? null : String(f.date).slice(0, 10);
        const fxSource = h.currency === "THB" || !f ? null : f.source;
        return { ...h, price, priceDate, fxRate, fxDate, fxSource, priceThb: fxRate === null ? null : price * fxRate, units, valueLocal, value, cost, dividend12m, costLocal, costLocalGiven: h.costLocal !== null, gainLocal, gainLocalPct, fxGain, gain, gainPct: gain !== null && cost > 0 ? gain / cost : null, navLag: h.priceSource === "sec" ? lagFor(h.secProjId, h.secFundClass) : null };
      });
  }

  /** THB per unit now: a recent BOT rate first, else the latest stored one. */
  private async fxNow(currency: string): Promise<number | null> {
    const r = await this.db.execute(sql`select rate from fx_rates where currency = ${currency}
      order by (source = 'bot' and date >= current_date - 7) desc, date desc limit 1`);
    const row = (r as unknown as { rate: string }[])[0];
    return row ? toNum(row.rate) : null;
  }

  /** Cost in THB and (non-THB) in the holding's currency; one of the two is enough. */
  private async readCost(b: Body, currency: string) {
    const thb = optNum(b, "costTotal");
    if (currency === "THB") {
      if (thb === null) fail(tr("ใส่ต้นทุนรวม", "Enter the total cost"));
      return { costTotal: String(thb), costLocal: null };
    }
    const local = optNum(b, "costLocal");
    if (thb === null && local === null) fail(tr(`ใส่ต้นทุนเป็น ${currency} หรือเป็นบาท`, `Enter the cost in ${currency} or in baht`));
    if (thb !== null) return { costTotal: String(thb), costLocal: local === null ? null : String(local) };
    const fx = await this.fxNow(currency);
    if (!fx) fail(tr(`ยังไม่มีอัตรา ${currency} · ใส่ต้นทุนเป็นบาทด้วย`, `No ${currency} rate yet · also enter the cost in baht`));
    return { costTotal: String(Math.round(local! * fx! * 100) / 100), costLocal: String(local) };
  }

  private read(b: Body) {
    const name = str(b, "name");
    if (!name) fail(tr("ใส่ชื่อกองทุน/หุ้น", "Enter the fund / stock name"));
    const assetType = str(b, "assetType") as (typeof ASSET)[number];
    const priceSource = str(b, "priceSource") as (typeof SOURCES)[number];
    if (!ASSET.includes(assetType) || !SOURCES.includes(priceSource)) fail(tr("ประเภทไม่ถูกต้อง", "Invalid type"));
    const googleTicker = optStr(b, "googleTicker")?.toUpperCase() ?? null;
    const secProjId = optStr(b, "secProjId");
    const byTicker = priceSource === "google" || priceSource === "sheet";
    if (byTicker && !googleTicker) fail(tr("ค้นหาและเลือกหุ้น / ETF / คริปโตก่อน", "Search for and pick a stock / ETF / coin first"));
    // SYMBOL:EXCHANGE (PTT:BKK, BRK.B:NYSE) or a coin pair (BTC-USD, DOGE-USD)
    if (byTicker && googleTicker && !/^[A-Z0-9.\-]+:[A-Z]+$|^[A-Z0-9]{2,10}-[A-Z]{3}$/.test(googleTicker)) fail(tr("ticker ไม่ถูกต้อง · เลือกจากผลการค้นหาอีกครั้ง", "Invalid ticker · pick it from the search again"));
    if (priceSource === "sec" && !secProjId) fail(tr("ค้นหาและเลือกกองทุนก่อน", "Search for and pick a fund first"));
    // funds are priced from SEC, never by a ticker: a ticker with a fund type means the type is wrong
    let type: (typeof ASSET)[number] = assetType;
    if (byTicker && googleTicker && (assetType === "thai_fund" || assetType === "foreign_fund")) type = typeFromTicker(googleTicker);
    const manualPrice = optNum(b, "manualPrice");
    if (priceSource === "manual" && manualPrice === null) fail(tr("ใส่ราคา/NAV ล่าสุด", "Enter the latest price / NAV"));
    return {
      name, assetType: type, priceSource, googleTicker, secProjId,
      secFundClass: optStr(b, "secFundClass"),
      units: String(num(b, "units", tr("จำนวนหน่วย", "units"))),
      currency: (str(b, "currency") || "THB").toUpperCase(),
      manualPrice: manualPrice === null ? null : String(manualPrice),
      ...this.readDca(b),
      note: optStr(b, "note"),
    };
  }

  /** DCA per round + how often + debit account; the monthly figure follows (weekly = × 52 / 12). */
  private readDca(b: Body) {
    const dcaFrequency = (str(b, "dcaFrequency") || "monthly") as "monthly" | "weekly";
    if (dcaFrequency !== "monthly" && dcaFrequency !== "weekly") fail(tr("ความถี่ DCA ไม่ถูกต้อง", "Invalid DCA frequency"));
    // older clients send only monthlyDca
    const amount = Math.max(0, optNum(b, "dcaAmount") ?? optNum(b, "monthlyDca") ?? 0);
    const dcaAccountId = amount > 0 ? optInt(b, "dcaAccountId") : null;
    const dcaDay = amount > 0 ? optInt(b, "dcaDay") : null;
    if (dcaDay !== null && (dcaDay < 1 || dcaDay > (dcaFrequency === "weekly" ? 7 : 31))) fail(tr("วัน DCA ไม่ถูกต้อง", "Invalid DCA day"));
    const dcaEndDate = amount > 0 ? optStr(b, "dcaEndDate") : null;
    if (dcaEndDate !== null && !/^\d{4}-\d{2}-\d{2}$/.test(dcaEndDate)) fail(tr("วันที่สิ้นสุด DCA ไม่ถูกต้อง", "Invalid DCA end date"));
    return {
      dcaAmount: String(amount),
      dcaFrequency,
      dcaAccountId,
      dcaDay,
      dcaEndDate,
      monthlyDca: String(round2(dcaFrequency === "weekly" ? (amount * 52) / 12 : amount)),
    };
  }

  /** Create or update, then try to fetch a price for non-manual sources. */
  async save(uid: number, id: number | null, b: Body): Promise<SaveHoldingResult> {
    const base = this.read(b);
    const data = { ...base, ...(await this.readCost(b, base.currency)) };
    if (data.dcaAccountId !== null) {
      const [acc] = await this.db.select({ id: accounts.id }).from(accounts)
        .where(and(eq(accounts.id, data.dcaAccountId), eq(accounts.userId, uid)));
      if (!acc) fail(tr("ไม่พบบัญชีที่หักเงิน DCA", "The DCA account wasn't found"));
    }
    // a new or changed plan posts from its next round; earlier rounds are in the units and cost typed in
    let dcaPostedThrough: string | undefined = todayISO();
    if (id) {
      const [old] = await this.db.select().from(holdings).where(this.own(uid, id));
      const same = old && Number(old.dcaAmount) === Number(data.dcaAmount) && old.dcaFrequency === data.dcaFrequency
        && old.dcaDay === data.dcaDay && old.dcaAccountId === data.dcaAccountId && !(old.dcaEndDate && old.dcaEndDate < todayISO());
      if (same) dcaPostedThrough = undefined; // left as it is
    }
    let savedId = id;
    if (id) found(await this.db.update(holdings).set({ ...data, dcaPostedThrough }).where(this.own(uid, id)).returning({ id: holdings.id }), tr("กองทุน/หุ้น", "Fund / stock"));
    else savedId = (await this.db.insert(holdings).values({ ...data, dcaPostedThrough, userId: uid }).returning({ id: holdings.id }))[0]!.id;
    const result: SaveHoldingResult = { id: savedId! };
    if (data.priceSource !== "manual") {
      try {
        result.refresh = { ok: true, ...(await refreshHolding(this.db, savedId!)) };
      } catch (e) {
        result.refresh = { ok: false, error: localizeJobMessage((e as Error).message) };
      }
    }
    return result;
  }

  private own(uid: number, id: number) {
    return and(eq(holdings.id, id), eq(holdings.userId, uid));
  }

  async refreshOne(uid: number, id: number) {
    await ownedOr404(this.db, holdings, id, uid, tr("กองทุน/หุ้น", "Fund / stock"));
    try {
      return await refreshHolding(this.db, id);
    } catch (e) {
      throw new BadGatewayException(localizeJobMessage((e as Error).message));
    }
  }

  async refreshAll(uid: number) {
    return localizeJobResult(await refreshAllPrices(this.db, uid));
  }

  async setManualPrice(uid: number, id: number, b: Body) {
    const price = num(b, "price", tr("ราคา", "price"));
    if (price <= 0) fail(tr("ราคาต้องมากกว่า 0", "Price must be greater than 0"));
    const today = todayISO();
    found(await this.db.update(holdings).set({ manualPrice: String(price) }).where(this.own(uid, id)).returning({ id: holdings.id }), tr("กองทุน/หุ้น", "Fund / stock"));
    await this.db.insert(prices).values({ holdingId: id, date: today, price: String(price), source: "manual" })
      .onConflictDoUpdate({ target: [prices.holdingId, prices.date], set: { price: String(price), source: "manual" } });
    return { id, price, date: today };
  }

  async remove(uid: number, id: number) {
    found(await this.db.delete(holdings).where(this.own(uid, id)).returning({ id: holdings.id }), tr("กองทุน/หุ้น", "Fund / stock"));
  }

  /**
   * US stocks / ETFs by ticker or name (local copy of the Nasdaq symbol directory): exact ticker
   * first, then tickers starting with it, then names containing it.
   */
  async symbolSearch(q: string) {
    const query = q.trim().slice(0, 40);
    if (!query) return [];
    const up = query.toUpperCase().replace(/:.*$/, "");
    const like = `%${query.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    const esc = query.replace(/[\\%_]/g, (c) => `\\${c}`);
    // exact ticker · ticker prefix · name starts with it · a word in the name starts with it · anywhere
    const bareUp = up.replace(/[.\-\s]/g, "");
    const rank = sql<number>`case when ${symbols.symbol} = ${up} or replace(${symbols.symbol}, '.', '') = ${bareUp} then 0
      when ${symbols.symbol} like ${`${up}%`} or replace(${symbols.symbol}, '.', '') like ${`${bareUp}%`} then 1
      when ${symbols.name} ilike ${`${esc}%`} then 2 when ${symbols.name} ilike ${`% ${esc}%`} then 3 else 4 end`;
    const cols = { symbol: symbols.symbol, name: symbols.name, exchange: symbols.exchange, etf: symbols.etf, rank };
    const bare = up.replace(/[.\-\s]/g, ""); // BRKB finds BRK.B
    const strict = await this.db.select(cols).from(symbols)
      .where(orm.or(orm.like(symbols.symbol, `${up}%`), sql`replace(${symbols.symbol}, '.', '') like ${`${bare}%`}`, orm.ilike(symbols.name, like)))
      .orderBy(rank, symbols.etf, sql`length(replace(${symbols.symbol}, '.', ''))`, symbols.symbol)
      .limit(15);
    const strip = ({ rank: _r, ...x }: (typeof strict)[number]) => x;
    if (query.length < 3) return strict.map(strip);
    // typos: edit distance to the company's first word ("tesal" → Tesla) or to the ticker ("googel" → GOOGL)
    const lq = query.toLowerCase();
    const maxD = query.length >= 5 ? 2 : 1;
    const dName = sql`levenshtein(${lq}, coalesce(substring(lower(${symbols.name}) from '^[a-z0-9]+'), ''))`;
    const dSym = query.length >= 4 ? sql`levenshtein(${bare}, replace(${symbols.symbol}, '.', ''))` : sql`99`;
    const d = sql<number>`least(${dName}, ${dSym})`;
    const sw = sql<number>`strict_word_similarity(${lq}, lower(${symbols.name}))`;
    const near = await this.db.select({ symbol: symbols.symbol, name: symbols.name, exchange: symbols.exchange, etf: symbols.etf }).from(symbols)
      .where(sql`${d} between 1 and ${maxD} and (${d} < 2 or ${sw} > 0.2)`)
      .orderBy(d, sql`${sw} desc`, symbols.etf, sql`length(${symbols.symbol})`)
      .limit(10);
    // exact / prefix hits first, then typo matches, then names that merely contain the text
    const seen = new Set<string>();
    const out = [...strict.filter((x) => x.rank <= 3).map(strip), ...near, ...strict.filter((x) => x.rank > 3).map(strip)]
      .filter((x) => { const k = `${x.symbol}:${x.exchange}`; return seen.has(k) ? false : (seen.add(k), true); });
    return out.slice(0, 15);
  }

  async secSearch(_uid: number, q: string) {
    const query = q.trim().slice(0, 60);
    if (!query) return [];
    const keys = await secKeys(this.db);
    if (!keys.length) fail(tr("ยังไม่ได้เชื่อมต่อ ก.ล.ต.", "SEC Thailand is not connected yet"));
    const local = await this.localFundSearch(query);
    if (local) return local;
    // no local list yet: ask SEC; cache answers so repeated prefixes don't spend quota
    const key = query.toLowerCase();
    const hit = SEC_CACHE.get(key);
    if (hit && hit.at > Date.now() - SEC_CACHE_MS) return hit.funds;
    const funds = await searchSecFunds(query, keys);
    if (SEC_CACHE.size >= 500) SEC_CACHE.delete(SEC_CACHE.keys().next().value!);
    SEC_CACHE.set(key, { at: Date.now(), funds });
    return funds;
  }

  /**
   * Fund search on the synced SEC list: code / class (case and dashes ignored), then names,
   * then the closest by trigram similarity so small typos still match ("kusa", "k-usaa").
   * null when the list hasn't been synced yet.
   */
  private async localFundSearch(query: string): Promise<SecFund[] | null> {
    const [any] = await this.db.select({ id: secFunds.id }).from(secFunds).limit(1);
    if (!any) return null;
    const up = query.toUpperCase();
    const bare = up.replace(/[\s\-_.()]/g, "");
    const esc = query.replace(/[\\%_]/g, (c) => `\\${c}`);
    const abbrBare = sql`upper(translate(${secFunds.abbr}, ' -_.()', ''))`;
    const classBare = sql`upper(translate(${secFunds.fundClass}, ' -_.()', ''))`;
    const rank = sql<number>`case when ${abbrBare} = ${bare} or ${classBare} = ${bare} then 0
      when ${abbrBare} like ${`${bare}%`} or ${classBare} like ${`${bare}%`} then 1
      when ${secFunds.nameEn} ilike ${`%${esc}%`} or ${secFunds.nameTh} ilike ${`%${esc}%`} then 2 else 3 end`;
    const sim = sql<number>`greatest(similarity(${secFunds.abbr}, ${up}), word_similarity(${query.toLowerCase()}, lower(coalesce(${secFunds.nameEn}, ''))), word_similarity(${query}, coalesce(${secFunds.nameTh}, '')))`;
    const cols = { projId: secFunds.projId, abbr: secFunds.abbr, nameTh: secFunds.nameTh, nameEn: secFunds.nameEn, company: secFunds.company, fundClass: secFunds.fundClass, status: secFunds.status };
    const rows = await this.db.select(cols).from(secFunds)
      .where(query.length >= 3 ? sql`${rank} < 3 or ${sim} > 0.4` : sql`${rank} < 3`)
      .orderBy(rank, sql`${sim} desc`, secFunds.abbr, secFunds.fundClass)
      .limit(30);
    return rows.map((r) => ({ ...r, fundClass: r.fundClass || null }));
  }

  /** One Thai fund for the detail panel: profile (local list), latest factsheet (SEC, cached), dividends. */
  async secFund(projId: string, cls: string | null) {
    if (!/^[A-Z0-9_]{3,30}$/i.test(projId)) fail(tr("รหัสกองทุนไม่ถูกต้อง", "Invalid fund id"));
    const rows = await this.db.select().from(secFunds).where(eq(secFunds.projId, projId)).orderBy(asc(secFunds.fundClass));
    const classes = rows.map((r) => r.fundClass).filter(Boolean);
    const row = rows.find((r) => cls && r.fundClass.toUpperCase() === cls.toUpperCase()) ?? rows[0];
    const fundClass = row?.fundClass || cls || null;
    const keys = await secKeys(this.db);
    const cacheKey = `${projId}|${fundClass ?? ""}`;
    let sheet = SHEET_CACHE.get(cacheKey);
    let factsheetError: string | null = null;
    if (!sheet || sheet.at < Date.now() - SHEET_CACHE_MS) {
      if (keys.length) {
        try {
          sheet = { at: Date.now(), sheet: await fetchSecFactsheet(projId, keys, fundClass) };
          if (SHEET_CACHE.size >= 300) SHEET_CACHE.delete(SHEET_CACHE.keys().next().value!);
          SHEET_CACHE.set(cacheKey, sheet);
        } catch (e) {
          factsheetError = (e as Error).message;
        }
      } else factsheetError = tr("ยังไม่ได้เชื่อมต่อ ก.ล.ต.", "SEC Thailand is not connected yet");
    }
    const divs = await this.db.select({ fundClass: secDividends.fundClass, payDate: secDividends.payDate, perUnit: secDividends.perUnit })
      .from(secDividends).where(eq(secDividends.projId, projId)).orderBy(orm.desc(secDividends.payDate)).limit(40);
    const want = fundClass?.toUpperCase();
    const ownDivs = want && want !== "MAIN" && divs.some((d) => d.fundClass.toUpperCase() === want) ? divs.filter((d) => d.fundClass.toUpperCase() === want) : divs;
    return {
      projId, fundClass, classes,
      abbr: row?.abbr ?? projId, nameTh: row?.nameTh ?? null, nameEn: row?.nameEn ?? null, company: row?.company ?? null, status: row?.status ?? null,
      profile: (row?.profile ?? null) as SecFundProfile | null,
      factsheet: sheet?.sheet ?? null, factsheetError,
      dividends: ownDivs.slice(0, 12).map((d) => ({ fundClass: d.fundClass, payDate: d.payDate, perUnit: toNum(d.perUnit) })),
    };
  }
}
