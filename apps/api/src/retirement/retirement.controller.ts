import { Body, Controller, Get, Put } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { Uid } from "@/common/decorators/user.decorator";
import type { Body as B } from "@/common/utils/body";
import { RetirementService } from "./retirement.service";

@ApiTags("retirement")
@Controller("retirement")
export class RetirementController {
  constructor(private readonly service: RetirementService) {}

  @Get("plan")
  getPlan(@Uid() uid: number) {
    return this.service.getPlan(uid);
  }

  /** Percent fields (inflation) are in percent. */
  @Put("plan")
  updatePlan(@Uid() uid: number, @Body() body: B) {
    return this.service.updatePlan(uid, body);
  }

  @Get("projection")
  projection(@Uid() uid: number) {
    return this.service.projection(uid);
  }
}
