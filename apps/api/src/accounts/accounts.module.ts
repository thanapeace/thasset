import { Module } from "@nestjs/common";
import { InstitutionsModule } from "@/institutions/institutions.module";
import { AccountsController } from "./accounts.controller";
import { AccountsService } from "./accounts.service";

@Module({ imports: [InstitutionsModule], controllers: [AccountsController], providers: [AccountsService], exports: [AccountsService] })
export class AccountsModule {}
