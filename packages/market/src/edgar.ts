import { sleep, withRetry } from "./retry";

/**
 * SEC EDGAR (US company filings): free, no key. The SEC asks automated clients to say who they are in the
 * User-Agent and to stay under 10 requests a second; www.sec.gov answers 403 without a real contact.
 * https://www.sec.gov/os/accessing-edgar-data
 */
const DATA = "https://data.sec.gov";
const ARCHIVES = "https://www.sec.gov/Archives/edgar/data";

export class EdgarError extends Error {
  constructor(readonly what: string, readonly status: number | null, detail?: string) {
    super(`SEC EDGAR ${what}: ${status === null ? detail ?? "network error" : `HTTP ${status}`}`);
    this.name = "EdgarError";
  }
}

/** One value per company for a tag and period (e.g. NetIncomeLoss, USD, CY2024). */
export interface EdgarFrame {
  tag: string;
  uom: string;
  data: { accn: string; cik: number; entityName: string; end: string; val: number }[];
}

export interface EdgarSubmissions {
  cik: string;
  name: string;
  sic: string;
  sicDescription: string;
  tickers: string[];
  exchanges: (string | null)[];
  /** the newest filings, one array per column */
  filings: { recent: { accessionNumber: string[]; filingDate: string[]; reportDate: string[]; form: string[]; primaryDocument: string[] } };
}

export interface EdgarFact { start?: string; end: string; val: number; accn: string; fy: number | null; fp: string | null; form: string; filed: string }
export interface EdgarCompanyFacts {
  cik: number;
  entityName: string;
  /** taxonomy (us-gaap, dei) → tag → unit → reported values */
  facts: Record<string, Record<string, { units: Record<string, EdgarFact[]> }>>;
}

/** A contact that can go in an HTTP header: one line of printable ASCII, 200 characters at most. */
export const isEdgarContact = (s: string) => /^[\x21-\x7e](?:[\x20-\x7e]{0,198}[\x21-\x7e])?$/.test(s);

export interface EdgarOptions {
  /** sent as the User-Agent of every request */
  contact: string;
  fetchImpl?: typeof fetch;
  perSecond?: number;
  /** first wait before a retry; doubles each time */
  retryWaitMs?: number;
}

/** A client whose requests share one rate limit. Methods return null when EDGAR has no such document (404). */
export function createEdgar({ contact, fetchImpl = fetch, perSecond = 5, retryWaitMs = 1000 }: EdgarOptions) {
  if (!isEdgarContact(contact)) throw new Error("SEC EDGAR: contact must be one line of plain English characters");
  const gap = 1000 / perSecond;
  let next = 0;
  /** Waits for this request's turn, so requests start at least `gap` ms apart (retries too). */
  const turn = async () => {
    const at = Math.max(Date.now(), next);
    next = at + gap;
    const wait = at - Date.now();
    if (wait > 0) await sleep(wait);
  };

  async function get<T>(what: string, url: string, read: (r: Response) => Promise<T>): Promise<T | null> {
    let res: Response;
    try {
      res = await withRetry(async () => {
        await turn();
        return fetchImpl(url, { headers: { "User-Agent": contact }, signal: AbortSignal.timeout(60_000) });
      }, { waitMs: retryWaitMs });
    } catch (e) {
      throw new EdgarError(what, null, (e as Error).message);
    }
    if (res.status === 404) return null;
    if (!res.ok) throw new EdgarError(what, res.status);
    try {
      return await read(res);
    } catch (e) {
      throw new EdgarError(what, null, `unreadable response (${(e as Error).message})`);
    }
  }
  const json = <T>(what: string, url: string) => get<T>(what, url, (r) => r.json() as Promise<T>);
  const cik10 = (cik: number) => `CIK${String(cik).padStart(10, "0")}`;

  return {
    /** `period`: CY2024 (a year), CY2024Q4I (a moment at the end of a quarter) */
    frames: (tag: string, unit: string, period: string) =>
      json<EdgarFrame>(`frames ${tag} ${period}`, `${DATA}/api/xbrl/frames/us-gaap/${tag}/${unit}/${period}.json`),
    submissions: (cik: number) => json<EdgarSubmissions>(`submissions ${cik}`, `${DATA}/submissions/${cik10(cik)}.json`),
    companyFacts: (cik: number) => json<EdgarCompanyFacts>(`companyfacts ${cik}`, `${DATA}/api/xbrl/companyfacts/${cik10(cik)}.json`),
    /** The filing's main document, as HTML text. */
    filingDocument: (cik: number, accession: string, file: string) =>
      get(`document ${accession}`, `${ARCHIVES}/${cik}/${accession.replace(/-/g, "")}/${file}`, (r) => r.text()),
  };
}
export type Edgar = ReturnType<typeof createEdgar>;

/** The newest filing of a form (e.g. "10-K") among the recent ones. */
export function latestFiling(s: EdgarSubmissions, form: string): { accession: string; filed: string; document: string } | null {
  const r = s.filings.recent;
  const i = r.form.indexOf(form); // newest first
  return i < 0 ? null : { accession: r.accessionNumber[i]!, filed: r.filingDate[i]!, document: r.primaryDocument[i]! };
}
