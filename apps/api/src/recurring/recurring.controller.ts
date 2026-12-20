import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { Uid } from "@/common/decorators/user.decorator";
import type { Body as B } from "@/common/utils/body";
import { RecurringService } from "./recurring.service";

@ApiTags("recurring-transfers")
@Controller("recurring-transfers")
export class RecurringController {
  constructor(private readonly service: RecurringService) {}

  @Get()
  list(@Uid() uid: number) {
    return this.service.list(uid);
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
