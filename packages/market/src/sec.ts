/**
 * SEC Thailand Open API v2 (mutual funds). Free subscription: https://api-portal.sec.or.th
 * The portal issues a primary and a secondary key; either works. Pass both to fall back
 * to the secondary when the primary is rejected (e.g. while regenerating it).
 * Endpoints follow the jwitmann/sec-go client (GET, header Ocp-Apim-Subscription-Key):
 *   /v2/fund/general-info/profiles?project_info=<text>
 *   /v2/fund/daily-info/nav?proj_id=..&start_nav_date=YYYY-MM-DD&end_nav_date=YYYY-MM-DD
 *   /v2/fund/daily-info/dividend-history?proj_id=..  (replaces /FundDailyInfo/{proj_id}/dividend)
 */
const BASE = "https://api.sec.or.th";

export interface SecFund {
  projId: string;
  abbr: string;
  nameTh: string | null;
  nameEn: string | null;
  company: string | null;
  fundClass: string | null;
  status: string | null;
  /** profile fields shown in the fund detail panel (full-list sync only) */
  profile?: SecFundProfile;
}

export interface SecFundProfile {
  companyEn: string | null;
  policy: string | null;
  investmentPolicy: string | null;
  managementStyle: string | null;
  country: string | null;
  feederMaster: string | null;
  feederCountry: string | null;
  fxHedging: string | null;
  initDate: string | null;
  retailType: string | null;
  taxIncentive: string | null;
  classDescription: string | null;
}

export interface SecNav {
  projId: string;
  fundClass: string | null;
  navDate: string;
  nav: number;
}

interface Paginated<T> { items?: T[]; next_cursor?: string }

/** One key, or [primary, secondary]. */
export type SecKey = string | readonly string[];

async function secGet<T>(path: string, key: SecKey, fetchImpl: typeof fetch): Promise<T> {
  const keys = (typeof key === "string" ? [key] : key).filter(Boolean);
  if (!keys.length) throw new Error("SEC API: no subscription key");
  for (const k of keys) {
    const res = await fetchImpl(BASE + path, {
      headers: { "Ocp-Apim-Subscription-Key": k, "Content-Type": "application/json" },
      signal: AbortSignal.timeout(20_000),
    });
    if (res.status === 401 || res.status === 403) continue; // try the next key
    if (!res.ok) throw new Error(`SEC API ${path}: HTTP ${res.status}`);
    if (res.status === 204) return {} as T; // no data for this fund
    const body = await res.text();
    return (body.trim() ? JSON.parse(body) : {}) as T;
  }
  throw new Error("SEC API: subscription key rejected");
}

type RawProfile = {
  proj_id: string; proj_abbr_name?: string; proj_name_th?: string; proj_name_en?: string;
  comp_name_th?: string; comp_name_en?: string; fund_class_name?: string; fund_status?: string;
  policy_desc?: string | null; investment_policy_desc?: string | null; management_style?: string | null;
  invest_country_flag?: string | null; feederfund_master_fund?: string | null; feederfund_country?: string | null;
  exchange_rate_protection_policy?: string | null; init_date?: string | null; proj_retail_type?: string | null;
  fund_class_tax_incentive_type?: string | null; fund_class_description?: string | null;
};

const s = (v: string | null | undefined) => (v && String(v).trim() ? String(v).trim() : null);

function profileOf(p: RawProfile): SecFundProfile {
  return {
    companyEn: s(p.comp_name_en), policy: s(p.policy_desc), investmentPolicy: s(p.investment_policy_desc),
    managementStyle: s(p.management_style), country: s(p.invest_country_flag), feederMaster: s(p.feederfund_master_fund),
    feederCountry: s(p.feederfund_country), fxHedging: s(p.exchange_rate_protection_policy), initDate: s(p.init_date)?.slice(0, 10) ?? null,
    retailType: s(p.proj_retail_type), taxIncentive: s(p.fund_class_tax_incentive_type), classDescription: s(p.fund_class_description),
  };
}

export async function searchSecFunds(query: string, key: SecKey, fetchImpl: typeof fetch = fetch): Promise<SecFund[]> {
  const q = new URLSearchParams({ project_info: query, page_size: "50" });
  const data = await secGet<Paginated<RawProfile>>(`/v2/fund/general-info/profiles?${q}`, key, fetchImpl);
  return (data.items ?? []).map((p) => ({
    projId: p.proj_id,
    abbr: (p.proj_abbr_name ?? "").trim().toUpperCase(),
    nameTh: p.proj_name_th ?? null,
    nameEn: p.proj_name_en ?? null,
    company: p.comp_name_th ?? null,
    fundClass: p.fund_class_name?.trim() || null,
    status: p.fund_status ?? null,
  }));
}

/** Every fund SEC Thailand lists that is open (Registered / IPO), one entry per class; ~120 requests. */
export async function fetchAllSecFunds(key: SecKey, fetchImpl: typeof fetch = fetch): Promise<SecFund[]> {
  const out: SecFund[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 1000; page++) {
    const q = new URLSearchParams({ page_size: "100", ...(cursor ? { next_cursor: cursor } : {}) });
    const data = await secGet<Paginated<RawProfile>>(`/v2/fund/general-info/profiles?${q}`, key, fetchImpl);
    for (const p of data.items ?? []) {
      if (p.fund_status !== "Registered" && p.fund_status !== "IPO") continue;
      const cls = p.fund_class_name?.trim();
      out.push({
        projId: p.proj_id, abbr: (p.proj_abbr_name ?? "").trim().toUpperCase(),
        nameTh: p.proj_name_th ?? null, nameEn: p.proj_name_en ?? null, company: p.comp_name_th ?? null,
        fundClass: cls || null, status: p.fund_status ?? null, profile: profileOf(p),
      });
    }
    cursor = data.next_cursor || undefined;
    if (!cursor || !data.items?.length) break;
  }
  if (out.length < 500) throw new Error(`SEC fund list: only ${out.length} open funds, refusing to replace the list`);
  return out;
}

type RawNav = { proj_id: string; fund_class_name?: string; nav_date: string; last_val: number | string };

export function pickLatestNav(items: RawNav[], fundClass?: string | null): SecNav | null {
  const wanted = fundClass?.trim().toUpperCase();
  const rows = items
    .filter((n) => !wanted || (n.fund_class_name ?? "").trim().toUpperCase() === wanted)
    .map((n) => ({ projId: n.proj_id, fundClass: n.fund_class_name?.trim() || null, navDate: String(n.nav_date).slice(0, 10), nav: Number(n.last_val) }))
    .filter((n) => Number.isFinite(n.nav) && n.nav > 0);
  rows.sort((a, b) => b.navDate.localeCompare(a.navDate));
  return rows[0] ?? null;
}

function ymd(d: Date) {
  return d.toISOString().slice(0, 10);
}

/** Latest NAV within the last two weeks (covers holidays). */
export async function fetchSecNav(projId: string, key: SecKey, fundClass?: string | null, fetchImpl: typeof fetch = fetch): Promise<SecNav> {
  const end = new Date();
  const start = new Date(end.getTime() - 14 * 86_400_000);
  const q = new URLSearchParams({ proj_id: projId, start_nav_date: ymd(start), end_nav_date: ymd(end), page_size: "100" });
  if (fundClass) q.set("fund_class_name", fundClass);
  const data = await secGet<Paginated<RawNav>>(`/v2/fund/daily-info/nav?${q}`, key, fetchImpl);
  const nav = pickLatestNav(data.items ?? [], fundClass);
  if (!nav) throw new Error(`SEC API: no NAV for ${projId}${fundClass ? ` (${fundClass})` : ""} in the last 14 days`);
  return nav;
}

export interface SecDividend {
  projId: string;
  /** share class abbreviation, e.g. "K-USA-A(D)" or the fund code for single-class funds */
  fundClass: string;
  bookCloseDate: string | null;
  /** payment date, YYYY-MM-DD */
  payDate: string;
  /** baht per unit */
  perUnit: number;
}

type RawDividend = { proj_id: string; class_abbr_name?: string; book_close_date?: string; dividend_date?: string; dividend_value?: number | string };

export function parseSecDividends(items: RawDividend[]): SecDividend[] {
  return items.flatMap((d) => {
    const payDate = String(d.dividend_date ?? "").slice(0, 10);
    const perUnit = Number(d.dividend_value);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(payDate) || !Number.isFinite(perUnit) || perUnit <= 0) return [];
    const book = String(d.book_close_date ?? "").slice(0, 10);
    return [{ projId: d.proj_id, fundClass: (d.class_abbr_name ?? "").trim(), bookCloseDate: /^\d{4}-\d{2}-\d{2}$/.test(book) ? book : null, payDate, perUnit }];
  });
}

/** Every dividend a fund has paid (all classes), via /v2/fund/daily-info/dividend-history. */
export async function fetchSecDividends(projId: string, key: SecKey, fetchImpl: typeof fetch = fetch): Promise<SecDividend[]> {
  const out: SecDividend[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 20; page++) {
    const q = new URLSearchParams({ proj_id: projId, page_size: "100", ...(cursor ? { next_cursor: cursor } : {}) });
    const data = await secGet<Paginated<RawDividend>>(`/v2/fund/daily-info/dividend-history?${q}`, key, fetchImpl);
    const items = (data.items ?? []).filter((d) => d.proj_id === projId);
    out.push(...parseSecDividends(items));
    cursor = data.next_cursor || undefined;
    if (!cursor || !data.items?.length || data.items.length < 100) break;
  }
  return out;
}

/* ---------- factsheet (latest monthly snapshot) ---------- */

export interface SecFactsheet {
  /** month-end the snapshot describes, YYYY-MM-DD */
  asOf: string | null;
  /** RS1 (lowest) … RS8 */
  risk: { level: number | null; code: string | null; description: string | null } | null;
  /** % per period ("3 months", "1 year", "year to date", "inception date" …) */
  returns: { period: string; fund: number | null; benchmark: number | null; volatility: number | null; benchmarkVolatility: number | null }[];
  /** % a year: the prospectus maximum and what is actually charged */
  fees: { name: string; max: number | null; actual: number | null }[];
  allocation: { name: string; percent: number }[];
  topHoldings: { name: string; percent: number }[];
  benchmarks: string[];
  urls: { factsheet: string | null; prospectus: string | null };
}

type Snap = { start_date?: string | null; end_date?: string | null; fund_class_name?: string | null };
type RawPerf = Snap & { performance_type_desc?: string; reference_period?: string; performance_value?: string | number | null };
type RawFee = Snap & { fee_type_desc?: string; rate?: number | string | null; actual_value?: number | string | null };
type RawAsset = Snap & { asset_seq?: number; asset_name?: string; asset_ratio?: number | string };
type RawRisk = Snap & { risk_spectrum?: string; risk_spectrum_desc?: string };
type RawBench = Snap & { group_seq?: number; benchmark?: string };
type RawUrl = Snap & { amc_url_factsheet?: string | null; pdf_factsheet?: string | null; as_of_date?: string | null };

const n = (v: unknown) => { if (v === null || v === undefined || v === "") return null; const x = Number(v); return Number.isFinite(x) ? x : null; };
const when = (r: Snap & { as_of_date?: string | null }) => String(r.start_date ?? r.end_date ?? r.as_of_date ?? "").slice(0, 10) || "-";
/** rows of the newest snapshot, for the wanted class when rows carry one (else the first class listed) */
function latest<T extends Snap>(rows: T[], cls?: string | null): T[] {
  const classes = [...new Set(rows.map((r) => r.fund_class_name?.trim()).filter(Boolean))] as string[];
  const want = classes.length ? (classes.find((c) => c.toUpperCase() === cls?.trim().toUpperCase()) ?? classes[0]) : null;
  const mine = want ? rows.filter((r) => r.fund_class_name?.trim() === want) : rows;
  const top = mine.map(when).sort().at(-1);
  return top ? mine.filter((r) => when(r) === top) : [];
}

export function parseSecFactsheet(raw: { perf: RawPerf[]; fees: RawFee[]; alloc: RawAsset[]; top: RawAsset[]; risk: RawRisk[]; bench: RawBench[]; urls: RawUrl[] }, cls?: string | null): SecFactsheet {
  const perf = latest(raw.perf, cls);
  const ORDER = ["3 months", "6 months", "year to date", "1 year", "3 years", "5 years", "10 years", "inception date"];
  const periods = [...new Set(perf.map((p) => p.reference_period ?? ""))].filter(Boolean)
    .sort((a, b) => (ORDER.indexOf(a) + 99) % 99 - (ORDER.indexOf(b) + 99) % 99);
  const val = (period: string, type: RegExp) => n(perf.find((p) => p.reference_period === period && type.test(p.performance_type_desc ?? ""))?.performance_value);
  const returns = periods.map((period) => ({
    period,
    fund: val(period, /^ผลตอบแทนกองทุน/),
    benchmark: val(period, /^ผลตอบแทน(ของ)?ตัวชี้วัด/),
    volatility: val(period, /^ความผันผวนของกองทุน/),
    benchmarkVolatility: val(period, /^ความผันผวนของตัวชี้วัด/),
  }));
  const risk = latest(raw.risk)[0];
  const level = risk?.risk_spectrum?.match(/\d+/)?.[0];
  const assets = (rows: RawAsset[]) => latest(rows).sort((a, b) => (a.asset_seq ?? 0) - (b.asset_seq ?? 0))
    .map((a) => ({ name: (a.asset_name ?? "").trim(), percent: n(a.asset_ratio) ?? 0 })).filter((a) => a.name);
  const url = latest(raw.urls, cls)[0];
  const dates = [perf[0], latest(raw.fees, cls)[0], latest(raw.alloc)[0]].filter(Boolean).map((r) => when(r!)).sort();
  return {
    asOf: dates.at(-1) ?? null,
    risk: risk ? { level: level ? Number(level) : null, code: risk.risk_spectrum ?? null, description: risk.risk_spectrum_desc?.trim() || null } : null,
    returns,
    fees: latest(raw.fees, cls).map((f) => ({ name: (f.fee_type_desc ?? "").trim(), max: n(f.rate), actual: n(f.actual_value) })).filter((f) => f.name),
    allocation: assets(raw.alloc),
    topHoldings: assets(raw.top),
    benchmarks: [...new Set(latest(raw.bench).sort((a, b) => (a.group_seq ?? 0) - (b.group_seq ?? 0)).map((b) => (b.benchmark ?? "").trim()).filter(Boolean))],
    urls: { factsheet: url?.pdf_factsheet ?? null, prospectus: url?.amc_url_factsheet ?? null },
  };
}

/**
 * The fund's latest factsheet: 7 requests (performance, fees, asset allocation, top 5, risk,
 * benchmark, document links), each limited to the last ~3 months so one page is enough.
 */
export async function fetchSecFactsheet(projId: string, key: SecKey, fundClass?: string | null, fetchImpl: typeof fetch = fetch): Promise<SecFactsheet> {
  const since = ymd(new Date(Date.now() - 95 * 86_400_000));
  const get = async <T,>(path: string, dated = true) => {
    const out: T[] = [];
    let cursor = "";
    for (let page = 0; page < 5; page++) { // a few share classes × 2-3 months fit in 1-3 pages
      const q = new URLSearchParams({ proj_id: projId, page_size: "100", ...(dated ? { start_date: since } : {}), ...(cursor ? { next_cursor: cursor } : {}) });
      const res = await secGet<Paginated<T>>(`/v2/fund/factsheet/${path}?${q}`, key, fetchImpl);
      out.push(...(res.items ?? []));
      cursor = res.next_cursor ?? "";
      if (!cursor) break;
    }
    return out;
  };
  const [perf, fees, alloc, top, risk, bench, urls] = await Promise.all([
    get<RawPerf>("performance"), get<RawFee>("fees"), get<RawAsset>("asset-allocation"), get<RawAsset>("top5-holdings"),
    get<RawRisk>("risk-spectrum"), get<RawBench>("benchmarks"), get<RawUrl>("urls", false),
  ]);
  return parseSecFactsheet({ perf, fees, alloc, top, risk, bench, urls }, fundClass);
}
