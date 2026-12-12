import { Body, Controller, Get, Param, ParseBoolPipe, ParseIntPipe, Patch, Post, Query } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { Uid } from "@/common/decorators/user.decorator";
import type { Body as B } from "@/common/utils/body";
import { CategoriesService } from "./categories.service";

@ApiTags("categories")
@Controller("categories")
export class CategoriesController {
  constructor(private readonly service: CategoriesService) {}

  @Get()
  list(@Uid() uid: number, @Query("includeArchived", new ParseBoolPipe({ optional: true })) includeArchived?: boolean) {
    return this.service.list(uid, includeArchived);
  }

  @Post()
  create(@Uid() uid: number, @Body() body: B) {
    return this.service.create(uid, body);
  }

  @Patch(":id/toggle-archive")
  toggleArchive(@Uid() uid: number, @Param("id", ParseIntPipe) id: number) {
    return this.service.toggleArchive(uid, id);
  }
}
