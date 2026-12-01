import { asc, eq, inArray, ne } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireCap } from "@/lib/session";
import { site } from "@/lib/site";
import { buildWxr } from "@/lib/wxr";

/** Tools > Export: downloads posts and/or pages as a WordPress export (WXR) file. */
export async function GET(req: Request) {
  await requireCap("manage_options");
  const what = new URL(req.url).searchParams.get("content");
  const types: ("post" | "page")[] = what === "posts" ? ["post"] : what === "pages" ? ["page"] : ["post", "page"];
  const { post, postCategory, category, user } = schema;
  const rows = await db
    .select({ p: post, author: user.name })
    .from(post)
    .leftJoin(user, eq(post.authorId, user.id))
    .where(inArray(post.type, types))
    .orderBy(asc(post.publishedAt));
  const live = rows.filter((r) => r.p.status !== "trash");
  const links = live.length
    ? await db.select().from(postCategory).where(inArray(postCategory.postId, live.map((r) => r.p.id)))
    : [];
  const cats = types.includes("post") ? await db.select().from(category).where(ne(category.slug, "")).orderBy(asc(category.name)) : [];
  const xml = buildWxr({
    siteName: site.name,
    siteUrl: site.url,
    description: "",
    categories: cats.map((c) => ({ slug: c.slug, name: c.name, description: c.description ?? "" })),
    posts: live.map(({ p, author }) => ({
      id: p.id,
      title: p.title,
      slug: p.slug,
      type: p.type,
      status: p.status,
      content: p.content,
      excerpt: p.excerpt ?? "",
      date: p.publishedAt,
      author: author ?? "admin",
      categories: links.filter((l) => l.postId === p.id).map((l) => l.categorySlug),
      seoTitle: p.seoTitle ?? "",
      seoDescription: p.seoDescription ?? "",
      focusKeyword: p.focusKeyword ?? "",
      coverImage: p.coverImage ?? "",
      coverImageAlt: p.coverImageAlt ?? "",
    })),
  });
  const day = new Date().toISOString().slice(0, 10);
  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Content-Disposition": `attachment; filename="eyelashextensionsclub.WordPress.${day}.xml"`,
      "Cache-Control": "no-store",
    },
  });
}
