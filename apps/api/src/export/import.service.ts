import { ForbiddenException, Inject, Injectable } from "@nestjs/common";
import {
  accounts, categories, creditCards, holdings, institutions, insurancePolicies, interestRates, loans, orm, prices, recurringTransfers, retirementPlan, transactions,
  users, userSettings, type DB,
} from "@thasset/db";
import type { PgTable } from "drizzle-orm/pg-core";
import { env } from "@/common/configs/configuration";
import { DATABASE } from "@/common/database/database.module";
import { fail } from "@/common/utils/body";
import { tr } from "@/common/i18n/locale";

const { and, eq, getTableColumns, inArray, isNull } = orm;

/** Written by GET /v1/export; POST /v1/import reads this version and every earlier one. */
export const BACKUP_VERSION = 3;

type Row = Record<string, unknown>;
type Id = number | null | undefined;
type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];

/**
 * A backup row -> values for `table`: only the table's own columns, without `drop` (ids, owner),
 * timestamps turned back into Dates. Unknown keys from other versions are ignored.
 */
function values(table: PgTable, row: Row, drop: string[] = ["id", "userId"]): Row {
  const out: Row = {};
  for (const [key, col] of Object.entries(getTableColumns(table))) {
    if (drop.includes(key) || !(key in row)) continue;
    const v = row[key];
    out[key] = col.columnType === "PgTimestamp" && typeof v === "string" ? new Date(v) : v;
  }
  return out;
}

const list = (b: Row, key: string): Row[] => {
  const v = b[key];
  if (v === undefined) return [];
  if (!Array.isArray(v) || v.some((x) => !x || typeof x !== "object")) fail(tr(`ไฟล์สำรองไม่ถูกต้อง: ${key}`, `Invalid backup file: ${key}`));
  return v as Row[];
};

/** INSERT in chunks (keeps each statement under Postgres' parameter limit). */
async function insertMany(tx: Tx, table: PgTable, rows: Row[]) {
  for (let i = 0; i < rows.length; i += 500) await tx.insert(table).values(rows.slice(i, i + 500) as never);
}

export interface ImportResult {
  counts: Record<string, number>;
  /** rows left out because something they point at is missing from the backup */
  skipped: number;
}

/**
 * Restore a backup from GET /v1/export into the signed-in user's account, replacing what is there.
 * Everything runs in one DB transaction: a bad file changes nothing. Ids are new; links between rows
 * (account → bank, transaction → account, …) are remapped. Built-in banks are matched by code, so a
 * backup also restores on another server.
 */
@Injectable()
export class ImportService {
  constructor(@Inject(DATABASE) private readonly db: DB) {}

  async restore(uid: number, b: Row): Promise<ImportResult> {
    if (!b || typeof b !== "object" || b.app !== "thasset") fail(tr("ไม่ใช่ไฟล์สำรองของ thasset", "This isn't a thasset backup file"));
    const version = Number(b.version);
    if (!Number.isInteger(version) || version < 1 || version > BACKUP_VERSION) {
      fail(tr("ไฟล์สำรองนี้มาจากเวอร์ชันที่ใหม่กว่า · อัปเดตแอปก่อน", "This backup is from a newer version · update the app first"));
    }
    if (env.demoUsername) {
      const [me] = await this.db.select({ username: users.username }).from(users).where(eq(users.id, uid));
      if (me?.username?.toLowerCase() === env.demoUsername) throw new ForbiddenException(tr("บัญชีทดลองนำเข้าข้อมูลไม่ได้", "The demo account can't import data"));
    }
    const data = {
      sharedInstitutions: list(b, "sharedInstitutions"), institutions: list(b, "institutions"), interestRates: list(b, "interestRates"),
      accounts: list(b, "accounts"), creditCards: list(b, "creditCards"), categories: list(b, "categories"), transactions: list(b, "transactions"),
      recurringTransfers: list(b, "recurringTransfers"), loans: list(b, "loans"), insurance: list(b, "insurance"), holdings: list(b, "holdings"),
      prices: list(b, "prices"), retirementPlan: list(b, "retirementPlan"), userSettings: list(b, "userSettings"),
    };
    let skipped = 0;

    return this.db.transaction(async (tx) => {
      // ---- clear the user's own data (prices go with their holdings)
      await tx.delete(transactions).where(eq(transactions.userId, uid));
      await tx.delete(recurringTransfers).where(eq(recurringTransfers.userId, uid));
      await tx.delete(holdings).where(eq(holdings.userId, uid));
      await tx.delete(loans).where(eq(loans.userId, uid));
      await tx.delete(insurancePolicies).where(eq(insurancePolicies.userId, uid));
      await tx.delete(creditCards).where(eq(creditCards.userId, uid));
      await tx.delete(accounts).where(eq(accounts.userId, uid));
      await tx.delete(categories).where(eq(categories.userId, uid));
      await tx.delete(interestRates).where(eq(interestRates.userId, uid));
      await tx.delete(institutions).where(eq(institutions.userId, uid));
      await tx.delete(retirementPlan).where(eq(retirementPlan.userId, uid));
      // settings from older backups (no userSettings) are left as they are
      if (b.userSettings !== undefined) await tx.delete(userSettings).where(eq(userSettings.userId, uid));

      // ---- built-in banks: by code when the backup names it, else the same id if it exists here
      const shared = await tx.select({ id: institutions.id, code: institutions.code }).from(institutions).where(isNull(institutions.userId));
      const sharedByCode = new Map(shared.map((s) => [s.code, s.id]));
      const sharedIds = new Set(shared.map((s) => s.id));
      const sharedFrom = new Map<number, number>();
      for (const s of data.sharedInstitutions) {
        const here = sharedByCode.get(String(s.code));
        if (here !== undefined) sharedFrom.set(Number(s.id), here);
      }

      /** one row at a time for tables other rows point at, so each old id gets its new one */
      const insertMapped = async (table: PgTable & { id: never }, rows: Row[], fix: (r: Row) => Row | null) => {
        const map = new Map<number, number>();
        for (const r of rows) {
          const v = fix(r);
          if (!v) { skipped++; continue; }
          const [row] = await tx.insert(table).values({ ...v, userId: uid } as never).returning({ id: (table as unknown as { id: never }).id });
          map.set(Number(r.id), (row as { id: number }).id);
        }
        return map;
      };

      const inst = await insertMapped(institutions as never, data.institutions, (r) => values(institutions, r));
      const instOf = (old: Id): number | null => {
        if (old === null || old === undefined) return null;
        return inst.get(old) ?? sharedFrom.get(old) ?? (data.sharedInstitutions.length === 0 && sharedIds.has(old) ? old : null);
      };
      const rates = await insertMapped(interestRates as never, data.interestRates, (r) => {
        const institutionId = instOf(r.institutionId as Id);
        return institutionId === null ? null : { ...values(interestRates, r), institutionId };
      });
      // a built-in rate keeps its id only if it still exists (rates are re-imported often)
      const oldRateIds = [...new Set(data.accounts.map((a) => a.rateId as Id).filter((x): x is number => typeof x === "number" && !rates.has(x)))];
      const liveRates = new Set(oldRateIds.length
        ? (await tx.select({ id: interestRates.id }).from(interestRates).where(and(isNull(interestRates.userId), inArray(interestRates.id, oldRateIds)))).map((x) => x.id)
        : []);

      const acc = await insertMapped(accounts as never, data.accounts, (r) => ({
        ...values(accounts, r),
        institutionId: instOf(r.institutionId as Id),
        rateId: typeof r.rateId === "number" ? rates.get(r.rateId) ?? (liveRates.has(r.rateId) ? r.rateId : null) : null,
      }));
      const card = await insertMapped(creditCards as never, data.creditCards, (r) => ({ ...values(creditCards, r), institutionId: instOf(r.institutionId as Id) }));
      const cat = await insertMapped(categories as never, data.categories, (r) => values(categories, r));
      const hold = await insertMapped(holdings as never, data.holdings, (r) => ({
        ...values(holdings, r),
        dcaAccountId: typeof r.dcaAccountId === "number" ? acc.get(r.dcaAccountId) ?? null : null,
      }));

      /** old id -> new id; undefined when the row pointed somewhere that isn't in the backup */
      const ref = (map: Map<number, number>, old: unknown): number | null | undefined =>
        old === null || old === undefined ? null : map.get(Number(old));

      const txns: Row[] = [];
      for (const r of data.transactions) {
        const accountId = ref(acc, r.accountId), toAccountId = ref(acc, r.toAccountId), cardId = ref(card, r.cardId);
        if (accountId === undefined || toAccountId === undefined || cardId === undefined) { skipped++; continue; }
        txns.push({ ...values(transactions, r), userId: uid, accountId, toAccountId, cardId, categoryId: ref(cat, r.categoryId) ?? null, holdingId: ref(hold, r.holdingId) ?? null });
      }
      await insertMany(tx, transactions, txns);

      const recurring: Row[] = [];
      for (const r of data.recurringTransfers) {
        const accountId = ref(acc, r.accountId), toAccountId = ref(acc, r.toAccountId), cardId = ref(card, r.cardId);
        if (accountId === undefined || toAccountId === undefined || cardId === undefined || (!accountId && !cardId)) { skipped++; continue; }
        recurring.push({ ...values(recurringTransfers, r), userId: uid, accountId, toAccountId, cardId, categoryId: ref(cat, r.categoryId) ?? null });
      }
      await insertMany(tx, recurringTransfers, recurring);

      await insertMany(tx, loans, data.loans.map((r) => ({ ...values(loans, r), userId: uid, cardId: ref(card, r.cardId) ?? null })));
      await insertMany(tx, insurancePolicies, data.insurance.map((r) => ({ ...values(insurancePolicies, r), userId: uid })));

      const px: Row[] = [];
      for (const r of data.prices) {
        const holdingId = ref(hold, r.holdingId);
        if (!holdingId) { skipped++; continue; }
        px.push({ ...values(prices, r), holdingId });
      }
      await insertMany(tx, prices, px);

      const plan = data.retirementPlan[0];
      if (plan) await tx.insert(retirementPlan).values({ ...values(retirementPlan, plan), userId: uid } as never);
      const settings = data.userSettings.filter((s) => typeof s.key === "string" && typeof s.value === "string");
      await insertMany(tx, userSettings, settings.map((s) => ({ userId: uid, key: s.key, value: s.value })));

      return {
        counts: {
          institutions: inst.size, interestRates: rates.size, accounts: acc.size, creditCards: card.size, categories: cat.size,
          transactions: txns.length, recurringTransfers: recurring.length, loans: data.loans.length, insurance: data.insurance.length,
          holdings: hold.size, prices: px.length, retirementPlan: plan ? 1 : 0, userSettings: settings.length,
        },
        skipped,
      };
    });
  }
}
