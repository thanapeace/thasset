import { type DB, getSetting, jobRuns, SETTING } from "@thasset/db";
import { createEdgar, fetchHistory, latestFiling } from "@thasset/market";

/** Who we say we are to the US SEC: env SEC_EDGAR_CONTACT, else Settings. */
export async function edgarContact(db: DB): Promise<{ contact: string | null; fromEnv: boolean }> {
  const env = process.env.SEC_EDGAR_CONTACT?.trim();
  return env ? { contact: env, fromEnv: true } : { contact: await getSetting(db, SETTING.SEC_EDGAR_CONTACT), fromEnv: false };
}

const APPLE = 320193;

/**
 * Can this server reach what the stock screener needs: SEC financial data, a 10-K document (only served
 * to a declared contact) and Yahoo price history. One short request each.
 */
export async function probeScreenerSources(db: DB, userId?: number): Promise<{ ok: boolean; message: string }> {
  const { contact } = await edgarContact(db);
  if (!contact) return { ok: false, message: "no SEC contact set" };
  const parts: string[] = [];
  let ok = true;
  const check = async <T>(name: string, run: () => Promise<{ value: T; info: string }>): Promise<T | null> => {
    const t = Date.now();
    try {
      const { value, info } = await run();
      parts.push(`${name} ✓ ${info} ${Date.now() - t} ms`);
      return value;
    } catch (e) {
      ok = false;
      parts.push(`${name} ✗ ${(e as Error).message}`);
      return null;
    }
  };
  const need = <T>(v: T | null): T => { if (v === null) throw new Error("not found"); return v; };
  try {
    const edgar = createEdgar({ contact });
    const filing = await check("SEC", async () => {
      const f = need(latestFiling(need(await edgar.submissions(APPLE)), "10-K"));
      return { value: f, info: `(AAPL 10-K ${f.filed})` };
    });
    if (filing) await check("10-K", async () => {
      const html = need(await edgar.filingDocument(APPLE, filing.accession, filing.document));
      return { value: true, info: `${Math.round(html.length / 1024)} KB` };
    });
    await check("Yahoo", async () => {
      const h = need(await fetchHistory("AAPL", "2020-08-01", "2020-09-30", "1mo"));
      return { value: true, info: `${h.bars.length} bars` };
    });
  } catch (e) {
    ok = false;
    parts.push((e as Error).message);
  }
  const message = parts.join(" · ");
  await db.insert(jobRuns).values({ job: "screener-check", userId, ok, message });
  return { ok, message };
}
