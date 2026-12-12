import { Injectable } from "@nestjs/common";
import { ThrottlerGuard } from "@nestjs/throttler";
import { env } from "@/common/configs/configuration";
import { sameSecret } from "@/common/utils/secret";

type Req = { ip?: string; headers: Record<string, string | string[] | undefined> };

function header(req: Req, name: string): string | undefined {
  const v = req.headers[name];
  return Array.isArray(v) ? v[0] : v;
}


/**
 * Rate limits per visitor, not per client server. When the web client runs elsewhere (e.g. Vercel → Render),
 * every request reaches the API from the host's addresses; the client then sends the visitor's address in
 * X-Visitor-IP with X-Client-Secret = CLIENT_SHARED_SECRET, and only then is that address used.
 * Without the secret it falls back to req.ip (trust proxy covers same-host / compose setups).
 */
@Injectable()
export class ClientThrottlerGuard extends ThrottlerGuard {
  protected override async getTracker(req: Req): Promise<string> {
    const secret = env.clientSharedSecret;
    const sent = header(req, "x-client-secret");
    const visitor = header(req, "x-visitor-ip")?.split(",")[0]?.trim();
    if (visitor && sameSecret(sent, secret)) return visitor;
    return req.ip ?? "unknown";
  }
}
