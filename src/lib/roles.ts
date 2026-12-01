/**
 * WordPress-style roles. Pure TypeScript so client components (the sidebar) can use it too.
 *
 * - Administrator: everything, including settings, users, menus and redirects.
 * - Editor: all posts and pages (anyone's), categories, comments and media.
 * - Author: writes, publishes and edits their own posts and uploads images. No pages.
 */
export const ROLES = ["administrator", "editor", "author"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  administrator: "Administrator",
  editor: "Editor",
  author: "Author",
};

export type Cap =
  | "read"
  | "edit_posts"
  | "upload_files"
  | "edit_others_posts"
  | "edit_pages"
  | "manage_categories"
  | "moderate_comments"
  | "delete_media"
  | "manage_options";

const CAPS: Record<Role, Cap[]> = {
  author: ["read", "edit_posts", "upload_files"],
  editor: ["read", "edit_posts", "upload_files", "edit_others_posts", "edit_pages", "manage_categories", "moderate_comments", "delete_media"],
  administrator: [
    "read", "edit_posts", "upload_files", "edit_others_posts", "edit_pages", "manage_categories", "moderate_comments", "delete_media",
    "manage_options",
  ],
};

export function can(role: Role, cap: Cap): boolean {
  return CAPS[role].includes(cap);
}

export function isRole(v: unknown): v is Role {
  return typeof v === "string" && (ROLES as readonly string[]).includes(v);
}
