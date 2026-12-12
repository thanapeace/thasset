import { Controller, Delete, Get, Param, ParseIntPipe } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import type { SessionUser } from "@/common/auth/session-user";
import { CurrentUser, Uid } from "@/common/decorators/user.decorator";
import { InstitutionsService } from "./institutions.service";

@ApiTags("institutions")
@Controller("institutions")
export class InstitutionsController {
  constructor(private readonly service: InstitutionsService) {}

  @Get()
  list(@Uid() uid: number) {
    return this.service.list(uid);
  }

  @Delete(":id")
  remove(@CurrentUser() user: SessionUser, @Param("id", ParseIntPipe) id: number) {
    return this.service.remove(user, id);
  }
}
