import "server-only";
import { and, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { analyzeSeo, parseKeywords, type SeoResult } from "@/lib/seo/analyze";
import { site } from "@/lib/site";

const { post, postCategory, category, comment } = schema;

export const siteHost = () => new URL(site.url).host;

/** Primary focus keywords used by other posts, for the "keyword used before" check. */
export async function otherPrimaryKeywords(excludeId: number | null) {
  const rows = await db
    .select({ id: post.id, focusKeyword: post.focusKeyword })
    .from(post)
    .where(and(eq(post.type, "post"), ne(post.status, "trash")));
  return rows
    .filter((r) => r.id !== excludeId)
    .map((r) => parseKeywords(r.focusKeyword)[0])
    .filter(Boolean) as string[];
}

type Scorable = {
  id: number;
  title: string;
  slug: string;
  content: string;
  excerpt: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
  focusKeyword: string | null;
  coverImage: string | null;
  coverImageAlt: string | null;
};

/** Scores many posts at once, each checked against the other posts' keywords. */
export function scoreAll<T extends Scorable>(rows: T[], allKeywords: { id: number; keyword: string }[]) {
  const host = siteHost();
  const out = new Map<number, SeoResult>();
  for (const r of rows) {
    out.set(
      r.id,
      analyzeSeo({
        ...r,
        siteHost: host,
        otherKeywords: allKeywords.filter((k) => k.id !== r.id).map((k) => k.keyword),
      }),
    );
  }
  return out;
}

export async function allPrimaryKeywords() {
  const rows = await db
    .select({ id: post.id, focusKeyword: post.focusKeyword })
    .from(post)
    .where(and(eq(post.type, "post"), ne(post.status, "trash")));
  return rows
    .map((r) => ({ id: r.id, keyword: parseKeywords(r.focusKeyword)[0] ?? "" }))
    .filter((r) => r.keyword);
}

export async function statusCounts(type: "post" | "page", authorId?: string) {
  const rows = await db
    .select({ status: post.status, n: sql<number>`count(*)::int` })
    .from(post)
    .where(authorId ? and(eq(post.type, type), eq(post.authorId, authorId)) : eq(post.type, type))
    .groupBy(post.status);
  const get = (s: string) => rows.find((r) => r.status === s)?.n ?? 0;
  return { published: get("published"), draft: get("draft"), trash: get("trash"), all: get("published") + get("draft") };
}

export async function commentCounts() {
  const rows = await db
    .select({ status: comment.status, n: sql<number>`count(*)::int` })
    .from(comment)
    .groupBy(comment.status);
  const get = (s: string) => rows.find((r) => r.status === s)?.n ?? 0;
  return {
    pending: get("pending"),
    approved: get("approved"),
    spam: get("spam"),
    trash: get("trash"),
    all: get("pending") + get("approved"),
  };
}

export async function categoriesFor(ids: number[]) {
  if (!ids.length) return new Map<number, { slug: string; name: string }[]>();
  const links = await db
    .select({ postId: postCategory.postId, slug: category.slug, name: category.name })
    .from(postCategory)
    .innerJoin(category, eq(postCategory.categorySlug, category.slug))
    .where(inArray(postCategory.postId, ids));
  const map = new Map<number, { slug: string; name: string }[]>();
  for (const l of links) map.set(l.postId, [...(map.get(l.postId) ?? []), { slug: l.slug, name: l.name }]);
  return map;
}

export async function approvedCommentCounts(ids: number[]) {
  if (!ids.length) return new Map<number, number>();
  const rows = await db
    .select({ postId: comment.postId, n: sql<number>`count(*)::int` })
    .from(comment)
    .where(and(inArray(comment.postId, ids), eq(comment.status, "approved")))
    .groupBy(comment.postId);
  return new Map(rows.map((r) => [r.postId, r.n]));
}

export async function recentPublished(limit = 5) {
  return db
    .select({ id: post.id, title: post.title, slug: post.slug, publishedAt: post.publishedAt })
    .from(post)
    .where(and(eq(post.type, "post"), eq(post.status, "published")))
    .orderBy(desc(post.publishedAt))
    .limit(limit);
}
