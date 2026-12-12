import { Controller, Get, Inject, ServiceUnavailableException } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { orm, type DB } from "@thasset/db";
import { DATABASE } from "@/common/database/database.module";
import { Public } from "@/common/decorators/public.decorator";

@ApiTags("health")
@Public()
@Controller("health")
export class HealthController {
  constructor(@Inject(DATABASE) private readonly db: DB) {}

  /** Liveness + DB reachability (used by the Docker healthcheck). */
  @Get()
  async check() {
    try {
      await this.db.execute(orm.sql`select 1`);
      return { status: "ok" };
    } catch (e) {
      throw new ServiceUnavailableException((e as Error).message);
    }
  }
}
