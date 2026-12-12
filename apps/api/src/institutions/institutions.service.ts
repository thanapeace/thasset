import { ForbiddenException, Inject, Injectable } from "@nestjs/common";
import { institutions, orm, type DB } from "@thasset/db";
import type { SessionUser } from "@/common/auth/session-user";
import { DATABASE } from "@/common/database/database.module";
import { found, visibleInstitution } from "@/common/utils/owner";
import { tr } from "@/common/i18n/locale";

const { and, asc, eq, sql } = orm;

/** Banks: the shared list comes from seed + BOT imports; users can't add their own. */
@Injectable()
export class InstitutionsService {
  constructor(@Inject(DATABASE) private readonly db: DB) {}

  list(uid: number) {
    // hasData: the institution has interest rates, or the user keeps an account / card there
    // columns written out in full: inside a subquery Drizzle would render a bare "id" (the subquery's own)
    const hasData = sql<boolean>`(exists (select 1 from interest_rates r where r.institution_id = institutions.id)
      or exists (select 1 from accounts a where a.institution_id = institutions.id and a.user_id = ${uid})
      or exists (select 1 from credit_cards c where c.institution_id = institutions.id and c.user_id = ${uid}))`;
    return this.db.select({ ...orm.getTableColumns(institutions), hasData }).from(institutions)
      .where(visibleInstitution(uid)).orderBy(asc(institutions.sortOrder), asc(institutions.id));
  }

  /** Own rows; shared rows only by an admin. Accounts/cards keep working (institution_id -> null). */
  async remove(user: SessionUser, id: number) {
    const [row] = await this.db.select({ userId: institutions.userId }).from(institutions).where(and(eq(institutions.id, id), visibleInstitution(user.id)));
    found(row ? [row] : [], tr("ธนาคาร/สถาบัน", "Bank / institution"));
    if (row!.userId === null && !user.isAdmin) throw new ForbiddenException(tr("รายการกลางลบได้เฉพาะแอดมิน", "Only the admin can delete shared entries"));
    await this.db.delete(institutions).where(eq(institutions.id, id));
  }
}
