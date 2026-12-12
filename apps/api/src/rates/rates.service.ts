import { ForbiddenException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import { exchangeRates, institutions, interestRates, orm, type DB } from "@thasset/db";
import { bestRate, openingDeadline, parseRateTiers } from "@thasset/core";
import { tierText } from "./tier-text";
import { refreshBotFx } from "@thasset/jobs";
import { isBotProductTable, KNOWN_PROVIDERS, parseBotProductTable, parseCsv, parseRateRows, type RateTable, readXlsx } from "@thasset/market";
import type { RateImportResult } from "@thasset/shared";
import { DATABASE } from "@/common/database/database.module";
import { type Body, bool, fail, num, optInt, optNum, optStr, str } from "@/common/utils/body";
import { todayISO } from "@/common/utils/date";
import type { SessionUser } from "@/common/auth/session-user";
import { assertInstitution, found, visibleInstitution } from "@/common/utils/owner";
import { localizeJobResult } from "@/common/i18n/jobs";
import { tr } from "@/common/i18n/locale";

const { and, asc, desc, eq, getTableColumns, isNull, notInArray, or, sql } = orm;

const MAX_TABLE_BYTES = 1024 * 1024;
/** "Kasikorn Bank" / "ธนาคารกสิกรไทย" / "LH" → comparable key */
const norm = (s: string) => s.toLowerCase().replace(/ธนาคาร|\bbank\b|[\s.()\-]/g, "");
export const RATE_TYPES = ["savings", "digital_savings", "fixed", "tax_free", "special_fixed"] as const;
type RateType = (typeof RATE_TYPES)[number];

export interface RateFilter { type?: string; term?: number; bank?: number }

@Injectable()
export class RatesService {
  constructor(@Inject(DATABASE) private readonly db: DB) {}

  /** Rates joined with their institution, highest rate first. */
  /** Shared rates (seed / BOT) + the user's own. */
  async list(uid: number, f: RateFilter = {}) {
    const conds = [or(isNull(interestRates.userId), eq(interestRates.userId, uid)), visibleInstitution(uid)];
    if (f.type && RATE_TYPES.includes(f.type as RateType)) conds.push(eq(interestRates.productType, f.type as RateType));
    if (f.term) conds.push(eq(interestRates.termMonths, f.term));
    if (f.bank) conds.push(eq(interestRates.institutionId, f.bank));
    const { details: _details, ...listed } = getTableColumns(interestRates); // details are fetched one product at a time
    // …but their text is read here once for the account-opening deadline
    const detailText = sql<string | null>`(select string_agg(i->>'value', ' ; ') from jsonb_array_elements(${interestRates.details}) s, jsonb_array_elements(s->'items') i)`;
    const rows = await this.db.select({ r: listed, i: institutions, detailText, tierText }).from(interestRates)
      .innerJoin(institutions, eq(interestRates.institutionId, institutions.id))
      .where(and(...conds))
      .orderBy(desc(interestRates.rate), asc(institutions.sortOrder));
    return rows.map(({ r, i, detailText, tierText }) => {
      // tiered products: the stored rate is often the lowest tier, so show the best one a balance gets
      const tiers = parseRateTiers(tierText ?? r.conditions);
      const rate = tiers ? String(bestRate(Number(r.rate), tiers)) : r.rate;
      return {
        ...r, rate, tiers, institution: i,
        openUntil: openingDeadline([r.conditions, r.product, detailText].filter(Boolean).join(" ; ")),
      };
    }).sort((a, b) => Number(b.rate) - Number(a.rate) || a.institution.sortOrder - b.institution.sortOrder);
  }

  /** A product's full details (every field of the BOT export), when the user can see the rate. */
  async details(uid: number, id: number) {
    const [row] = await this.db.select({
      id: interestRates.id, product: interestRates.product, sourceUrl: interestRates.sourceUrl, details: interestRates.details,
    }).from(interestRates).where(and(eq(interestRates.id, id), or(isNull(interestRates.userId), eq(interestRates.userId, uid))));
    if (!row) throw new NotFoundException(tr("ไม่พบอัตราดอกเบี้ยนี้", "Rate not found"));
    return { id: row.id, product: row.product, sourceUrl: row.sourceUrl, sections: row.details ?? [] };
  }

  private async read(uid: number, b: Body) {
    const institutionId = optInt(b, "institutionId");
    if (!institutionId) fail(tr("เลือกธนาคาร", "Choose a bank"));
    const product = str(b, "product");
    if (!product) fail(tr("ใส่ชื่อผลิตภัณฑ์", "Enter the product name"));
    await assertInstitution(this.db, institutionId, uid);
    const productType = str(b, "productType") as RateType;
    if (!RATE_TYPES.includes(productType)) fail(tr("ประเภทไม่ถูกต้อง", "Invalid type"));
    const rate = num(b, "rate", tr("อัตราดอกเบี้ย", "interest rate"));
    if (rate < 0 || rate > 20) fail(tr("อัตราดอกเบี้ยควรอยู่ระหว่าง 0–20%", "Interest rate should be between 0–20%"));
    const min = optNum(b, "minDeposit");
    const max = optNum(b, "maxDeposit");
    return {
      institutionId, product, productType,
      termMonths: optInt(b, "termMonths"),
      rate: String(rate / 100),
      minDeposit: min === null ? null : String(min),
      maxDeposit: max === null ? null : String(max),
      conditions: optStr(b, "conditions"),
      sourceUrl: optStr(b, "sourceUrl"),
      effectiveDate: str(b, "effectiveDate") || todayISO(),
      updatedAt: new Date(),
      // editing a seeded/BOT row turns it into a manual row so refreshes don't overwrite the edit
      source: "manual" as const,
    };
  }

  /**
   * A user's own rate, or, when the admin ticks "shared", one everyone sees (e.g. digital savings
   * typed in from the BOT product-comparison page, which has no API). Shared rates need a shared bank.
   */
  async create(user: SessionUser, b: Body) {
    const data = await this.read(user.id, b);
    const shared = user.isAdmin && bool(b, "shared");
    if (shared) {
      const [inst] = await this.db.select({ userId: institutions.userId }).from(institutions).where(eq(institutions.id, data.institutionId));
      if (inst?.userId !== null) fail(tr("อัตราที่แชร์ต้องใช้ธนาคารจากรายการกลาง", "A shared rate needs a bank from the shared list"));
    }
    const [row] = await this.db.insert(interestRates).values({ ...data, userId: shared ? null : user.id }).returning({ id: interestRates.id });
    return row!;
  }

  /** Own rows; shared rows (seed / BOT) only by an admin, and they stay shared. */
  private async editable(user: SessionUser, id: number) {
    const [row] = await this.db.select({ userId: interestRates.userId }).from(interestRates)
      .where(and(eq(interestRates.id, id), or(isNull(interestRates.userId), eq(interestRates.userId, user.id))));
    found(row ? [row] : [], tr("อัตราดอกเบี้ย", "Interest rate"));
    if (row!.userId === null && !user.isAdmin) throw new ForbiddenException(tr("อัตรากลางแก้ไขได้เฉพาะแอดมิน · เพิ่มเป็นรายการของคุณเองแทนได้", "Only the admin can change shared rates · add your own row instead"));
  }

  async update(user: SessionUser, id: number, b: Body) {
    await this.editable(user, id);
    await this.db.update(interestRates).set(await this.read(user.id, b)).where(eq(interestRates.id, id));
    return { id };
  }

  async remove(user: SessionUser, id: number) {
    await this.editable(user, id);
    await this.db.delete(interestRates).where(eq(interestRates.id, id));
  }

  /**
   * Admin: import a deposit comparison table (CSV) as shared manual rates. Institutions are
   * matched by code / Thai / English name; unknown ones are added. With `replace`, shared manual
   * rates missing from the table are removed (BOT rates are never touched).
   */
  async importTable(user: SessionUser, file: { csv?: string; xlsx?: string }, replace: boolean): Promise<RateImportResult> {
    if (!user.isAdmin) throw new ForbiddenException(tr("เฉพาะแอดมิน", "Admin only"));
    let grid: string[][];
    if (file.xlsx) {
      const bytes = Buffer.from(file.xlsx, "base64");
      if (bytes.length > MAX_TABLE_BYTES) fail(tr("ไฟล์ใหญ่เกินไป (สูงสุด 1 MB)", "File too large (max 1 MB)"));
      try {
        grid = readXlsx(new Uint8Array(bytes));
      } catch {
        fail(tr("อ่านไฟล์ Excel ไม่ได้", "Can't read the Excel file"));
      }
    } else {
      const csv = (file.csv ?? "").replace(/^\uFEFF/, "");
      if (!csv.trim()) fail(tr("เลือกไฟล์ CSV หรือ Excel", "Choose a CSV or Excel file"));
      if (Buffer.byteLength(csv) > MAX_TABLE_BYTES) fail(tr("ไฟล์ใหญ่เกินไป (สูงสุด 1 MB)", "File too large (max 1 MB)"));
      grid = parseCsv(csv);
    }
    const table: RateTable = isBotProductTable(grid!) ? parseBotProductTable(grid!) : parseRateRows(grid!);
    if (table.rates.length === 0) {
      fail(tr("ไม่พบตารางอัตราดอกเบี้ย · ต้องมีหัวตาราง สถาบันการเงิน, บัญชี, อัตราดอกเบี้ยก่อนหักภาษี", "No rate table found · it needs the columns สถาบันการเงิน, บัญชี, อัตราดอกเบี้ยก่อนหักภาษี (institution, product, rate)"));
    }

    return this.db.transaction(async (tx) => {
      const shared = await tx.select().from(institutions).where(isNull(institutions.userId));
      const byName = new Map<string, number>();
      for (const i of shared) for (const n of [i.code, i.nameTh, i.nameEn]) byName.set(norm(n), i.id);
      const codes = new Set(shared.map((i) => i.code));
      const newInstitutions: string[] = [];

      const byCode = new Map(shared.map((i) => [i.code, i]));
      const institutionId = async (name: string) => {
        const known = KNOWN_PROVIDERS[name];
        if (known) {
          const have = byCode.get(known.code);
          if (have) {
            // an institution added earlier by its short English name gets its Thai name now
            if (have.nameTh === have.nameEn && have.nameTh !== known.nameTh) {
              await tx.update(institutions).set({ nameTh: known.nameTh, nameEn: known.nameEn, kind: known.kind }).where(eq(institutions.id, have.id));
            }
            return have.id;
          }
          const [row] = await tx.insert(institutions).values({ userId: null, ...known }).returning();
          byCode.set(known.code, row!);
          codes.add(known.code);
          newInstitutions.push(known.nameTh);
          return row!.id;
        }
        const hit = byName.get(norm(name));
        if (hit) return hit;
        const base = name.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12) || "INST";
        let code = base;
        for (let n = 2; codes.has(code); n++) code = `${base}${n}`;
        codes.add(code);
        const [row] = await tx.insert(institutions).values({ userId: null, code, nameTh: name, nameEn: name, kind: "other" }).returning({ id: institutions.id });
        byName.set(norm(name), row!.id);
        newInstitutions.push(name);
        return row!.id;
      };

      const effectiveDate = table.asOf ?? todayISO();
      const keep: number[] = [];
      for (const r of table.rates) {
        const values = {
          productType: r.productType, termMonths: r.termMonths, rate: String(r.rate),
          minDeposit: r.minDeposit === null ? null : String(r.minDeposit), maxDeposit: r.maxDeposit === null ? null : String(r.maxDeposit),
          conditions: r.conditions, requires: r.requires ?? null, details: r.details ?? null, effectiveDate, sourceUrl: r.sourceUrl ?? null,
        };
        const [row] = await tx.insert(interestRates)
          .values({ userId: null, institutionId: await institutionId(r.institution), product: r.product, source: "manual", ...values })
          .onConflictDoUpdate({
            target: [interestRates.userId, interestRates.institutionId, interestRates.product, interestRates.termMonths, interestRates.source],
            set: { ...values, updatedAt: new Date() },
          })
          .returning({ id: interestRates.id });
        keep.push(row!.id);
      }

      let removed = 0;
      if (replace) {
        const gone = await tx.delete(interestRates)
          .where(and(isNull(interestRates.userId), eq(interestRates.source, "manual"), notInArray(interestRates.id, keep)))
          .returning({ id: interestRates.id });
        removed = gone.length;
      }
      return { saved: keep.length, newInstitutions, removed, skipped: table.skipped };
    });
  }


  /** The latest Bank of Thailand exchange rates (one business day, every currency) and the day before for change. */
  async exchangeRates() {
    const d = this.db;
    const days = await d.selectDistinct({ date: exchangeRates.date }).from(exchangeRates).orderBy(orm.desc(exchangeRates.date)).limit(2);
    if (!days.length) return { date: null, previous: null, rows: [] };
    const [cur, prev] = await Promise.all(days.map((x) => d.select().from(exchangeRates).where(orm.eq(exchangeRates.date, x.date))));
    const prevBy = new Map((prev ?? []).map((r) => [r.currency, r.mid === null ? null : Number(r.mid)]));
    const n = (v: string | null) => (v === null ? null : Number(v));
    const ORDER = ["USD", "EUR", "JPY", "GBP", "CNY", "HKD", "SGD", "AUD", "KRW", "TWD", "CHF", "CAD"];
    const rank = (c: string) => (ORDER.includes(c) ? ORDER.indexOf(c) : ORDER.length);
    const rows = cur!.map((r) => ({
      currency: r.currency, nameTh: r.nameTh, nameEn: r.nameEn,
      buyingSight: n(r.buyingSight), buyingTransfer: n(r.buyingTransfer), selling: n(r.selling), mid: n(r.mid),
      previousMid: prevBy.get(r.currency) ?? null,
    })).sort((a, b) => rank(a.currency) - rank(b.currency) || a.currency.localeCompare(b.currency));
    return { date: days[0]!.date, previous: days[1]?.date ?? null, rows };
  }

  refreshExchangeRates(uid: number) {
    return refreshBotFx(this.db, uid);
  }
}
