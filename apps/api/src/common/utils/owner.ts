import { NotFoundException } from "@nestjs/common";
import { institutions, orm, type DB } from "@thasset/db";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import { tr } from "@/common/i18n/locale";

const { and, eq, isNull, or } = orm;

type Owned = PgTable & { id: PgColumn; userId: PgColumn };

/**
 * `what` is the already-localized noun, e.g. `tr("บัญชี", "Account")` -> "ไม่พบบัญชี" / "Account not found".
 */
const notFound = (what?: string) =>
  new NotFoundException(what === undefined ? tr("ไม่พบรายการ", "Item not found") : tr(`ไม่พบ${what}`, `${what} not found`));

/** 404 unless `id` exists in `table` and belongs to `uid` (other users' ids look like missing rows). */
export async function ownedOr404(db: DB, table: Owned, id: number | null | undefined, uid: number, what?: string) {
  if (id === null || id === undefined) return;
  const [row] = await db.select({ id: table.id }).from(table as PgTable).where(and(eq(table.id, id), eq(table.userId, uid)));
  if (!row) throw notFound(what);
}

/** Shared (seeded) institutions + the user's own. */
export const visibleInstitution = (uid: number) => or(isNull(institutions.userId), eq(institutions.userId, uid));

/** 404 unless the institution is shared or the user's own. */
export async function assertInstitution(db: DB, id: number | null | undefined, uid: number) {
  if (id === null || id === undefined) return;
  const [row] = await db.select({ id: institutions.id }).from(institutions).where(and(eq(institutions.id, id), visibleInstitution(uid)));
  if (!row) throw new NotFoundException(tr("ไม่พบธนาคาร/สถาบัน", "Bank / institution not found"));
}

/** Throw 404 when an update/delete touched no row of this user. */
export function found<T>(rows: T[], what?: string): T {
  if (!rows[0]) throw notFound(what);
  return rows[0];
}
