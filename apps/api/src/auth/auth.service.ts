import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { ForbiddenException,
  BadRequestException, ConflictException, Inject, Injectable, Logger, type OnApplicationBootstrap, UnauthorizedException,
} from "@nestjs/common";
import { type DB, getSetting, getSettings, orm, SETTING, seedUser, setSetting, users } from "@thasset/db";
import type { AuthProviders, GoogleSignIn, LoginResponse, Me } from "@thasset/shared";
import type { SessionUser } from "@/common/auth/session-user";
import { env } from "@/common/configs/configuration";
import { DATABASE } from "@/common/database/database.module";
import { currentLocale, tr } from "@/common/i18n/locale";

const { and, eq, isNull, lt, sql } = orm;

const DAY_S = 60 * 60 * 24;
const USER_TTL_S = 30 * DAY_S;
const GUEST_TTL_S = 400 * DAY_S; // the browser's only key to a guest's data
const MIN_PASSWORD = 8;
const MAX_PASSWORD = 128; // scrypt cost grows with input; cap it
const USERNAME = /^[a-z0-9._-]{3,32}$/;
const CACHE_MS = 30_000;

const scryptAsync = promisify(scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(16);
  return `scrypt$${salt.toString("hex")}$${(await scryptAsync(pw, salt, 64)).toString("hex")}`;
}

async function verifyHash(pw: string, stored: string | null): Promise<boolean> {
  const [algo, salt, hash] = (stored ?? "").split("$");
  if (algo !== "scrypt" || !salt || !hash) return false;
  const expected = Buffer.from(hash, "hex");
  return timingSafeEqual(await scryptAsync(pw, Buffer.from(salt, "hex"), expected.length), expected);
}

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

type UserRow = typeof users.$inferSelect;
const isGuestRow = (u: UserRow) => u.username === null && u.googleSub === null;
const toSession = (u: UserRow): SessionUser => ({
  id: u.id, username: u.username, email: u.email, isAdmin: u.isAdmin,
  isGuest: isGuestRow(u), hasPassword: u.passwordHash !== null, google: u.googleSub !== null,
});

const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_ISSUERS = new Set(["https://accounts.google.com", "accounts.google.com"]);

/**
 * Accounts: guests (no username — the browser keeps their token) and registered users
 * (username + scrypt password). Tokens are `<uid>.<version>.<exp>.<hmac>`; bumping a user's
 * token_version (password change) invalidates their other sessions.
 */
@Injectable()
export class AuthService implements OnApplicationBootstrap {
  private readonly logger = new Logger("Auth");
  private secret: string | null = null;
  private readonly cache = new Map<number, { row: UserRow; at: number }>();

  constructor(@Inject(DATABASE) private readonly db: DB) {}

  /** APP_PASSWORD (optional) becomes the "admin" user's password if it has none yet. */
  async onApplicationBootstrap() {
    if (!env.envPassword) return;
    const [admin] = await this.db.select().from(users).where(eq(users.username, "admin"));
    if (admin?.passwordHash) return;
    const passwordHash = await hashPassword(env.envPassword);
    if (admin) await this.db.update(users).set({ passwordHash }).where(eq(users.id, admin.id));
    else {
      const [u] = await this.db.insert(users).values({ username: "admin", passwordHash, isAdmin: true }).returning();
      await seedUser(this.db, u!.id);
    }
    this.logger.log('user "admin" now signs in with APP_PASSWORD');
  }

  me(u: SessionUser): Me {
    return {
      id: u.id, username: u.username, email: u.email, displayName: u.username ?? u.email,
      isGuest: u.isGuest, isAdmin: u.isAdmin, hasPassword: u.hasPassword, google: u.google,
    };
  }

  // ---- Google ---------------------------------------------------------------

  /** Client id + secret: env (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET) wins over Settings. */
  private async googleConfig(): Promise<{ clientId: string; clientSecret: string } | null> {
    let clientId = process.env.GOOGLE_CLIENT_ID || "";
    let clientSecret = process.env.GOOGLE_CLIENT_SECRET || "";
    if (!clientId || !clientSecret) {
      const s = await getSettings(this.db, [SETTING.GOOGLE_CLIENT_ID, SETTING.GOOGLE_CLIENT_SECRET]);
      clientId ||= s[SETTING.GOOGLE_CLIENT_ID] ?? "";
      clientSecret ||= s[SETTING.GOOGLE_CLIENT_SECRET] ?? "";
    }
    return clientId && clientSecret ? { clientId, clientSecret } : null;
  }

  async providers(): Promise<AuthProviders> {
    return { googleClientId: (await this.googleConfig())?.clientId ?? null };
  }

  /**
   * Finish "Sign in with Google": swap the code for an ID token (server to Google over TLS with the
   * client secret + PKCE verifier), check it, then sign in the account linked to that Google id.
   * New Google id: links to the signed-in account (a guest keeps their data), else a new account.
   * Accounts are matched only on Google's `sub`, never on email.
   */
  async googleSignIn(current: SessionUser | undefined, b: GoogleSignIn): Promise<LoginResponse> {
    if (current) this.notDemo(current); // no linking a Google account to the shared demo account
    const cfg = await this.googleConfig();
    if (!cfg) throw new BadRequestException(tr("ยังไม่ได้ตั้งค่าการเข้าสู่ระบบด้วย Google", "Google sign-in isn't set up"));
    const failed = () => new UnauthorizedException(tr("เข้าสู่ระบบด้วย Google ไม่สำเร็จ", "Google sign-in failed"));
    if (!b.code || !b.redirectUri || !b.codeVerifier || !b.nonce) throw failed();

    const res = await fetch(GOOGLE_TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code: b.code, client_id: cfg.clientId, client_secret: cfg.clientSecret,
        redirect_uri: b.redirectUri, grant_type: "authorization_code", code_verifier: b.codeVerifier,
      }),
      signal: AbortSignal.timeout(15_000),
    }).catch(() => null);
    if (!res?.ok) throw failed();
    const idToken = ((await res.json().catch(() => ({}))) as { id_token?: string }).id_token;
    // received directly from Google's token endpoint over TLS: per OIDC Core 3.1.3.7 the TLS check
    // stands in for the signature; the claims still have to match this client and request
    let claims: { iss?: string; aud?: string; exp?: number; nonce?: string; sub?: string; email?: string; email_verified?: boolean };
    try {
      claims = JSON.parse(Buffer.from(idToken!.split(".")[1]!, "base64url").toString("utf8"));
    } catch {
      throw failed();
    }
    if (!GOOGLE_ISSUERS.has(claims.iss ?? "") || claims.aud !== cfg.clientId || !claims.sub
      || !claims.exp || claims.exp * 1000 < Date.now() || claims.nonce !== b.nonce) throw failed();
    const email = claims.email && claims.email_verified !== false ? claims.email.toLowerCase() : null;

    const [linked] = await this.db.select().from(users).where(eq(users.googleSub, claims.sub));
    // admin-only sign-in: only a Google id already linked to an admin; never a new account or a new link
    if (env.adminOnlyLogin && !linked?.isAdmin) {
      throw new ForbiddenException(tr("เข้าสู่ระบบได้เฉพาะผู้ดูแลระบบ", "Only admins can sign in on this server"));
    }
    if (linked) {
      if (current && !current.isGuest && current.id !== linked.id) {
        throw new ConflictException(tr("บัญชี Google นี้เชื่อมกับผู้ใช้อื่นอยู่แล้ว", "This Google account is already linked to another user"));
      }
      const [row] = await this.db.update(users).set({ email }).where(eq(users.id, linked.id)).returning();
      this.cache.delete(linked.id);
      return this.issue(row!);
    }
    const [admin] = await this.db.select({ id: users.id }).from(users).where(eq(users.isAdmin, true)).limit(1);
    let row: UserRow;
    if (current) {
      // link to the signed-in account; a guest becomes a registered user and keeps their data
      [row] = (await this.db.update(users)
        .set({ googleSub: claims.sub, email, ...(current.isGuest && !admin ? { isAdmin: true } : {}) })
        .where(eq(users.id, current.id)).returning()) as [UserRow];
    } else {
      [row] = (await this.db.insert(users).values({ googleSub: claims.sub, email, isAdmin: !admin }).returning()) as [UserRow];
      await seedUser(this.db, row.id, currentLocale());
    }
    this.cache.delete(row.id);
    return this.issue(row);
  }

  // ---- sign up / in -------------------------------------------------------

  /** A fresh guest with the default categories and plan. */
  async createGuest(): Promise<LoginResponse> {
    const [u] = await this.db.insert(users).values({}).returning();
    await seedUser(this.db, u!.id, currentLocale());
    return this.issue(u!);
  }

  /** Register: a guest keeps their data (fills in username/password); anyone else gets a new account. */
  async register(current: SessionUser | undefined, rawUsername: string, password: string): Promise<LoginResponse> {
    const username = this.checkUsername(rawUsername);
    this.checkPassword(password);
    const [taken] = await this.db.select({ id: users.id }).from(users).where(eq(users.username, username));
    if (taken) throw new ConflictException(tr("ชื่อผู้ใช้นี้มีคนใช้แล้ว", "Username is already taken"));
    const passwordHash = await hashPassword(password);
    // the first registered account on a server becomes its admin (manages the shared API keys)
    const [admin] = await this.db.select({ id: users.id }).from(users).where(eq(users.isAdmin, true)).limit(1);
    const isAdmin = !admin;
    let row: UserRow;
    if (current?.isGuest) {
      [row] = (await this.db.update(users).set({ username, passwordHash, isAdmin, tokenVersion: sql`${users.tokenVersion} + 1` })
        .where(eq(users.id, current.id)).returning()) as [UserRow];
    } else {
      [row] = (await this.db.insert(users).values({ username, passwordHash, isAdmin }).returning()) as [UserRow];
      await seedUser(this.db, row.id, currentLocale());
    }
    this.cache.delete(row.id);
    return this.issue(row);
  }

  async login(rawUsername: string, password: string): Promise<LoginResponse> {
    const username = rawUsername.trim().toLowerCase();
    const [u] = username ? await this.db.select().from(users).where(eq(users.username, username)) : [];
    // hash even on unknown users so timing doesn't reveal which usernames exist
    const ok = await verifyHash(password.slice(0, MAX_PASSWORD), u?.passwordHash ?? (await this.dummyHash()));
    // admin-only sign-in: a non-admin gets the same answer as a wrong password (no hint which accounts exist)
    if (!u || !ok || (env.adminOnlyLogin && !u.isAdmin && !env.isDemo(u.username))) throw new UnauthorizedException(tr("ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง", "Incorrect username or password"));
    return this.issue(u);
  }

  /** Change password; other devices are signed out. */
  async changePassword(user: SessionUser, current: string, next: string): Promise<LoginResponse> {
    this.notDemo(user);
    if (user.isGuest) throw new BadRequestException(tr("สมัครสมาชิกก่อนจึงจะตั้งรหัสผ่านได้", "Sign up before setting a password"));
    const [u] = await this.db.select().from(users).where(eq(users.id, user.id));
    // a Google-only account sets its first password without a current one
    if (!u || (u.passwordHash !== null && !(await verifyHash(current.slice(0, MAX_PASSWORD), u.passwordHash)))) {
      throw new BadRequestException(tr("รหัสผ่านปัจจุบันไม่ถูกต้อง", "Current password is incorrect"));
    }
    this.checkPassword(next);
    const [row] = await this.db.update(users)
      .set({ passwordHash: await hashPassword(next), tokenVersion: sql`${users.tokenVersion} + 1` })
      .where(eq(users.id, user.id)).returning();
    this.cache.delete(user.id);
    return this.issue(row!);
  }

  /** Delete the account and every row it owns (FK cascade). Registered users confirm with their password. */
  async deleteAccount(user: SessionUser, password: string) {
    this.notDemo(user);
    if (user.hasPassword) {
      const [u] = await this.db.select().from(users).where(eq(users.id, user.id));
      if (!u || !(await verifyHash(password.slice(0, MAX_PASSWORD), u.passwordHash))) throw new BadRequestException(tr("รหัสผ่านไม่ถูกต้อง", "Incorrect password"));
    }
    await this.db.delete(users).where(eq(users.id, user.id));
    this.cache.delete(user.id);
  }

  /** The shared demo account (DEMO_USERNAME) stays usable for the next visitor. */
  private notDemo(user: SessionUser) {
    if (env.isDemo(user.username)) throw new ForbiddenException(tr("บัญชีทดลองใช้เปลี่ยนรหัสผ่าน เชื่อม Google หรือลบไม่ได้", "The demo account's password, Google link and account can't be changed"));
  }

  /** Guests not seen for `days` days are removed with their data. */
  async deleteStaleGuests(days = env.guestTtlDays): Promise<number> {
    const cutoff = new Date(Date.now() - days * DAY_S * 1000);
    const gone = await this.db.delete(users).where(and(isNull(users.username), isNull(users.googleSub), lt(users.lastSeenAt, cutoff))).returning({ id: users.id });
    for (const g of gone) this.cache.delete(g.id);
    return gone.length;
  }

  // ---- tokens -------------------------------------------------------------

  async issue(u: UserRow): Promise<LoginResponse> {
    const maxAge = isGuestRow(u) ? GUEST_TTL_S : USER_TTL_S;
    const body = `${u.id}.${u.tokenVersion}.${Math.floor(Date.now() / 1000) + maxAge}`;
    return { token: `${body}.${await this.hmac(body)}`, maxAge };
  }

  /** Token -> user, or null (bad signature, expired, old version, deleted user). */
  async authenticate(token: string | undefined): Promise<SessionUser | null> {
    const parts = token?.split(".") ?? [];
    if (parts.length !== 4) return null;
    const [uid, ver, exp, sig] = parts as [string, string, string, string];
    if (Number(exp) * 1000 < Date.now()) return null;
    if (!safeEqual(sig, await this.hmac(`${uid}.${ver}.${exp}`))) return null;
    const u = await this.load(Number(uid));
    if (!u || u.tokenVersion !== Number(ver)) return null;
    return toSession(u);
  }

  /** Cached user row; also bumps last_seen_at at most once an hour (keeps active guests alive). */
  private async load(id: number): Promise<UserRow | null> {
    const hit = this.cache.get(id);
    if (hit && Date.now() - hit.at < CACHE_MS) return hit.row;
    const [row] = await this.db.select().from(users).where(eq(users.id, id));
    if (!row) {
      this.cache.delete(id);
      return null;
    }
    if (Date.now() - row.lastSeenAt.getTime() > 3_600_000) {
      await this.db.update(users).set({ lastSeenAt: new Date() }).where(eq(users.id, id));
    }
    this.cache.set(id, { row, at: Date.now() });
    return row;
  }

  private checkUsername(raw: string): string {
    const username = raw.trim().toLowerCase();
    if (!USERNAME.test(username)) throw new BadRequestException(tr("ชื่อผู้ใช้ 3–32 ตัว ใช้ a–z, 0–9 และ . _ - ได้", "Username must be 3–32 characters: a–z, 0–9 and . _ -"));
    return username;
  }

  private checkPassword(pw: string) {
    if (pw.length < MIN_PASSWORD) throw new BadRequestException(tr(`รหัสผ่านต้องยาวอย่างน้อย ${MIN_PASSWORD} ตัวอักษร`, `Password must be at least ${MIN_PASSWORD} characters`));
    if (pw.length > MAX_PASSWORD) throw new BadRequestException(tr(`รหัสผ่านยาวได้ไม่เกิน ${MAX_PASSWORD} ตัวอักษร`, `Password can be at most ${MAX_PASSWORD} characters`));
  }

  /** A real-sized hash to verify against for unknown usernames, so timing doesn't reveal which exist. */
  private dummy: Promise<string> | null = null;
  private dummyHash() {
    this.dummy ??= hashPassword(randomBytes(16).toString("hex"));
    return this.dummy;
  }

  private async sessionSecret(): Promise<string> {
    if (env.envSessionSecret) return env.envSessionSecret;
    if (!this.secret) {
      this.secret = await getSetting(this.db, SETTING.SESSION_SECRET);
      if (!this.secret) {
        this.secret = randomBytes(32).toString("hex");
        await setSetting(this.db, SETTING.SESSION_SECRET, this.secret);
      }
    }
    return this.secret;
  }

  private async hmac(data: string): Promise<string> {
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(await this.sessionSecret()), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data));
    return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
  }
}
