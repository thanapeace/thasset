import { Controller, Headers, HttpCode, NotFoundException, Param, Post, UnauthorizedException } from "@nestjs/common";
import { ApiExcludeController } from "@nestjs/swagger";
import { SkipThrottle } from "@nestjs/throttler";
import { env } from "@/common/configs/configuration";
import { Public } from "@/common/decorators/public.decorator";
import { sameSecret } from "@/common/utils/secret";
import { CRON_JOBS, type CronJob, CronService } from "./cron.service";

/**
 * Scheduled jobs on demand, for hosts without a long-lived process (Vercel Cron → web client → here).
 * Needs X-Cron-Secret = CRON_SECRET; with no CRON_SECRET set the endpoint doesn't exist.
 */
@ApiExcludeController()
@Controller("cron")
export class CronController {
  constructor(private readonly cron: CronService) {}

  @Public()
  @SkipThrottle()
  @Post(":job")
  @HttpCode(200)
  async run(@Param("job") job: string, @Headers("x-cron-secret") secret?: string) {
    if (!env.cronSecret) throw new NotFoundException();
    if (!sameSecret(secret, env.cronSecret)) throw new UnauthorizedException();
    if (!(CRON_JOBS as readonly string[]).includes(job)) throw new NotFoundException(`unknown job: ${job}`);
    return { job, message: await this.cron.runJob(job as CronJob) };
  }
}
