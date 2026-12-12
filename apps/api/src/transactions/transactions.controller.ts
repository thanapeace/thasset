import { Body, Controller, DefaultValuePipe, Delete, Get, Param, ParseIntPipe, Post, Put, Query } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { Uid } from "@/common/decorators/user.decorator";
import type { Body as B } from "@/common/utils/body";
import { assertMonth, TransactionsService } from "./transactions.service";

@ApiTags("transactions")
@Controller("transactions")
export class TransactionsController {
  constructor(private readonly service: TransactionsService) {}

  /** ?month=YYYY-MM · &account=ID: only that account's money in and out */
  @Get()
  list(@Uid() uid: number, @Query("month") month?: string, @Query("account", new ParseIntPipe({ optional: true })) account?: number) {
    return this.service.list(uid, assertMonth(month), account);
  }

  /** Income vs expense for the last `months` months, oldest first. */
  @Get("cashflow")
  cashflow(@Uid() uid: number, @Query("months", new DefaultValuePipe(6), ParseIntPipe) months: number) {
    return this.service.cashflow(uid, Math.min(Math.max(months, 1), 60));
  }

  @Get("expense-by-category")
  expenseByCategory(@Uid() uid: number, @Query("month") month?: string) {
    return this.service.expenseByCategory(uid, assertMonth(month));
  }

  @Post()
  create(@Uid() uid: number, @Body() body: B) {
    return this.service.create(uid, body);
  }

  @Put(":id")
  update(@Uid() uid: number, @Param("id", ParseIntPipe) id: number, @Body() body: B) {
    return this.service.update(uid, id, body);
  }

  @Delete(":id")
  remove(@Uid() uid: number, @Param("id", ParseIntPipe) id: number) {
    return this.service.remove(uid, id);
  }
}
