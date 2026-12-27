export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Worth another try: blocked or rate-limited for now, or a server-side error. */
const RETRY = (status: number) => status === 403 || status === 429 || status >= 500;

/**
 * Runs `attempt` up to `tries` times, waiting longer each time, while it fails with a retryable status
 * or a network error. Returns the last response (which may still be an error one); throws the last network error.
 */
export async function withRetry(attempt: () => Promise<Response>, opts: { tries?: number; waitMs?: number } = {}): Promise<Response> {
  const { tries = 3, waitMs = 1000 } = opts;
  for (let n = 1; ; n++) {
    try {
      const res = await attempt();
      if (!RETRY(res.status) || n >= tries) return res;
      await res.body?.cancel();
    } catch (e) {
      if (n >= tries) throw e;
    }
    await sleep(waitMs * 2 ** (n - 1));
  }
}
