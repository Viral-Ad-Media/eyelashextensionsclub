import { and, desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import type { Post } from "@/db/schema";
import { otherPrimaryKeywords } from "@/lib/admin-data";
import { getSettings } from "@/lib/settings";
import { site } from "@/lib/site";
import { Editor, type AutosaveData, type EditorPost } from "./editor";
import { PageHeader } from "./ui";

/** Images for the media picker: uploads plus every image already used in posts. */
export async function mediaItems() {
  const uploads = await db
    .select({ id: schema.media.id, filename: schema.media.filename, alt: schema.media.alt })
    .from(schema.media)
    .orderBy(desc(schema.media.createdAt));
  const posts = await db.select({ content: schema.post.content, cover: schema.post.coverImage, coverAlt: schema.post.coverImageAlt }).from(schema.post);
  const seen = new Set<string>();
  const items = uploads.map((u) => {
    const url = `/media-file/${u.id}/${u.filename}`;
    seen.add(url);
    return { id: `m${u.id}`, url, alt: u.alt, filename: u.filename };
  });
  for (const p of posts) {
    const found: { url: string; alt: string }[] = [];
    if (p.cover) found.push({ url: p.cover, alt: p.coverAlt ?? "" });
    for (const m of p.content.matchAll(/<img\b[^>]*\bsrc="([^"]+)"[^>]*>/gi)) {
      found.push({ url: m[1], alt: m[0].match(/\balt="([^"]*)"/i)?.[1] ?? "" });
    }
    for (const f of found) {
      if (seen.has(f.url)) continue;
      seen.add(f.url);
      items.push({ id: f.url, url: f.url, alt: f.alt, filename: f.url.split("/").pop() ?? f.url });
    }
  }
  return items;
}

export async function EditorPage({
  post,
  categorySlugs = [],
  type,
  saved,
  restoreId,
}: {
  post?: Post;
  categorySlugs?: string[];
  type: "post" | "page";
  saved?: string;
  /** Load this revision's text into the editor (unsaved) so it can be restored. */
  restoreId?: number;
}) {
  const [cats, others, settings, media] = await Promise.all([
    db.select({ slug: schema.category.slug, name: schema.category.name }).from(schema.category).orderBy(schema.category.name),
    otherPrimaryKeywords(post?.id ?? null),
    getSettings(),
    mediaItems(),
  ]);
  const initial: EditorPost = {
    id: post?.id ?? null,
    type: post?.type ?? type,
    status: post?.status ?? "draft",
    title: post?.title ?? "",
    slug: post?.slug ?? "",
    excerpt: post?.excerpt ?? "",
    content: post?.content ?? "",
    coverImage: post?.coverImage ?? "",
    coverImageAlt: post?.coverImageAlt ?? "",
    seoTitle: post?.seoTitle ?? "",
    seoDescription: post?.seoDescription ?? "",
    focusKeyword: post?.focusKeyword ?? "",
    publishedAt: (post?.publishedAt ?? new Date()).toISOString().slice(0, 10),
    categories: categorySlugs,
    showToc: post?.showToc ?? true,
  };
  // Revisions and the newest autosave, for existing posts.
  const { postRevision } = schema;
  let revisionCount = 0;
  let autosave: AutosaveData | null = null;
  let restoredFrom: string | null = null;
  if (post) {
    const [{ n }] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(postRevision)
      .where(and(eq(postRevision.postId, post.id), eq(postRevision.kind, "revision")));
    revisionCount = n;
    const [auto] = await db
      .select()
      .from(postRevision)
      .where(and(eq(postRevision.postId, post.id), eq(postRevision.kind, "autosave")));
    if (auto && auto.createdAt > post.updatedAt && auto.content !== post.content) {
      autosave = {
        savedAt: auto.createdAt.toISOString(),
        title: auto.title,
        excerpt: auto.excerpt ?? "",
        content: auto.content,
        seoTitle: auto.seoTitle ?? "",
        seoDescription: auto.seoDescription ?? "",
        focusKeyword: auto.focusKeyword ?? "",
      };
    }
    if (restoreId) {
      const [rev] = await db
        .select()
        .from(postRevision)
        .where(and(eq(postRevision.id, restoreId), eq(postRevision.postId, post.id)));
      if (rev) {
        Object.assign(initial, {
          title: rev.title,
          excerpt: rev.excerpt ?? "",
          content: rev.content,
          seoTitle: rev.seoTitle ?? "",
          seoDescription: rev.seoDescription ?? "",
          focusKeyword: rev.focusKeyword ?? "",
        });
        restoredFrom = rev.createdAt.toISOString().slice(0, 16).replace("T", " at ") + " UTC";
        autosave = null;
      }
    }
  }
  const kind = initial.type === "page" ? "Page" : "Post";
  return (
    <>
      <PageHeader
        title={post ? `Edit ${kind}` : `Add New ${kind}`}
        addNew={post ? { href: initial.type === "page" ? "/admin/pages/new/" : "/admin/posts/new/", label: `Add New ${kind}` } : undefined}
      />
      <Editor
        key={`${post?.id ?? "new"}-${post?.updatedAt?.getTime() ?? 0}-${restoreId ?? ""}`}
        post={initial}
        categories={cats}
        otherKeywords={initial.type === "post" ? others : []}
        siteUrl={site.url}
        minScore={settings.seoMinScore}
        enforce={settings.seoEnforce}
        media={media}
        saved={saved}
        revisionCount={revisionCount}
        autosave={autosave}
        restoredFrom={restoredFrom}
      />
    </>
  );
}
