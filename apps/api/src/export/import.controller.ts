import { Body, Controller, HttpCode, Post } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { Uid } from "@/common/decorators/user.decorator";
import type { Body as B } from "@/common/utils/body";
import { ImportService } from "./import.service";

@ApiTags("export")
@Controller("import")
export class ImportController {
  constructor(private readonly service: ImportService) {}

  /** Body: a backup from GET /v1/export. Replaces the signed-in user's data. */
  @Post()
  @HttpCode(200)
  restore(@Uid() uid: number, @Body() body: B) {
    return this.service.restore(uid, body);
  }
}
