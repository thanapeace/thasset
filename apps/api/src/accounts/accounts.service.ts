import { Inject, Injectable } from "@nestjs/common";
import { num as toNum, parseRateTiers, rateAt } from "@thasset/core";
import { tierText } from "@/rates/tier-text";
import { accounts, holdings, interestRates, orm, transactions, type DB } from "@thasset/db";
import { DATABASE } from "@/common/database/database.module";
import { type Body, fail, num, optInt, optPct, optStr, str } from "@/common/utils/body";
import { assertInstitution, found } from "@/common/utils/owner";
import { InstitutionsService } from "@/institutions/institutions.service";
import { currentLocale, tr } from "@/common/i18n/locale";

const { and, asc, eq, inArray, isNotNull, isNull, or, sql, sum } = orm;
const TYPES = ["savings", "fixed", "tax_free", "current", "ewallet", "cash", "brokerage", "other"] as const;
const TYPE_NAME: Record<(typeof TYPES)[number], () => string> = {
  savings: () => tr("ออมทรัพย์", "Savings"), fixed: () => tr("ฝากประจำ", "Fixed deposit"), tax_free: () => tr("ฝากประจำปลอดภาษี", "Tax-free deposit"),
  current: () => tr("กระแสรายวัน", "Current"), ewallet: () => tr("e-Wallet", "e-Wallet"), cash: () => tr("เงินสด", "Cash"),
  brokerage: () => tr("บัญชีหลักทรัพย์", "Brokerage cash"), other: () => tr("บัญชีอื่น", "Other account"),
};

@Injectable()
export class AccountsService {
  constructor(@Inject(DATABASE) private readonly db: DB, private readonly institutions: InstitutionsService) {}

  /** Balance = opening + income − expense − transfers out − card payments + transfers in. */
  async list(uid: number, includeArchived = false) {
    const d = this.db;
    const mine = eq(transactions.userId, uid);
    const [accs, inst, byKind, transfersIn, dcaRows] = await Promise.all([
      d.select().from(accounts).where(eq(accounts.userId, uid)).orderBy(asc(accounts.archived), asc(accounts.id)),
      this.institutions.list(uid),
      d.select({ id: transactions.accountId, kind: transactions.kind, total: sum(transactions.amount) })
        .from(transactions).where(and(mine, isNotNull(transactions.accountId))).groupBy(transactions.accountId, transactions.kind),
      d.select({ id: transactions.toAccountId, total: sum(transactions.amount) })
        .from(transactions).where(and(mine, eq(transactions.kind, "transfer"), isNotNull(transactions.toAccountId))).groupBy(transactions.toAccountId),
      // DCA debited from each account per month (active holdings)
      d.select({ id: holdings.dcaAccountId, total: sum(holdings.monthlyDca) }).from(holdings)
        .where(and(
          eq(holdings.userId, uid), eq(holdings.archived, false), isNotNull(holdings.dcaAccountId),
          sql`(${holdings.dcaEndDate} is null or ${holdings.dcaEndDate} >= current_date)`,
        )).groupBy(holdings.dcaAccountId),
    ]);
    const dcaBy = new Map(dcaRows.filter((r) => r.id !== null).map((r) => [r.id!, toNum(r.total)]));
    const instById = new Map(inst.map((i) => [i.id, i]));
    // accounts linked to a deposit product take its current rate
    const rateIds = [...new Set(accs.map((a) => a.rateId).filter((x): x is number => x !== null))];
    const linked = new Map((rateIds.length ? await this.visibleRates(uid, rateIds) : []).map((r) => [r.id, r]));
    const delta = new Map<number, number>();
    for (const r of byKind) {
      if (r.id === null) continue;
      const sign = r.kind === "income" ? 1 : -1;
      delta.set(r.id, (delta.get(r.id) ?? 0) + sign * toNum(r.total));
    }
    for (const r of transfersIn) if (r.id !== null) delta.set(r.id, (delta.get(r.id) ?? 0) + toNum(r.total));
    return accs
      .filter((a) => includeArchived || !a.archived)
      .map((a) => {
        const balance = toNum(a.openingBalance) + (delta.get(a.id) ?? 0);
        const link = a.rateId !== null ? linked.get(a.rateId) : undefined;
        // a tiered product pays the rate for this balance ("ขึ้นกับยอดเงินฝาก")
        const rate = link ? rateAt(toNum(link.rate), parseRateTiers(link.tierText ?? link.conditions), balance) : toNum(a.interestRate);
        const yearlyInterest = balance > 0 ? balance * rate * (a.taxFree ? 1 : 0.85) : 0;
        return {
          ...a, institution: a.institutionId ? instById.get(a.institutionId) ?? null : null, balance, rate, yearlyInterest,
          rateProduct: link?.product ?? null,
          dcaMonthly: dcaBy.get(a.id) ?? 0,
        };
      });
  }

  /** Rates this user can see: shared ones and their own. */
  private visibleRates(uid: number, ids: number[]) {
    return this.db.select({ id: interestRates.id, rate: interestRates.rate, product: interestRates.product, conditions: interestRates.conditions, tierText }).from(interestRates)
      .where(and(inArray(interestRates.id, ids), or(isNull(interestRates.userId), eq(interestRates.userId, uid))));
  }

  private async defaultName(uid: number, institutionId: number | null, type: (typeof TYPES)[number]): Promise<string> {
    if (institutionId !== null) {
      const inst = (await this.institutions.list(uid)).find((i) => i.id === institutionId);
      if (inst) return currentLocale() === "en" ? inst.nameEn : inst.nameTh;
    }
    return TYPE_NAME[type]();
  }

  private async read(uid: number, b: Body) {
    const type = str(b, "type") as (typeof TYPES)[number];
    if (!TYPES.includes(type)) fail(tr("ประเภทบัญชีไม่ถูกต้อง", "Invalid account type"));
    const institutionId = optInt(b, "institutionId");
    await assertInstitution(this.db, institutionId, uid);
    // no name: the bank's name, or the account type when there's no bank
    const name = str(b, "name") || (await this.defaultName(uid, institutionId, type));
    // a linked product sets the rate (kept as a copy in case the product is removed later)
    const rateId = optInt(b, "rateId");
    let interestRate = optPct(b, "interestRate");
    if (rateId !== null) {
      const [r] = await this.visibleRates(uid, [rateId]);
      if (!r) fail(tr("ไม่พบอัตราดอกเบี้ยที่เลือก", "The selected rate wasn't found"));
      interestRate = r.rate;
    }
    return {
      rateId,
      name,
      type,
      institutionId,
      openingBalance: String(num(b, "openingBalance", tr("ยอดยกมา", "opening balance"))),
      openingDate: str(b, "openingDate") || new Date().toLocaleDateString("sv-SE"),
      interestRate,
      taxFree: type === "tax_free", // follows the account type
      note: optStr(b, "note"),
    };
  }

  private own(uid: number, id: number) {
    return and(eq(accounts.id, id), eq(accounts.userId, uid));
  }

  async create(uid: number, b: Body) {
    const [row] = await this.db.insert(accounts).values({ ...(await this.read(uid, b)), userId: uid }).returning({ id: accounts.id });
    return row!;
  }

  async update(uid: number, id: number, b: Body) {
    const data = await this.read(uid, b);
    return found(await this.db.update(accounts).set({ ...data, updatedAt: new Date() }).where(this.own(uid, id)).returning({ id: accounts.id }), tr("บัญชี", "Account"));
  }

  async toggleArchive(uid: number, id: number) {
    found(await this.db.update(accounts).set({ archived: sql`not ${accounts.archived}` }).where(this.own(uid, id)).returning({ id: accounts.id }), tr("บัญชี", "Account"));
  }

  async remove(uid: number, id: number) {
    found(await this.db.delete(accounts).where(this.own(uid, id)).returning({ id: accounts.id }), tr("บัญชี", "Account"));
  }
}
