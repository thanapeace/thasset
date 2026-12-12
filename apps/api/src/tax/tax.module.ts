import { Module } from "@nestjs/common";
import { InsuranceModule } from "@/insurance/insurance.module";
import { TransactionsModule } from "@/transactions/transactions.module";
import { TaxController } from "./tax.controller";
import { TaxService } from "./tax.service";

@Module({
  imports: [TransactionsModule, InsuranceModule],
  controllers: [TaxController],
  providers: [TaxService],
  exports: [TaxService],
})
export class TaxModule {}
