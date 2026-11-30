"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, inArray, ne } from "drizzle-orm";
import { headers } from "next/headers";
import { db, schema } from "@/db";
import { auth } from "@/lib/auth";
import { requireAdmin } from "@/lib/session";
import { CONTENT_TAG } from "@/lib/posts";
import { sanitizeContent, slugify } from "@/lib/sanitize";
import { analyzeSeo, parseKeywords } from "@/lib/seo/analyze";
import { getSettings, saveSettings } from "@/lib/settings";
import { site } from "@/lib/site";
import { otherPrimaryKeywords } from "@/lib/admin-data";

const { post, postCategory, category, comment, media } = schema;

export type SaveState = { error?: string; failing?: string[]; score?: number } | null;

function readForm(f: FormData) {
  const title = String(f.get("title") ?? "").trim();
  const slug = slugify(String(f.get("slug") ?? "") || title);
  if (!title || !slug) throw new Error("Title is required.");
  const type = f.get("type") === "page" ? "page" : "post";
  const status = f.get("status") === "published" ? "published" : "draft";
  const cover = String(f.get("coverImage") ?? "").trim();
  if (cover && !/^(\/|https:\/\/)/.test(cover)) throw new Error("Featured image must be a site path or https URL.");
  const date = String(f.get("publishedAt") ?? "");
  const focus = parseKeywords(String(f.get("focusKeyword") ?? "")).slice(0, 5).join(", ");
  return {
    values: {
      title,
      slug,
      type,
      status,
      excerpt: String(f.get("excerpt") ?? "").trim() || null,
      content: sanitizeContent(String(f.get("content") ?? "")),
      coverImage: cover || null,
      coverImageAlt: String(f.get("coverImageAlt") ?? "").trim() || null,
      seoTitle: String(f.get("seoTitle") ?? "").trim() || null,
      seoDescription: String(f.get("seoDescription") ?? "").trim() || null,
      focusKeyword: focus || null,
      showToc: f.get("showToc") !== "0",
      publishedAt: date && !Number.isNaN(Date.parse(date)) ? new Date(date) : new Date(),
      updatedAt: new Date(),
    } as const,
    categories: f.getAll("categories").map(String),
  };
}

async function setCategories(postId: number, slugs: string[]) {
  await db.delete(postCategory).where(eq(postCategory.postId, postId));
  if (slugs.length) {
    await db.insert(postCategory).values(slugs.map((categorySlug) => ({ postId, categorySlug })));
  }
}

export async function savePost(id: number | null, _prev: SaveState, formData: FormData): Promise<SaveState> {
  const user = await requireAdmin();
  let parsed;
  try {
    parsed = readForm(formData);
  } catch (e) {
    return { error: (e as Error).message };
  }
  const { values, categories } = parsed;

  const clash = await db
    .select({ id: post.id })
    .from(post)
    .where(id ? and(eq(post.slug, values.slug), ne(post.id, id)) : eq(post.slug, values.slug));
  if (clash.length) return { error: `Another post or page already uses the URL /${values.slug}/. Change the slug.` };

  // The publish gate: a blog post can't go live (or stay live through an update) until it
  // meets the minimum SEO score from Settings > SEO. Drafts can always be saved.
  if (values.type === "post" && values.status === "published") {
    const settings = await getSettings();
    const result = analyzeSeo({
      ...values,
      siteHost: new URL(site.url).host,
      otherKeywords: await otherPrimaryKeywords(id),
    });
    if (settings.seoEnforce && result.score < settings.seoMinScore) {
      return {
        score: result.score,
        error: `SEO score is ${result.score}/100. Posts need at least ${settings.seoMinScore} to be published. Fix the items below, or save it as a draft.`,
        failing: result.checks.filter((c) => c.status !== "pass").map((c) => `${c.label}: ${c.message}`),
      };
    }
  }

  let postId = id;
  if (postId) {
    await db.update(post).set(values).where(eq(post.id, postId));
  } else {
    const [row] = await db.insert(post).values({ ...values, authorId: user.id }).returning({ id: post.id });
    postId = row.id;
  }
  await setCategories(postId, values.type === "post" ? categories : []);
  updateTag(CONTENT_TAG);
  redirect(`/admin/posts/${postId}/?saved=${values.status === "published" ? "published" : "draft"}${values.type === "page" ? "&type=page" : ""}`);
}

/* ---------- list actions (trash, restore, delete, bulk) ---------- */

function back(type: string) {
  return type === "page" ? "/admin/pages/" : "/admin/posts/";
}

async function typeOf(id: number) {
  const [row] = await db.select({ type: post.type }).from(post).where(eq(post.id, id));
  return row?.type ?? "post";
}

export async function trashPost(id: number) {
  await requireAdmin();
  const type = await typeOf(id);
  await db.update(post).set({ status: "trash", updatedAt: new Date() }).where(eq(post.id, id));
  updateTag(CONTENT_TAG);
  redirect(`${back(type)}?done=trashed`);
}

export async function restorePost(id: number) {
  await requireAdmin();
  const type = await typeOf(id);
  await db.update(post).set({ status: "draft", updatedAt: new Date() }).where(eq(post.id, id));
  updateTag(CONTENT_TAG);
  redirect(`${back(type)}?status=trash&done=restored`);
}

export async function deletePost(id: number) {
  await requireAdmin();
  const type = await typeOf(id);
  await db.delete(post).where(eq(post.id, id));
  updateTag(CONTENT_TAG);
  redirect(`${back(type)}?status=trash&done=deleted`);
}

export async function bulkPosts(type: "post" | "page", formData: FormData) {
  await requireAdmin();
  const action = String(formData.get("action") || formData.get("action2") || "");
  const ids = formData.getAll("ids").map(Number).filter(Number.isInteger);
  const from = String(formData.get("from") ?? "");
  if (!ids.length || !action) redirect(`${back(type)}${from ? `?status=${from}` : ""}`);
  const where = and(inArray(post.id, ids), eq(post.type, type));
  if (action === "trash") await db.update(post).set({ status: "trash", updatedAt: new Date() }).where(where);
  else if (action === "restore" || action === "draft") await db.update(post).set({ status: "draft", updatedAt: new Date() }).where(where);
  else if (action === "delete") await db.delete(post).where(and(where, eq(post.status, "trash")));
  updateTag(CONTENT_TAG);
  redirect(`${back(type)}?${from ? `status=${from}&` : ""}done=${action}&n=${ids.length}`);
}

export async function quickDraft(formData: FormData) {
  const user = await requireAdmin();
  const title = String(formData.get("title") ?? "").trim();
  if (!title) redirect("/admin/");
  const content = String(formData.get("content") ?? "").trim();
  let slug = slugify(title);
  const taken = await db.select({ id: post.id }).from(post).where(eq(post.slug, slug));
  if (taken.length) slug = `${slug}-${Date.now().toString(36)}`;
  await db.insert(post).values({
    title,
    slug,
    type: "post",
    status: "draft",
    content: sanitizeContent(content ? content.split(/\n{2,}/).map((p) => `<p>${p.replace(/</g, "&lt;")}</p>`).join("") : ""),
    authorId: user.id,
  });
  redirect("/admin/?done=draft");
}

/* ---------- categories ---------- */

export async function addCategory(formData: FormData) {
  await requireAdmin();
  const name = String(formData.get("name") ?? "").trim();
  const slug = slugify(String(formData.get("slug") ?? "") || name);
  const description = String(formData.get("description") ?? "").trim() || null;
  if (!name || !slug) redirect("/admin/categories/?error=name");
  const exists = await db.select().from(category).where(eq(category.slug, slug));
  if (exists.length) redirect("/admin/categories/?error=exists");
  await db.insert(category).values({ name, slug, description });
  updateTag(CONTENT_TAG);
  redirect("/admin/categories/?done=added");
}

export async function deleteCategory(slug: string) {
  await requireAdmin();
  await db.delete(category).where(eq(category.slug, slug));
  updateTag(CONTENT_TAG);
  redirect("/admin/categories/?done=deleted");
}

/* ---------- comments ---------- */

const COMMENT_STATUSES = ["pending", "approved", "spam", "trash"] as const;
type CommentStatus = (typeof COMMENT_STATUSES)[number];

export async function setCommentStatus(id: number, status: CommentStatus, from: string) {
  await requireAdmin();
  await db.update(comment).set({ status }).where(eq(comment.id, id));
  updateTag(CONTENT_TAG);
  redirect(`/admin/comments/${from ? `?status=${from}` : ""}`);
}

export async function deleteComment(id: number, from: string) {
  await requireAdmin();
  await db.delete(comment).where(eq(comment.id, id));
  updateTag(CONTENT_TAG);
  redirect(`/admin/comments/${from ? `?status=${from}` : ""}`);
}

export async function bulkComments(formData: FormData) {
  await requireAdmin();
  const action = String(formData.get("action") ?? "");
  const from = String(formData.get("from") ?? "");
  const ids = formData.getAll("ids").map(Number).filter(Number.isInteger);
  if (ids.length) {
    if (action === "delete") await db.delete(comment).where(inArray(comment.id, ids));
    else if ((COMMENT_STATUSES as readonly string[]).includes(action)) {
      await db.update(comment).set({ status: action as CommentStatus }).where(inArray(comment.id, ids));
    }
    updateTag(CONTENT_TAG);
  }
  redirect(`/admin/comments/${from ? `?status=${from}` : ""}`);
}

/* ---------- media ---------- */

const IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
};
const MAX_UPLOAD = 4 * 1024 * 1024;

/** Checks the file's first bytes, so a renamed script can't be uploaded as an "image". */
function sniff(buf: Buffer): string | null {
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP") return "image/webp";
  if (buf.subarray(0, 4).toString("ascii") === "GIF8") return "image/gif";
  if (buf.subarray(4, 12).toString("ascii").startsWith("ftypavi")) return "image/avif";
  return null;
}

export async function uploadMedia(_prev: { error?: string } | null, formData: FormData) {
  await requireAdmin();
  const files = formData.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
  if (!files.length) return { error: "Choose at least one image." };
  for (const file of files) {
    if (file.size > MAX_UPLOAD) return { error: `${file.name} is larger than 4 MB.` };
    const buf = Buffer.from(await file.arrayBuffer());
    const mimeType = sniff(buf);
    if (!mimeType) return { error: `${file.name} isn't a JPEG, PNG, WebP, GIF or AVIF image.` };
    const base = slugify(file.name.replace(/\.[^.]+$/, "")) || "image";
    await db.insert(media).values({
      filename: `${base}.${IMAGE_TYPES[mimeType]}`,
      mimeType,
      size: buf.length,
      alt: String(formData.get("alt") ?? "").trim(),
      data: buf,
    });
  }
  redirect(`/admin/media/?done=uploaded&n=${files.length}`);
}

export async function updateMediaAlt(id: number, formData: FormData) {
  await requireAdmin();
  await db.update(media).set({ alt: String(formData.get("alt") ?? "").trim() }).where(eq(media.id, id));
  redirect(`/admin/media/?item=${id}&done=saved`);
}

export async function deleteMedia(id: number) {
  await requireAdmin();
  await db.delete(media).where(eq(media.id, id));
  redirect("/admin/media/?done=deleted");
}

/* ---------- settings, profile, session ---------- */

export async function saveSettingsAction(section: "general" | "discussion" | "seo", formData: FormData) {
  await requireAdmin();
  if (section === "seo") {
    const min = Math.round(Number(formData.get("seoMinScore")));
    await saveSettings({
      seoMinScore: Number.isFinite(min) ? Math.min(100, Math.max(0, min)) : 80,
      seoEnforce: formData.get("seoEnforce") === "1",
    });
  } else if (section === "discussion") {
    await saveSettings({ commentsOpen: formData.get("commentsOpen") === "1" });
  }
  updateTag(CONTENT_TAG);
  redirect(`/admin/settings/${section === "general" ? "" : `${section}/`}?done=saved`);
}

export async function saveProfile(formData: FormData) {
  const user = await requireAdmin();
  const name = String(formData.get("name") ?? "").trim().slice(0, 100);
  if (name) {
    await db.update(schema.user).set({ name, updatedAt: new Date() }).where(eq(schema.user.id, user.id));
  }
  redirect("/admin/profile/?done=saved");
}

export async function signOut() {
  await auth.api.signOut({ headers: await headers() });
  redirect("/sign-in/");
}
