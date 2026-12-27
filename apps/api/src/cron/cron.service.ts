import { Inject, Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from "@nestjs/common";
import { Cron } from "croner";
import type { DB } from "@thasset/db";
import { postDca, postRecurringTransfers, refreshAllPrices, refreshBotFx, refreshSecFunds, refreshUsSymbols } from "@thasset/jobs";
import { exchangeRates, orm, secFunds, symbols } from "@thasset/db";
import { env } from "@/common/configs/configuration";
import { AuthService } from "@/auth/auth.service";
import { DATABASE } from "@/common/database/database.module";

export const CRON_JOBS = ["prices", "fx", "funds", "symbols", "cleanup", "recurring"] as const;
export type CronJob = (typeof CRON_JOBS)[number];

/** Scheduled refresh of prices, FX and BOT deposit rates (REFRESH_CRON, "off" disables). */
@Injectable()
export class CronService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger("Cron");
  private job: Cron | null = null;
  private cleanup: Cron | null = null;
  private symbolsJob: Cron | null = null;
  private fxJob: Cron | null = null;
  private fundsJob: Cron | null = null;
  private recurringJob: Cron | null = null;

  constructor(@Inject(DATABASE) private readonly db: DB, private readonly auth: AuthService) {}

  onApplicationBootstrap() {
    if (env.serverless) {
      this.logger.log("serverless: no in-process timers (Vercel Cron calls POST /v1/cron/:job)");
      return;
    }
    // daily: US stock / ETF list for ticker search (Nasdaq publishes it each night US time)
    this.symbolsJob = new Cron("15 4 * * *", { timezone: env.timezone, protect: true }, () => this.refreshSymbols());
    void this.refreshSymbolsIfStale();
    // business days: BOT publishes the day's average exchange rates around 18:00 Bangkok time
    this.fxJob = new Cron("45 18 * * 1-5", { timezone: "Asia/Bangkok", protect: true }, () => this.refreshFx());
    void this.refreshFxIfStale();
    // daily: SEC Thailand fund list for fund search
    this.fundsJob = new Cron("45 4 * * *", { timezone: env.timezone, protect: true }, () => this.refreshFunds());
    void this.refreshFundsIfStale();
    // daily, just after midnight: post standing monthly transfers and DCA rounds that are due (and catch up on start)
    this.recurringJob = new Cron("5 0 * * *", { timezone: env.timezone, protect: true }, () => this.postRecurring());
    void this.postRecurring();
    // daily: drop guest accounts nobody has opened for GUEST_TTL_DAYS
    this.cleanup = new Cron("30 3 * * *", { timezone: env.timezone, protect: true }, async () => {
      const n = await this.auth.deleteStaleGuests().catch((e) => (this.logger.error(e), 0));
      if (n) this.logger.log(`removed ${n} inactive guest account(s)`);
    });
    const pattern = env.refreshCron;
    if (pattern === "off") {
      this.logger.log("refresh cron disabled (REFRESH_CRON=off)");
      return;
    }
    this.job = new Cron(pattern, { timezone: env.timezone, protect: true }, () => this.run());
    this.logger.log(`refresh on "${pattern}" (next: ${this.job.nextRun()?.toISOString()})`);
  }

  onApplicationShutdown() {
    this.job?.stop();
    this.cleanup?.stop();
    this.symbolsJob?.stop();
    this.fxJob?.stop();
    this.fundsJob?.stop();
    this.recurringJob?.stop();
  }

  private async refreshSymbols() {
    const r = await refreshUsSymbols(this.db).catch((e) => ({ message: `symbols crashed: ${(e as Error).message}` }));
    this.logger.log(r.message);
  }

  /** On start: fill the ticker list when it's empty or more than 2 days old. */
  private async refreshSymbolsIfStale() {
    const [row] = await this.db.select({ latest: orm.max(symbols.updatedAt) }).from(symbols).catch(() => [{ latest: null }]);
    const latest = row?.latest ? new Date(row.latest) : null;
    if (!latest || Date.now() - latest.getTime() > 2 * 86_400_000) await this.refreshSymbols();
  }

  private async refreshFx() {
    const r = await refreshBotFx(this.db).catch((e) => ({ message: `bot fx crashed: ${(e as Error).message}` }));
    this.logger.log(r.message);
  }

  /** On start: fetch BOT exchange rates when none are from the last 3 days. */
  private async refreshFxIfStale() {
    const [row] = await this.db.select({ latest: orm.max(exchangeRates.date) }).from(exchangeRates).catch(() => [{ latest: null }]);
    if (!row?.latest || Date.now() - new Date(`${row.latest}T00:00:00Z`).getTime() > 3 * 86_400_000) await this.refreshFx();
  }

  private async postRecurring() {
    const r = await postRecurringTransfers(this.db).catch((e) => ({ message: `recurring transfers crashed: ${(e as Error).message}` }));
    this.logger.log(r.message);
    const dca = await postDca(this.db).catch((e) => ({ message: `dca crashed: ${(e as Error).message}` }));
    this.logger.log(dca.message);
  }

  private async refreshFunds() {
    const r = await refreshSecFunds(this.db).catch((e) => ({ message: `sec funds crashed: ${(e as Error).message}` }));
    this.logger.log(r.message);
  }

  /** On start: fill the fund list when it's empty, more than 3 days old, or saved before profiles were kept. */
  private async refreshFundsIfStale() {
    const [row] = await this.db.select({ latest: orm.max(secFunds.updatedAt), noProfile: orm.count(orm.sql`case when ${secFunds.profile} is null then 1 end`) })
      .from(secFunds).catch(() => [{ latest: null, noProfile: 0 }]);
    const latest = row?.latest ? new Date(row.latest) : null;
    if (!latest || Date.now() - latest.getTime() > 3 * 86_400_000 || Number(row?.noProfile) > 0) await this.refreshFunds();
  }

  /** One scheduled job by name, for Vercel Cron (each runs in its own request, within the function time limit). */
  async runJob(job: CronJob): Promise<string> {
    switch (job) {
      case "prices": {
        const r = await refreshAllPrices(this.db);
        return r.message;
      }
      case "fx":
        return (await refreshBotFx(this.db)).message;
      case "funds":
        return (await refreshSecFunds(this.db)).message;
      case "symbols":
        return (await refreshUsSymbols(this.db)).message;
      case "cleanup":
        return `removed ${await this.auth.deleteStaleGuests()} inactive guest account(s)`;
      case "recurring":
        return `${(await postRecurringTransfers(this.db)).message} · ${(await postDca(this.db)).message}`;
    }
  }

  async run() {
    const prices = await refreshAllPrices(this.db).catch((e) => ({ message: `prices crashed: ${(e as Error).message}` }));
    this.logger.log(prices.message);
  }
}
