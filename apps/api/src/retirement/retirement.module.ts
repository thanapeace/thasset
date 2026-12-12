import { Module } from "@nestjs/common";
import { AccountsModule } from "@/accounts/accounts.module";
import { HoldingsModule } from "@/holdings/holdings.module";
import { LoansModule } from "@/loans/loans.module";
import { TaxModule } from "@/tax/tax.module";
import { TransactionsModule } from "@/transactions/transactions.module";
import { RetirementController } from "./retirement.controller";
import { RetirementService } from "./retirement.service";

@Module({
  imports: [AccountsModule, HoldingsModule, LoansModule, TransactionsModule, TaxModule],
  controllers: [RetirementController],
  providers: [RetirementService],
})
export class RetirementModule {}
