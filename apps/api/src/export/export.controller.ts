import { Controller, Get, Inject } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import {
  accounts, categories, creditCards, holdings, institutions, insurancePolicies, interestRates, loans, orm, prices, retirementPlan, transactions, type DB,
} from "@thasset/db";
import { DATABASE } from "@/common/database/database.module";
import { Uid } from "@/common/decorators/user.decorator";

const { eq, inArray } = orm;

@ApiTags("export")
@Controller("export")
export class ExportController {
  constructor(@Inject(DATABASE) private readonly db: DB) {}

  /** JSON backup of the signed-in user's data (plus the banks/rates they added). */
  @Get()
  async dump(@Uid() uid: number) {
    const d = this.db;
    const hs = await d.select().from(holdings).where(eq(holdings.userId, uid));
    const holdingIds = hs.map((h) => h.id);
    return {
      exportedAt: new Date().toISOString(),
      app: "thasset",
      version: 2,
      institutions: await d.select().from(institutions).where(eq(institutions.userId, uid)),
      accounts: await d.select().from(accounts).where(eq(accounts.userId, uid)),
      creditCards: await d.select().from(creditCards).where(eq(creditCards.userId, uid)),
      categories: await d.select().from(categories).where(eq(categories.userId, uid)),
      transactions: await d.select().from(transactions).where(eq(transactions.userId, uid)),
      loans: await d.select().from(loans).where(eq(loans.userId, uid)),
      insurance: await d.select().from(insurancePolicies).where(eq(insurancePolicies.userId, uid)),
      interestRates: await d.select().from(interestRates).where(eq(interestRates.userId, uid)),
      holdings: hs,
      prices: holdingIds.length ? await d.select().from(prices).where(inArray(prices.holdingId, holdingIds)) : [],
      retirementPlan: await d.select().from(retirementPlan).where(eq(retirementPlan.userId, uid)),
    };
  }
}
