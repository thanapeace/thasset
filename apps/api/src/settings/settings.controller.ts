import { BadRequestException, Body, ForbiddenException, Controller, DefaultValuePipe, Delete, Get, Inject, Param, ParseIntPipe, Post, Put, Query } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { type DB, getSettings, getUserSetting, holdings, jobRuns, orm, SETTING, type SettingKey, setSetting, setUserSetting, USER_SETTING } from "@thasset/db";
import { botConfig, edgarContact, probeScreenerSources, secKeys } from "@thasset/jobs";
import { fetchPriceSheet, isEdgarContact, priceSheetTemplate, sheetCsvUrl } from "@thasset/market";
import type { DataSource, EdgarContact, Integration, SourceCheck, IntegrationKey, PriceSheetStatus } from "@thasset/shared";
import type { SessionUser } from "@/common/auth/session-user";
import { CurrentUser, Uid } from "@/common/decorators/user.decorator";
import { DATABASE } from "@/common/database/database.module";
import { tr } from "@/common/i18n/locale";

/** Integration key → app_settings key + the env var that overrides it. */
const INTEGRATIONS: Record<IntegrationKey, { setting: SettingKey; envVar: string }> = {
  sec: { setting: SETTING.SEC_API_KEY, envVar: "SEC_API_KEY" },
  sec_secondary: { setting: SETTING.SEC_API_KEY_SECONDARY, envVar: "SEC_API_KEY_SECONDARY" },
  bot: { setting: SETTING.BOT_API_TOKEN, envVar: "BOT_API_TOKEN" },
  google_client_id: { setting: SETTING.GOOGLE_CLIENT_ID, envVar: "GOOGLE_CLIENT_ID" },
  google_client_secret: { setting: SETTING.GOOGLE_CLIENT_SECRET, envVar: "GOOGLE_CLIENT_SECRET" },
};
const isIntegration = (k: string): k is IntegrationKey => k in INTEGRATIONS;

@ApiTags("settings")
@Controller("settings")
export class SettingsController {
  constructor(@Inject(DATABASE) private readonly db: DB) {}

  /** Which data sources are ready. */
  @Get("sources")
  async sources(@Uid() uid: number): Promise<DataSource[]> {
    const [sec, bot, sheet] = await Promise.all([secKeys(this.db), botConfig(this.db), getUserSetting(this.db, uid, USER_SETTING.PRICE_SHEET_URL)]);
    return [
      { key: "sheet", name: "Google Sheets (GOOGLEFINANCE)", ok: Boolean(sheet), note: tr("ราคาหุ้นที่คุณเลือก จากชีตของคุณ", "Prices for the holdings you choose, from your own sheet") },
      { key: "google", name: "Google Finance", ok: true, note: tr("ราคาหุ้น/ETF และค่าเงิน", "Stock / ETF prices and FX rates") },
      { key: "sec", name: tr("ก.ล.ต. (NAV กองทุน)", "SEC Thailand (fund NAV)"), ok: sec.length > 0, note: tr("NAV กองทุนรวมไทย", "Thai mutual fund NAVs") },
      { key: "bot", name: tr("ธปท. (อัตราแลกเปลี่ยน)", "Bank of Thailand (exchange rates)"), ok: Boolean(bot.token), note: tr("อัตราแลกเปลี่ยนเงินตราต่างประเทศ", "Foreign exchange rates") },
    ];
  }

  /** Server-wide data-source keys (masked). Admin only: they apply to every user. */
  @Get("integrations")
  async integrations(@CurrentUser() user: SessionUser): Promise<Integration[]> {
    if (!user.isAdmin) throw new ForbiddenException(tr("เฉพาะแอดมิน", "Admin only"));
    const saved = await getSettings(this.db, Object.values(INTEGRATIONS).map((i) => i.setting));
    return (Object.keys(INTEGRATIONS) as IntegrationKey[]).map((key) => {
      const { setting, envVar } = INTEGRATIONS[key];
      const fromEnv = Boolean(process.env[envVar]);
      const value = fromEnv ? process.env[envVar]! : saved[setting];
      return { key, configured: Boolean(value), fromEnv, hint: value ? value.slice(-4) : null };
    });
  }

  /** Save keys; blank fields are left unchanged. */
  @Put("integrations")
  async saveIntegrations(@CurrentUser() user: SessionUser, @Body() body: Record<string, unknown>): Promise<Integration[]> {
    if (!user.isAdmin) throw new ForbiddenException(tr("เฉพาะแอดมิน", "Admin only"));
    for (const [k, v] of Object.entries(body ?? {})) {
      if (!isIntegration(k) || typeof v !== "string" || !v.trim()) continue;
      if (/\s/.test(v.trim())) throw new BadRequestException(tr("คีย์ต้องไม่มีช่องว่าง", "Keys must not contain spaces"));
      await setSetting(this.db, INTEGRATIONS[k].setting, v.trim());
    }
    return this.integrations(user);
  }

  @Delete("integrations/:key")
  async removeIntegration(@CurrentUser() user: SessionUser, @Param("key") key: string): Promise<Integration[]> {
    if (!user.isAdmin) throw new ForbiddenException(tr("เฉพาะแอดมิน", "Admin only"));
    if (!isIntegration(key)) throw new BadRequestException(tr("ไม่รู้จักคีย์นี้", "Unknown key"));
    await setSetting(this.db, INTEGRATIONS[key].setting, null);
    return this.integrations(user);
  }

  /** Name / email the server gives the US SEC with every EDGAR request. Admin only. */
  @Get("edgar-contact")
  async edgarContact(@CurrentUser() user: SessionUser): Promise<EdgarContact> {
    if (!user.isAdmin) throw new ForbiddenException(tr("เฉพาะแอดมิน", "Admin only"));
    return edgarContact(this.db);
  }

  /** Body { contact }: blank removes it. */
  @Put("edgar-contact")
  async saveEdgarContact(@CurrentUser() user: SessionUser, @Body() body: { contact?: unknown }): Promise<EdgarContact> {
    if (!user.isAdmin) throw new ForbiddenException(tr("เฉพาะแอดมิน", "Admin only"));
    const contact = typeof body?.contact === "string" ? body.contact.trim() : "";
    // it goes into an HTTP header
    if (contact && !isEdgarContact(contact)) throw new BadRequestException(tr("ใช้ตัวอักษรอังกฤษบรรทัดเดียว ไม่เกิน 200 ตัว", "Use one line of English characters, 200 at most"));
    await setSetting(this.db, SETTING.SEC_EDGAR_CONTACT, contact || null);
    return edgarContact(this.db);
  }

  /** Try SEC data, a 10-K document and Yahoo prices once from this server. */
  @Post("edgar-contact/test")
  async testEdgar(@CurrentUser() user: SessionUser): Promise<SourceCheck> {
    if (!user.isAdmin) throw new ForbiddenException(tr("เฉพาะแอดมิน", "Admin only"));
    if (!(await edgarContact(this.db)).contact) throw new BadRequestException(tr("บันทึกช่องทางติดต่อก่อน", "Save a contact first"));
    return probeScreenerSources(this.db, user.id);
  }

  /** This user's price sheet: saved link, a paste-ready template, and whether it reads. */
  @Get("price-sheet")
  async priceSheet(@Uid() uid: number): Promise<PriceSheetStatus> {
    const url = await getUserSetting(this.db, uid, USER_SETTING.PRICE_SHEET_URL);
    const rows = await this.tickerHoldings(uid);
    const mine = rows.filter((h) => h.priceSource === "sheet");
    const tickers = mine.map((h) => h.ticker);
    const status: PriceSheetStatus = {
      url, holdings: mine.length, found: null, missing: [], error: null,
      template: priceSheetTemplate(tickers, mine.map((h) => h.currency)),
      choices: rows.map((h) => ({ id: h.id, name: h.name, ticker: h.ticker, useSheet: h.priceSource === "sheet" })),
    };
    if (url) {
      try {
        const sheet = await fetchPriceSheet(url);
        status.found = sheet.size;
        status.missing = [...new Set(tickers)].filter((t) => !sheet.has(t.toUpperCase()));
      } catch (e) {
        status.error = (e as Error).message;
      }
    }
    return status;
  }

  /** Body { url }: a Google Sheets link (published as CSV, or shared "anyone with the link"). */
  @Put("price-sheet")
  async savePriceSheet(@Uid() uid: number, @Body() body: { url?: unknown }): Promise<PriceSheetStatus> {
    const url = typeof body?.url === "string" ? body.url.trim() : "";
    if (!sheetCsvUrl(url)) throw new BadRequestException(tr("ใส่ลิงก์ Google Sheets (docs.google.com/spreadsheets/…)", "Enter a Google Sheets link (docs.google.com/spreadsheets/…)"));
    try {
      await fetchPriceSheet(url);
    } catch (e) {
      throw new BadRequestException(tr(`อ่านชีตไม่ได้ · เผยแพร่ชีตเป็น CSV (ไฟล์ → แชร์ → เผยแพร่ไปยังเว็บ) แล้วลองอีกครั้ง (${(e as Error).message})`, `Can't read the sheet · publish it as CSV (File → Share → Publish to web) and try again (${(e as Error).message})`));
    }
    await setUserSetting(this.db, uid, USER_SETTING.PRICE_SHEET_URL, url);
    return this.priceSheet(uid);
  }

  /** Body { ids }: these holdings take prices from the sheet; the other ticker holdings go back to Google Finance. */
  @Put("price-sheet/holdings")
  async priceSheetHoldings(@Uid() uid: number, @Body() body: { ids?: unknown }): Promise<PriceSheetStatus> {
    const ids = new Set(Array.isArray(body?.ids) ? body.ids.map(Number).filter(Number.isInteger) : []);
    const rows = await this.tickerHoldings(uid);
    const toSheet = rows.filter((h) => ids.has(h.id) && h.priceSource !== "sheet").map((h) => h.id);
    const toGoogle = rows.filter((h) => !ids.has(h.id) && h.priceSource === "sheet").map((h) => h.id);
    const mineOnly = orm.eq(holdings.userId, uid);
    if (toSheet.length) await this.db.update(holdings).set({ priceSource: "sheet" }).where(orm.and(mineOnly, orm.inArray(holdings.id, toSheet)));
    if (toGoogle.length) await this.db.update(holdings).set({ priceSource: "google" }).where(orm.and(mineOnly, orm.inArray(holdings.id, toGoogle)));
    return this.priceSheet(uid);
  }

  /** Active holdings priced by Google ticker (Google Finance or the sheet). */
  private async tickerHoldings(uid: number) {
    const rows = await this.db.select({
      id: holdings.id, name: holdings.name, ticker: holdings.googleTicker, currency: holdings.currency, priceSource: holdings.priceSource,
    }).from(holdings).where(orm.and(
      orm.eq(holdings.userId, uid), orm.eq(holdings.archived, false),
      orm.inArray(holdings.priceSource, ["google", "sheet"]), orm.isNotNull(holdings.googleTicker),
    )).orderBy(holdings.name);
    return rows.map((r) => ({ ...r, ticker: r.ticker! }));
  }

  @Delete("price-sheet")
  async removePriceSheet(@Uid() uid: number): Promise<PriceSheetStatus> {
    await setUserSetting(this.db, uid, USER_SETTING.PRICE_SHEET_URL, null);
    return this.priceSheet(uid);
  }

  /** Latest refresh runs: scheduled ones + the ones this user triggered. */
  @Get("job-runs")
  jobRuns(@Uid() uid: number, @Query("limit", new DefaultValuePipe(15), ParseIntPipe) limit: number) {
    return this.db.select().from(jobRuns)
      .where(orm.or(orm.isNull(jobRuns.userId), orm.eq(jobRuns.userId, uid)))
      .orderBy(orm.desc(jobRuns.ranAt)).limit(Math.min(Math.max(limit, 1), 200));
  }
}
