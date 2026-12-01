import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { and, desc, eq, getTableColumns, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/db";

const { post, category, postCategory } = schema;

/**
 * Every query below is tagged with this. Saving or deleting a post in /admin calls
 * updateTag(CONTENT_TAG), so edits show up at once; that is why the queries can be cached
 * for a day ("days") instead of being re-rendered by a function every hour.
 */
export const CONTENT_TAG = "content";

/**
 * Postgres "undefined_table". If the database hasn't been migrated yet, treat it as empty
 * so the site (and the build) still render, instead of failing the whole deploy.
 * Every other database error still throws.
 */
export function isMissingTable(e: unknown): boolean {
  let err: unknown = e;
  for (let i = 0; i < 4 && err && typeof err === "object"; i++) {
    if ((err as { code?: string }).code === "42P01") return true;
    err = (err as { cause?: unknown }).cause;
  }
  return false;
}

async function orEmpty<T>(query: () => Promise<T>, empty: T): Promise<T> {
  try {
    return await query();
  } catch (e) {
    if (isMissingTable(e)) {
      console.warn("[posts] Content tables are missing; run `npm run db:prepare`. Rendering as empty.");
      return empty;
    }
    throw e;
  }
}

export type PostSummary = {
  slug: string;
  title: string;
  excerpt: string | null;
  coverImage: string | null;
  publishedAt: Date;
  /** Estimated minutes to read, from the word count of the post body (about 220 words a minute). */
  readingMinutes: number;
  categories: { slug: string; name: string }[];
};

/** Word count of the HTML body with tags stripped, turned into whole minutes (at least 1). */
const readingMinutes = sql<number>`greatest(1, round(coalesce(array_length(regexp_split_to_array(btrim(regexp_replace(${post.content}, '<[^>]+>', ' ', 'g')), '\\s+'), 1), 0) / 220.0))::int`;

async function attachCategories(
  rows: {
    id: number;
    slug: string;
    title: string;
    excerpt: string | null;
    coverImage: string | null;
    publishedAt: Date;
    readingMinutes: number;
  }[],
): Promise<PostSummary[]> {
  if (rows.length === 0) return [];
  const links = await db
    .select({ postId: postCategory.postId, slug: category.slug, name: category.name })
    .from(postCategory)
    .innerJoin(category, eq(postCategory.categorySlug, category.slug))
    .where(inArray(postCategory.postId, rows.map((r) => r.id)));
  return rows.map(({ id, ...r }) => ({
    ...r,
    categories: links.filter((l) => l.postId === id).map(({ slug, name }) => ({ slug, name })),
  }));
}

const summaryFields = {
  id: post.id,
  slug: post.slug,
  title: post.title,
  excerpt: post.excerpt,
  coverImage: post.coverImage,
  publishedAt: post.publishedAt,
  readingMinutes,
};

export async function getPublishedPosts(limit?: number): Promise<PostSummary[]> {
  "use cache";
  cacheTag(CONTENT_TAG);
  cacheLife("days");
  return orEmpty(async () => {
    const q = db
      .select(summaryFields)
      .from(post)
      .where(and(eq(post.type, "post"), eq(post.status, "published")))
      .orderBy(desc(post.publishedAt));
    return attachCategories(await (limit ? q.limit(limit) : q));
  }, []);
}

export async function getPostsInCategory(slug: string) {
  "use cache";
  cacheTag(CONTENT_TAG);
  cacheLife("days");
  const [cat] = await orEmpty(() => db.select().from(category).where(eq(category.slug, slug)), []);
  if (!cat) return null;
  const rows = await db
    .select(summaryFields)
    .from(post)
    .innerJoin(postCategory, eq(postCategory.postId, post.id))
    .where(
      and(eq(postCategory.categorySlug, slug), eq(post.type, "post"), eq(post.status, "published")),
    )
    .orderBy(desc(post.publishedAt));
  return { category: cat, posts: await attachCategories(rows) };
}

export async function getCategories() {
  "use cache";
  cacheTag(CONTENT_TAG);
  cacheLife("days");
  return orEmpty(() => db.select().from(category).orderBy(category.name), []);
}

/** A published post or page by slug, with its categories. */
export async function getPublishedBySlug(slug: string) {
  "use cache";
  cacheTag(CONTENT_TAG);
  cacheLife("days");
  const [row] = await orEmpty(
    () =>
      db
        .select({ ...getTableColumns(post), readingMinutes })
        .from(post)
        .where(and(eq(post.slug, slug), eq(post.status, "published"))),
    [],
  );
  if (!row) return null;
  const cats = await db
    .select({ slug: category.slug, name: category.name })
    .from(postCategory)
    .innerJoin(category, eq(postCategory.categorySlug, category.slug))
    .where(eq(postCategory.postId, row.id));
  return { ...row, categories: cats };
}

export async function getAllPublishedSlugs() {
  "use cache";
  cacheTag(CONTENT_TAG);
  cacheLife("days");
  return orEmpty(
    () =>
      db
        .select({ slug: post.slug, type: post.type, updatedAt: post.updatedAt })
        .from(post)
        .where(eq(post.status, "published")),
    [],
  );
}
