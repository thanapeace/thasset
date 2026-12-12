import { Body, Controller, Delete, Get, Put, Query } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import type { TaxSummary } from "@thasset/shared";
import { Uid } from "@/common/decorators/user.decorator";
import type { Body as JsonBody } from "@/common/utils/body";
import { TaxService, taxYear } from "./tax.service";

@ApiTags("tax")
@Controller("tax")
export class TaxController {
  constructor(private readonly tax: TaxService) {}

  /** A tax year's personal income tax (saved profile, or one built from recorded income); default this year. */
  @Get()
  summary(@Uid() uid: number, @Query("year") year?: string): Promise<TaxSummary> {
    return this.tax.summary(uid, taxYear(year));
  }

  @Put()
  save(@Uid() uid: number, @Body() body: JsonBody): Promise<TaxSummary> {
    return this.tax.save(uid, body);
  }

  /** Forget a year's saved profile (back to the estimate from data). */
  @Delete()
  reset(@Uid() uid: number, @Query("year") year?: string): Promise<TaxSummary> {
    return this.tax.reset(uid, taxYear(year));
  }
}
