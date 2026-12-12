import { Module } from "@nestjs/common";
import { InstitutionsModule } from "@/institutions/institutions.module";
import { LoansModule } from "@/loans/loans.module";
import { CardsController } from "./cards.controller";
import { CardsService } from "./cards.service";

@Module({ imports: [InstitutionsModule, LoansModule], controllers: [CardsController], providers: [CardsService], exports: [CardsService] })
export class CardsModule {}
