import { Body, Controller, Delete, Get, Param, ParseBoolPipe, ParseIntPipe, Patch, Post, Put, Query } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { Uid } from "@/common/decorators/user.decorator";
import type { Body as B } from "@/common/utils/body";
import { AccountsService } from "./accounts.service";

@ApiTags("accounts")
@Controller("accounts")
export class AccountsController {
  constructor(private readonly service: AccountsService) {}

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

  @Patch(":id/toggle-archive")
  toggleArchive(@Uid() uid: number, @Param("id", ParseIntPipe) id: number) {
    return this.service.toggleArchive(uid, id);
  }

  @Delete(":id")
  remove(@Uid() uid: number, @Param("id", ParseIntPipe) id: number) {
    return this.service.remove(uid, id);
  }
}
