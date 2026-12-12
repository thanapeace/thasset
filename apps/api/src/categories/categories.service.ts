import { Inject, Injectable } from "@nestjs/common";
import { isCategoryIcon } from "@thasset/shared";
import { categories, orm, type DB } from "@thasset/db";
import { DATABASE } from "@/common/database/database.module";
import { type Body, fail, str } from "@/common/utils/body";
import { found } from "@/common/utils/owner";
import { tr } from "@/common/i18n/locale";

const { and, asc, eq, sql } = orm;

@Injectable()
export class CategoriesService {
  constructor(@Inject(DATABASE) private readonly db: DB) {}

  async list(uid: number, includeArchived = false) {
    const rows = await this.db.select().from(categories).where(eq(categories.userId, uid))
      .orderBy(asc(categories.kind), asc(categories.sortOrder), asc(categories.id));
    return includeArchived ? rows : rows.filter((c) => !c.archived);
  }

  async create(uid: number, b: Body) {
    const name = str(b, "name");
    if (!name) fail(tr("ใส่ชื่อหมวด", "Enter a category name"));
    const kind = str(b, "kind") === "income" ? "income" : "expense";
    const icon = str(b, "icon") || "other";
    if (!isCategoryIcon(icon)) fail(tr("ไอคอนไม่ถูกต้อง", "Invalid icon"));
    const [row] = await this.db.insert(categories).values({ userId: uid, name, kind, icon })
      .onConflictDoNothing().returning({ id: categories.id });
    if (!row) fail(tr("มีหมวดนี้แล้ว", "This category already exists"));
    return row;
  }

  async toggleArchive(uid: number, id: number) {
    found(await this.db.update(categories).set({ archived: sql`not ${categories.archived}` })
      .where(and(eq(categories.id, id), eq(categories.userId, uid))).returning({ id: categories.id }), tr("หมวด", "Category"));
  }
}
