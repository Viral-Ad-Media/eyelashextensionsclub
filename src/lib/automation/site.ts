/**
 * Site adapter for the automation API: how eyelashextensionsclub.com stores articles and products.
 * The routes and rules are in ./handler.ts, which is the same in every site.
 */
import { and, desc, eq } from "drizzle-orm";
import { revalidatePath, revalidateTag } from "next/cache";
import { db } from "../../db";
import { post as postTable } from "../../db/schema";
import { sanitizeContent } from "../sanitize";
import { CONTENT_TAG } from "../posts";
import {
  iso,
  type AutomationPost,
  type DraftInput,
  type SiteAdapter,
} from "./handler";

const T = postTable;
type Row = typeof T.$inferSelect;

const database = () => db;

/** HTML bodies go through the same sanitizer the admin editor uses. */
const clean = (body: string) => sanitizeContent(body);

function toPost(r: Row, withBody = false): AutomationPost {
  return {
    id: String(r.id),
    slug: r.slug,
    title: r.title,
    status: r.status === "published" ? "published" : r.status === "draft" ? "draft" : "other",
    path: "/" + r.slug + "/",
    publishedAt: iso(r.publishedAt),
    updatedAt: iso(r.updatedAt),
    excerpt: r.excerpt ?? "",
    focusKeyword: r.focusKeyword ?? "",
    ...(withBody && { body: r.content }),
  };
}

const isArticle = eq(T.type, "post");

const products = null;

export const site: SiteAdapter = {
  site: "eyelashextensionsclub.com",
  bodyFormat: "html",
  products,

  async listPosts({ status, limit, offset }) {
    const byStatus = status === "published" ? eq(T.status, "published") : status === "draft" ? eq(T.status, "draft") : undefined;
    const rows = await database()
      .select()
      .from(T)
      .where(and(isArticle, byStatus))
      .orderBy(desc(T.publishedAt), T.slug)
      .limit(limit)
      .offset(offset);
    return rows.map((r) => toPost(r));
  },

  async getPost(slug) {
    const [row] = await database().select().from(T).where(and(isArticle, eq(T.slug, slug))).limit(1);
    return row ? toPost(row, true) : null;
  },

  async updateBody(slug, body) {
    const [row] = await database()
      .update(T)
      .set({ content: clean(body), updatedAt: new Date() })
      .where(and(isArticle, eq(T.slug, slug)))
      .returning();
    return row ? toPost(row, true) : null;
  },

  async createDraft(input: DraftInput) {
    const [row] = await database()
      .insert(T)
      .values({ slug: input.slug, title: input.title, excerpt: input.excerpt, content: clean(input.body), status: "draft" as const })
      .returning();
    return toPost(row, true);
  },

  revalidate(path) {
    revalidateTag(CONTENT_TAG, { expire: 0 });
    if (path) revalidatePath(path);
    revalidatePath("/", "layout");
  },
};
