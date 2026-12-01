"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { and, desc, eq, inArray, ne } from "drizzle-orm";
import { headers } from "next/headers";
import { db, schema } from "@/db";
import { auth } from "@/lib/auth";
import { canEditPost, requireAdmin, requireCap, type SessionUser } from "@/lib/session";
import { adminEmails } from "@/lib/auth";
import { can, isRole } from "@/lib/roles";
import { CONTENT_TAG } from "@/lib/posts";
import { sanitizeContent, slugify } from "@/lib/sanitize";
import { analyzeSeo, parseKeywords } from "@/lib/seo/analyze";
import { getSettings, saveSettings } from "@/lib/settings";
import { site } from "@/lib/site";
import { otherPrimaryKeywords } from "@/lib/admin-data";
import { normalizePath } from "@/lib/redirects";
import { cleanMenus, getMenus, saveMenus, type Menus } from "@/lib/menus";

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
  const user = await requireCap("edit_posts");
  let parsed;
  try {
    parsed = readForm(formData);
  } catch (e) {
    return { error: (e as Error).message };
  }
  const { values, categories } = parsed;
  if (values.type === "page" && !can(user.role, "edit_pages")) return { error: "Your role can't create or edit pages." };
  if (id) {
    const [existing] = await db.select({ authorId: post.authorId, type: post.type }).from(post).where(eq(post.id, id));
    if (!existing) return { error: "This post no longer exists." };
    if (!canEditPost(user, existing)) return { error: "You can only edit your own posts." };
  }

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
    const [before] = await db.select({ slug: post.slug, status: post.status }).from(post).where(eq(post.id, postId));
    await db.update(post).set(values).where(eq(post.id, postId));
    // Renaming a live post's URL keeps the old link working, like WordPress does.
    if (before && before.status === "published" && before.slug !== values.slug) {
      await addAutoRedirect(`/${before.slug}/`, `/${values.slug}/`);
    }
  } else {
    const [row] = await db.insert(post).values({ ...values, authorId: user.id }).returning({ id: post.id });
    postId = row.id;
  }
  await setCategories(postId, values.type === "post" ? categories : []);
  await recordRevision(postId, values, user.id);
  updateTag(CONTENT_TAG);
  redirect(`/admin/posts/${postId}/?saved=${values.status === "published" ? "published" : "draft"}${values.type === "page" ? "&type=page" : ""}`);
}

/* ---------- redirects ---------- */

async function addAutoRedirect(source: string, destination: string) {
  const { redirect: r } = schema;
  // Never redirect the new URL itself, and point older redirects straight at the new URL.
  await db.delete(r).where(eq(r.source, destination));
  await db.update(r).set({ destination }).where(eq(r.destination, source));
  await db
    .insert(r)
    .values({ source, destination, permanent: true })
    .onConflictDoUpdate({ target: r.source, set: { destination, permanent: true } });
}

export async function saveRedirect(formData: FormData) {
  await requireAdmin();
  const source = normalizePath(String(formData.get("source") ?? ""));
  const rawDest = String(formData.get("destination") ?? "").trim();
  const destination = /^https:\/\//i.test(rawDest) ? rawDest : normalizePath(rawDest);
  const permanent = formData.get("type") !== "302";
  if (!source || !destination) redirect("/admin/seo/redirects/?error=invalid");
  if (source === destination) redirect("/admin/seo/redirects/?error=loop");
  if (source.startsWith("/admin/") || source.startsWith("/api/") || source === "/") redirect("/admin/seo/redirects/?error=reserved");
  await db
    .insert(schema.redirect)
    .values({ source, destination, permanent })
    .onConflictDoUpdate({ target: schema.redirect.source, set: { destination, permanent } });
  updateTag(CONTENT_TAG);
  redirect("/admin/seo/redirects/?done=saved");
}

export async function deleteRedirect(id: number) {
  await requireAdmin();
  await db.delete(schema.redirect).where(eq(schema.redirect.id, id));
  updateTag(CONTENT_TAG);
  redirect("/admin/seo/redirects/?done=deleted");
}

/* ---------- revisions and autosave ---------- */

const KEEP_REVISIONS = 25;

type RevisionFields = {
  title: string;
  excerpt: string | null;
  content: string;
  seoTitle: string | null;
  seoDescription: string | null;
  focusKeyword: string | null;
};

/** Stores the version just saved, drops any autosave, and keeps the newest 25 revisions. */
async function recordRevision(postId: number, v: RevisionFields, authorId: string) {
  const { postRevision } = schema;
  await db.delete(postRevision).where(and(eq(postRevision.postId, postId), eq(postRevision.kind, "autosave")));
  const [last] = await db
    .select()
    .from(postRevision)
    .where(eq(postRevision.postId, postId))
    .orderBy(desc(postRevision.createdAt))
    .limit(1);
  const same =
    last &&
    last.title === v.title &&
    last.content === v.content &&
    last.excerpt === v.excerpt &&
    last.seoTitle === v.seoTitle &&
    last.seoDescription === v.seoDescription &&
    last.focusKeyword === v.focusKeyword;
  if (!same) {
    await db.insert(postRevision).values({
      postId,
      kind: "revision",
      title: v.title,
      excerpt: v.excerpt,
      content: v.content,
      seoTitle: v.seoTitle,
      seoDescription: v.seoDescription,
      focusKeyword: v.focusKeyword,
      authorId,
    });
  }
  const old = await db
    .select({ id: postRevision.id })
    .from(postRevision)
    .where(eq(postRevision.postId, postId))
    .orderBy(desc(postRevision.createdAt))
    .offset(KEEP_REVISIONS);
  if (old.length) await db.delete(postRevision).where(inArray(postRevision.id, old.map((o) => o.id)));
}

/** Called by the editor every minute while there are unsaved changes. Never touches the live post. */
export async function autosavePost(
  id: number,
  data: { title: string; excerpt: string; content: string; seoTitle: string; seoDescription: string; focusKeyword: string },
): Promise<{ savedAt: string } | { error: string }> {
  const user = await requireCap("edit_posts");
  const { postRevision } = schema;
  const [exists] = await db.select({ authorId: post.authorId, type: post.type }).from(post).where(eq(post.id, id));
  if (!exists) return { error: "Post not found." };
  if (!canEditPost(user, exists)) return { error: "You can only edit your own posts." };
  await db.delete(postRevision).where(and(eq(postRevision.postId, id), eq(postRevision.kind, "autosave")));
  const [row] = await db
    .insert(postRevision)
    .values({
      postId: id,
      kind: "autosave",
      title: String(data.title ?? "").slice(0, 500) || "(no title)",
      excerpt: String(data.excerpt ?? "") || null,
      content: sanitizeContent(String(data.content ?? "")),
      seoTitle: String(data.seoTitle ?? "") || null,
      seoDescription: String(data.seoDescription ?? "") || null,
      focusKeyword: parseKeywords(String(data.focusKeyword ?? "")).slice(0, 5).join(", ") || null,
      authorId: user.id,
    })
    .returning({ createdAt: postRevision.createdAt });
  return { savedAt: row.createdAt.toISOString() };
}

/* ---------- list actions (trash, restore, delete, bulk) ---------- */

function back(type: string) {
  return type === "page" ? "/admin/pages/" : "/admin/posts/";
}

/** The post's type, after checking the signed-in user may change it. */
async function typeOf(id: number, user: SessionUser) {
  const [row] = await db.select({ type: post.type, authorId: post.authorId }).from(post).where(eq(post.id, id));
  if (!row) redirect("/admin/posts/");
  if (!canEditPost(user, row)) redirect(`${back(row.type)}?error=not-yours`);
  return row.type;
}

export async function trashPost(id: number) {
  const user = await requireCap("edit_posts");
  const type = await typeOf(id, user);
  await db.update(post).set({ status: "trash", updatedAt: new Date() }).where(eq(post.id, id));
  updateTag(CONTENT_TAG);
  redirect(`${back(type)}?done=trashed`);
}

export async function restorePost(id: number) {
  const user = await requireCap("edit_posts");
  const type = await typeOf(id, user);
  await db.update(post).set({ status: "draft", updatedAt: new Date() }).where(eq(post.id, id));
  updateTag(CONTENT_TAG);
  redirect(`${back(type)}?status=trash&done=restored`);
}

export async function deletePost(id: number) {
  const user = await requireCap("edit_posts");
  const type = await typeOf(id, user);
  await db.delete(post).where(eq(post.id, id));
  updateTag(CONTENT_TAG);
  redirect(`${back(type)}?status=trash&done=deleted`);
}

export async function bulkPosts(type: "post" | "page", formData: FormData) {
  const user = await requireCap(type === "page" ? "edit_pages" : "edit_posts");
  const action = String(formData.get("action") || formData.get("action2") || "");
  const ids = formData.getAll("ids").map(Number).filter(Number.isInteger);
  const from = String(formData.get("from") ?? "");
  if (!ids.length || !action) redirect(`${back(type)}${from ? `?status=${from}` : ""}`);
  // Authors can only bulk-edit their own posts; anything else in the selection is skipped.
  const where = can(user.role, "edit_others_posts")
    ? and(inArray(post.id, ids), eq(post.type, type))
    : and(inArray(post.id, ids), eq(post.type, type), eq(post.authorId, user.id));
  if (action === "addcat" || action === "removecat") {
    const slug = String(formData.get("bulkcat") ?? "");
    const [cat] = slug ? await db.select({ slug: category.slug }).from(category).where(eq(category.slug, slug)) : [];
    if (!cat || type !== "post") redirect(`${back(type)}?error=pick-category`);
    const allowed = (await db.select({ id: post.id }).from(post).where(where)).map((r) => r.id);
    if (allowed.length) {
      if (action === "addcat") {
        await db.insert(postCategory).values(allowed.map((postId) => ({ postId, categorySlug: cat.slug }))).onConflictDoNothing();
      } else {
        await db.delete(postCategory).where(and(inArray(postCategory.postId, allowed), eq(postCategory.categorySlug, cat.slug)));
      }
    }
    updateTag(CONTENT_TAG);
    redirect(`${back(type)}?${from ? `status=${from}&` : ""}done=${action}&n=${allowed.length}`);
  }
  if (action === "trash") await db.update(post).set({ status: "trash", updatedAt: new Date() }).where(where);
  else if (action === "restore" || action === "draft") await db.update(post).set({ status: "draft", updatedAt: new Date() }).where(where);
  else if (action === "delete") await db.delete(post).where(and(where, eq(post.status, "trash")));
  updateTag(CONTENT_TAG);
  redirect(`${back(type)}?${from ? `status=${from}&` : ""}done=${action}&n=${ids.length}`);
}

export async function quickDraft(formData: FormData) {
  const user = await requireCap("edit_posts");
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
  await requireCap("manage_categories");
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
  await requireCap("manage_categories");
  await db.delete(category).where(eq(category.slug, slug));
  updateTag(CONTENT_TAG);
  redirect("/admin/categories/?done=deleted");
}

/* ---------- comments ---------- */

const COMMENT_STATUSES = ["pending", "approved", "spam", "trash"] as const;
type CommentStatus = (typeof COMMENT_STATUSES)[number];

export async function setCommentStatus(id: number, status: CommentStatus, from: string) {
  await requireCap("moderate_comments");
  await db.update(comment).set({ status }).where(eq(comment.id, id));
  updateTag(CONTENT_TAG);
  redirect(`/admin/comments/${from ? `?status=${from}` : ""}`);
}

export async function deleteComment(id: number, from: string) {
  await requireCap("moderate_comments");
  await db.delete(comment).where(eq(comment.id, id));
  updateTag(CONTENT_TAG);
  redirect(`/admin/comments/${from ? `?status=${from}` : ""}`);
}

export async function bulkComments(formData: FormData) {
  await requireCap("moderate_comments");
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

/**
 * Stores one image. The upload screen and the image editor call this once per file, after the
 * browser has scaled big photos down (see _ui/image-tools.ts), so each request stays under the
 * 4 MB body limit no matter how many files are picked.
 */
export async function uploadOne(formData: FormData): Promise<{ id: number } | { error: string }> {
  await requireCap("upload_files");
  const file = formData.get("file");
  if (!(file instanceof File) || !file.size) return { error: "Choose an image." };
  if (file.size > MAX_UPLOAD) return { error: `${file.name} is still larger than 4 MB after resizing.` };
  const buf = Buffer.from(await file.arrayBuffer());
  const mimeType = sniff(buf);
  if (!mimeType) return { error: `${file.name} isn't a JPEG, PNG, WebP, GIF or AVIF image.` };
  const base = slugify(String(formData.get("name") || file.name).replace(/\.[^.]+$/, "")) || "image";
  const [row] = await db
    .insert(media)
    .values({
      filename: `${base}.${IMAGE_TYPES[mimeType]}`,
      mimeType,
      size: buf.length,
      alt: String(formData.get("alt") ?? "").trim().slice(0, 300),
      data: buf,
    })
    .returning({ id: media.id });
  return { id: row.id };
}

export async function updateMediaAlt(id: number, formData: FormData) {
  await requireCap("upload_files");
  await db.update(media).set({ alt: String(formData.get("alt") ?? "").trim() }).where(eq(media.id, id));
  redirect(`/admin/media/?item=${id}&done=saved`);
}

export async function deleteMedia(id: number) {
  await requireCap("delete_media");
  await db.delete(media).where(eq(media.id, id));
  redirect("/admin/media/?done=deleted");
}

/* ---------- appearance: menus and footer widgets ---------- */

export async function saveMenusAction(section: "menus" | "widgets", formData: FormData) {
  await requireAdmin();
  const current = await getMenus();
  let next: Menus = current;
  if (section === "menus") {
    try {
      const parsed = JSON.parse(String(formData.get("menus") ?? "{}"));
      next = cleanMenus({ ...current, header: parsed.header, footerColumns: parsed.footerColumns });
    } catch {
      redirect("/admin/appearance/menus/?error=1");
    }
  } else {
    next = cleanMenus({ ...current, footerAbout: String(formData.get("footerAbout") ?? ""), footerNote: String(formData.get("footerNote") ?? "") });
  }
  await saveMenus(next);
  updateTag(CONTENT_TAG);
  redirect(`/admin/appearance/${section}/?done=saved`);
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
  const user = await requireCap("read");
  const name = String(formData.get("name") ?? "").trim().slice(0, 100);
  if (name) {
    await db.update(schema.user).set({ name, updatedAt: new Date() }).where(eq(schema.user.id, user.id));
  }
  redirect("/admin/profile/?done=saved");
}

/* ---------- users ---------- */

/** Lets a new person sign up with the given role (Users > Add New User). */
export async function addMember(formData: FormData) {
  await requireAdmin();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const role = formData.get("role");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200 || !isRole(role)) redirect("/admin/users/?error=invalid");
  if (adminEmails().includes(email)) redirect("/admin/users/?error=env-admin");
  await db
    .insert(schema.siteMember)
    .values({ email, role })
    .onConflictDoUpdate({ target: schema.siteMember.email, set: { role } });
  redirect("/admin/users/?done=added");
}

export async function setMemberRole(email: string, formData: FormData) {
  const me = await requireAdmin();
  const role = formData.get("role");
  if (!isRole(role)) redirect("/admin/users/?error=invalid");
  if (email.toLowerCase() === me.email.toLowerCase()) redirect("/admin/users/?error=self");
  await db.update(schema.siteMember).set({ role }).where(eq(schema.siteMember.email, email.toLowerCase()));
  redirect("/admin/users/?done=role");
}

/** Takes away access and signs the person out everywhere. Their posts stay. */
export async function removeMember(email: string) {
  const me = await requireAdmin();
  const e = email.toLowerCase();
  if (e === me.email.toLowerCase()) redirect("/admin/users/?error=self");
  await db.delete(schema.siteMember).where(eq(schema.siteMember.email, e));
  const [u] = await db.select({ id: schema.user.id }).from(schema.user).where(eq(schema.user.email, e));
  if (u) await db.delete(schema.session).where(eq(schema.session.userId, u.id));
  redirect("/admin/users/?done=removed");
}

export async function signOut() {
  await auth.api.signOut({ headers: await headers() });
  redirect("/sign-in/");
}

/* ---------- tools: import ---------- */

export type ImportResult = { created: number; updated: number; skipped: string[] };

/**
 * Tools > Import. The browser parses the WordPress export file (lib/wxr.ts) and sends the posts
 * here in small batches, so files of any size stay under the request limit. Everything is
 * validated and sanitized again here, since it comes from the browser.
 */
export async function importBatch(
  items: unknown[],
  cats: unknown[],
  opts: { existing: "skip" | "overwrite"; drafts: boolean },
): Promise<ImportResult> {
  const user = await requireAdmin();
  const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
  const result: ImportResult = { created: 0, updated: 0, skipped: [] };
  if (!Array.isArray(items) || items.length > 25 || !Array.isArray(cats) || cats.length > 500) {
    result.skipped.push("Invalid batch.");
    return result;
  }

  for (const c of cats as Record<string, unknown>[]) {
    const slug = slugify(str(c?.slug, 200));
    const name = str(c?.name, 200).trim();
    if (!slug || !name) continue;
    await db.insert(category).values({ slug, name, description: str(c?.description, 1000) || null }).onConflictDoNothing();
  }
  const known = new Set((await db.select({ slug: category.slug }).from(category)).map((c) => c.slug));

  for (const raw of items as Record<string, unknown>[]) {
    const title = str(raw?.title, 500).trim() || "(no title)";
    const type = raw?.type === "page" ? "page" : "post";
    const slug = slugify(str(raw?.slug, 200) || title);
    if (!slug) {
      result.skipped.push(`${title}: no usable URL slug.`);
      continue;
    }
    const wanted = raw?.status === "trash" ? "trash" : raw?.status === "published" && !opts.drafts ? "published" : "draft";
    const date = new Date(str(raw?.date, 40));
    const values = {
      title,
      slug,
      type: type as "post" | "page",
      status: wanted as "published" | "draft" | "trash",
      content: sanitizeContent(str(raw?.content, 500_000)),
      excerpt: str(raw?.excerpt, 2000).trim() || null,
      seoTitle: str(raw?.seoTitle, 300).trim() || null,
      seoDescription: str(raw?.seoDescription, 500).trim() || null,
      focusKeyword: parseKeywords(str(raw?.focusKeyword, 300)).slice(0, 5).join(", ") || null,
      coverImage: /^(https?:\/\/|\/)/.test(str(raw?.coverImage, 1000)) ? str(raw?.coverImage, 1000) : null,
      coverImageAlt: str(raw?.coverImageAlt, 300).trim() || null,
      publishedAt: Number.isNaN(date.getTime()) ? new Date() : date,
      updatedAt: new Date(),
    };
    const [existing] = await db.select({ id: post.id }).from(post).where(eq(post.slug, slug));
    let postId: number;
    if (existing) {
      if (opts.existing !== "overwrite") {
        result.skipped.push(`${title}: /${slug}/ already exists.`);
        continue;
      }
      await db.update(post).set(values).where(eq(post.id, existing.id));
      postId = existing.id;
      result.updated++;
    } else {
      const [row] = await db.insert(post).values({ ...values, authorId: user.id }).returning({ id: post.id });
      postId = row.id;
      result.created++;
    }
    const itemCats = Array.isArray(raw?.categories) ? (raw.categories as unknown[]).map((c) => slugify(str(c, 200))).filter((c) => known.has(c)) : [];
    if (type === "post") await setCategories(postId, [...new Set(itemCats)]);
  }
  updateTag(CONTENT_TAG);
  return result;
}
