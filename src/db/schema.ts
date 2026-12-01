import {
  customType,
  pgTable,
  text,
  timestamp,
  boolean,
  integer,
  primaryKey,
  index,
} from "drizzle-orm/pg-core";

/* ---------- Better Auth tables ---------- */

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const session = pgTable("session", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expires_at").notNull(),
  token: text("token").notNull().unique(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
});

export const account = pgTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at"),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

/* ---------- Site content ---------- */

export const category = pgTable("category", {
  slug: text("slug").primaryKey(),
  name: text("name").notNull(),
  description: text("description"),
});

export const post = pgTable(
  "post",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    slug: text("slug").notNull().unique(),
    /** "post" shows in the blog, "page" is a standalone page like /faq/ */
    type: text("type", { enum: ["post", "page"] }).notNull().default("post"),
    /** "trash" keeps a post out of the site until it is restored or deleted for good. */
    status: text("status", { enum: ["draft", "published", "trash"] })
      .notNull()
      .default("draft"),
    title: text("title").notNull(),
    excerpt: text("excerpt"),
    /** Sanitized HTML. Always written through lib/sanitize.ts. */
    content: text("content").notNull().default(""),
    coverImage: text("cover_image"),
    seoTitle: text("seo_title"),
    seoDescription: text("seo_description"),
    /** Comma-separated focus keywords; the first one is the primary keyword. */
    focusKeyword: text("focus_keyword"),
    coverImageAlt: text("cover_image_alt"),
    /** Show a table of contents built from the post's headings. */
    showToc: boolean("show_toc").notNull().default(true),
    authorId: text("author_id").references(() => user.id, { onDelete: "set null" }),
    publishedAt: timestamp("published_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [index("post_type_status_idx").on(t.type, t.status)],
);

export const postCategory = pgTable(
  "post_category",
  {
    postId: integer("post_id")
      .notNull()
      .references(() => post.id, { onDelete: "cascade" }),
    categorySlug: text("category_slug")
      .notNull()
      .references(() => category.slug, { onDelete: "cascade", onUpdate: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.postId, t.categorySlug] })],
);

/** Saved versions of a post. "autosave" rows (one per post) hold unsaved work from the editor. */
export const postRevision = pgTable(
  "post_revision",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    postId: integer("post_id")
      .notNull()
      .references(() => post.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ["revision", "autosave"] }).notNull().default("revision"),
    title: text("title").notNull(),
    excerpt: text("excerpt"),
    content: text("content").notNull(),
    seoTitle: text("seo_title"),
    seoDescription: text("seo_description"),
    focusKeyword: text("focus_keyword"),
    authorId: text("author_id").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("post_revision_post_idx").on(t.postId, t.kind, t.createdAt)],
);

export const comment = pgTable(
  "comment",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    postId: integer("post_id")
      .notNull()
      .references(() => post.id, { onDelete: "cascade" }),
    authorName: text("author_name").notNull(),
    authorEmail: text("author_email").notNull(),
    content: text("content").notNull(),
    status: text("status", { enum: ["pending", "approved", "spam", "trash"] })
      .notNull()
      .default("pending"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("comment_post_status_idx").on(t.postId, t.status)],
);

/**
 * Binary column. Written as Postgres hex text ("\\x…") so it works the same over the Neon
 * HTTP driver and node-postgres; read back from either a Buffer or that hex text.
 */
const bytea = customType<{ data: Buffer; driverData: Buffer | string }>({
  dataType: () => "bytea",
  toDriver: (buf) => `\\x${buf.toString("hex")}`,
  fromDriver: (v) =>
    typeof v === "string" ? Buffer.from(v.startsWith("\\x") ? v.slice(2) : v, "hex") : Buffer.from(v),
});

/** Images uploaded in the admin. Stored in Postgres and served from /media-file/<id>/<name>. */
export const media = pgTable("media", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  filename: text("filename").notNull(),
  mimeType: text("mime_type").notNull(),
  size: integer("size").notNull(),
  alt: text("alt").notNull().default(""),
  data: bytea("data").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

/** Old URL -> new URL, managed in SEO > Redirects. Paths are stored as "/old-slug/". */
export const redirect = pgTable("redirect", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  source: text("source").notNull().unique(),
  destination: text("destination").notNull(),
  permanent: boolean("permanent").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

/** Admin settings (key/value), e.g. the minimum SEO score a post needs before it can be published. */
export const setting = pgTable("setting", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

/**
 * People an administrator has let in from the Users screen, with their role.
 * Emails in ADMIN_EMAILS are always administrators and don't need a row here.
 */
export const siteMember = pgTable("site_member", {
  email: text("email").primaryKey(),
  role: text("role", { enum: ["administrator", "editor", "author"] }).notNull().default("author"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type Post = typeof post.$inferSelect;
export type Comment = typeof comment.$inferSelect;
export type PostRevision = typeof postRevision.$inferSelect;
export type Category = typeof category.$inferSelect;
