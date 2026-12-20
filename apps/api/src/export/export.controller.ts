import { Controller, Get, Inject } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import {
  accounts, categories, creditCards, holdings, institutions, insurancePolicies, interestRates, loans, orm, prices, recurringTransfers, retirementPlan, transactions,
  userSettings, type DB,
} from "@thasset/db";
import { DATABASE } from "@/common/database/database.module";
import { Uid } from "@/common/decorators/user.decorator";
import { BACKUP_VERSION } from "./import.service";

const { and, eq, inArray, isNull } = orm;

@ApiTags("export")
@Controller("export")
export class ExportController {
  constructor(@Inject(DATABASE) private readonly db: DB) {}

  /** JSON backup of the signed-in user's data (plus the banks/rates they added). POST /v1/import restores it. */
  @Get()
  async dump(@Uid() uid: number) {
    const d = this.db;
    const hs = await d.select().from(holdings).where(eq(holdings.userId, uid));
    const holdingIds = hs.map((h) => h.id);
    const [accs, cards, rates] = await Promise.all([
      d.select().from(accounts).where(eq(accounts.userId, uid)),
      d.select().from(creditCards).where(eq(creditCards.userId, uid)),
      d.select().from(interestRates).where(eq(interestRates.userId, uid)),
    ]);
    // the built-in banks this data points at, by code, so an import on another server can find its own copies
    const sharedIds = [...new Set([...accs, ...cards, ...rates].map((x) => x.institutionId).filter((x): x is number => x !== null))];
    return {
      exportedAt: new Date().toISOString(),
      app: "thasset",
      version: BACKUP_VERSION,
      sharedInstitutions: sharedIds.length
        ? await d.select({ id: institutions.id, code: institutions.code }).from(institutions).where(and(isNull(institutions.userId), inArray(institutions.id, sharedIds)))
        : [],
      institutions: await d.select().from(institutions).where(eq(institutions.userId, uid)),
      accounts: accs,
      creditCards: cards,
      categories: await d.select().from(categories).where(eq(categories.userId, uid)),
      transactions: await d.select().from(transactions).where(eq(transactions.userId, uid)),
      recurringTransfers: await d.select().from(recurringTransfers).where(eq(recurringTransfers.userId, uid)),
      loans: await d.select().from(loans).where(eq(loans.userId, uid)),
      insurance: await d.select().from(insurancePolicies).where(eq(insurancePolicies.userId, uid)),
      interestRates: rates,
      holdings: hs,
      prices: holdingIds.length ? await d.select().from(prices).where(inArray(prices.holdingId, holdingIds)) : [],
      retirementPlan: await d.select().from(retirementPlan).where(eq(retirementPlan.userId, uid)),
      userSettings: await d.select({ key: userSettings.key, value: userSettings.value }).from(userSettings).where(eq(userSettings.userId, uid)),
    };
  }
}
