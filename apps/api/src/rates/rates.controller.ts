import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Post, Put, Query } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import type { RateImportResult } from "@thasset/shared";
import { ApiTags } from "@nestjs/swagger";
import type { SessionUser } from "@/common/auth/session-user";
import { CurrentUser, Uid } from "@/common/decorators/user.decorator";
import type { Body as B } from "@/common/utils/body";
import { RatesService } from "./rates.service";

const optInt = (v?: string) => (v && /^\d+$/.test(v) ? Number(v) : undefined);

@ApiTags("rates")
@Controller("rates")
export class RatesController {
  constructor(private readonly service: RatesService) {}

  /** Optional filters: ?type=fixed&term=12&bank=3 */
  @Get()
  list(@Uid() uid: number, @Query("type") type?: string, @Query("term") term?: string, @Query("bank") bank?: string) {
    return this.service.list(uid, { type, term: optInt(term), bank: optInt(bank) });
  }

  /** Bank of Thailand daily average exchange rates, latest business day. */
  @Get("fx")
  fx() {
    return this.service.exchangeRates();
  }

  @Post("fx/refresh")
  @Throttle({ default: { limit: 6, ttl: 60_000 } })
  refreshFx(@Uid() uid: number) {
    return this.service.refreshExchangeRates(uid);
  }

  @Get(":id/details")
  details(@Uid() uid: number, @Param("id", ParseIntPipe) id: number) {
    return this.service.details(uid, id);
  }


  /** Admin: body { csv | xlsx (base64), replace } — a comparison table, or the BOT product comparison export. */
  @Post("import")
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  importTable(@CurrentUser() user: SessionUser, @Body() body: { csv?: unknown; xlsx?: unknown; replace?: unknown }): Promise<RateImportResult> {
    const text = (v: unknown) => (typeof v === "string" ? v : undefined);
    return this.service.importTable(user, { csv: text(body?.csv), xlsx: text(body?.xlsx) }, body?.replace === true || body?.replace === "true");
  }

  @Post()
  create(@CurrentUser() user: SessionUser, @Body() body: B) {
    return this.service.create(user, body);
  }

  @Put(":id")
  update(@CurrentUser() user: SessionUser, @Param("id", ParseIntPipe) id: number, @Body() body: B) {
    return this.service.update(user, id, body);
  }

  @Delete(":id")
  remove(@CurrentUser() user: SessionUser, @Param("id", ParseIntPipe) id: number) {
    return this.service.remove(user, id);
  }
}
