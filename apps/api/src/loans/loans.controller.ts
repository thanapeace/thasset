import { Body, Controller, Delete, Get, Param, ParseBoolPipe, ParseIntPipe, Post, Put, Query } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { Uid } from "@/common/decorators/user.decorator";
import type { Body as B } from "@/common/utils/body";
import { LoansService } from "./loans.service";

@ApiTags("loans")
@Controller("loans")
export class LoansController {
  constructor(private readonly service: LoansService) {}

  @Get()
  list(@Uid() uid: number, @Query("includeArchived", new ParseBoolPipe({ optional: true })) includeArchived?: boolean) {
    return this.service.list(uid, includeArchived);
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
