import { Throttle } from "@nestjs/throttler";
import { Body, Controller, Delete, Get, Param, ParseBoolPipe, ParseIntPipe, Post, Put, Query } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { Uid } from "@/common/decorators/user.decorator";
import type { Body as B } from "@/common/utils/body";
import { HoldingsService } from "./holdings.service";

@ApiTags("holdings")
@Controller("holdings")
export class HoldingsController {
  constructor(private readonly service: HoldingsService) {}

  @Get()
  list(@Uid() uid: number, @Query("includeArchived", new ParseBoolPipe({ optional: true })) includeArchived?: boolean) {
    return this.service.list(uid, includeArchived);
  }

  /** Search Thai mutual funds on SEC Open API (?q=K-USA). */
  @Get("symbol-search")
  @Throttle({ default: { limit: 240, ttl: 60_000 } })
  symbolSearch(@Query("q") q = "") {
    return this.service.symbolSearch(q);
  }

  @Get("sec-search")
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  secSearch(@Uid() uid: number, @Query("q") q = "") {
    return this.service.secSearch(uid, q);
  }

  /** One Thai fund's profile, latest factsheet and dividends (?cls=share class). */
  @Get("sec-fund/:projId")
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  secFund(@Param("projId") projId: string, @Query("cls") cls?: string) {
    return this.service.secFund(projId, cls?.trim() || null);
  }

  /** Refresh every non-manual holding + FX rates. */
  @Post("refresh")
  refreshAll(@Uid() uid: number) {
    return this.service.refreshAll(uid);
  }

  @Post()
  create(@Uid() uid: number, @Body() body: B) {
    return this.service.save(uid, null, body);
  }

  @Put(":id")
  update(@Uid() uid: number, @Param("id", ParseIntPipe) id: number, @Body() body: B) {
    return this.service.save(uid, id, body);
  }

  @Post(":id/refresh")
  refreshOne(@Uid() uid: number, @Param("id", ParseIntPipe) id: number) {
    return this.service.refreshOne(uid, id);
  }

  /** Body: { price } */
  @Put(":id/manual-price")
  setManualPrice(@Uid() uid: number, @Param("id", ParseIntPipe) id: number, @Body() body: B) {
    return this.service.setManualPrice(uid, id, body);
  }

  @Delete(":id")
  remove(@Uid() uid: number, @Param("id", ParseIntPipe) id: number) {
    return this.service.remove(uid, id);
  }
}
