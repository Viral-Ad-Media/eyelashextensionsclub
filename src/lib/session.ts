import "server-only";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import { auth, adminEmails } from "./auth";
import { can, type Cap, type Role } from "./roles";
import { isMissingTable } from "./posts";

export type SessionUser = { id: string; name: string; email: string; role: Role };

/** The role an email has on this site, or null when it has no access. */
export async function roleFor(email: string): Promise<Role | null> {
  const e = email.toLowerCase();
  if (adminEmails().includes(e)) return "administrator";
  try {
    const [m] = await db.select({ role: schema.siteMember.role }).from(schema.siteMember).where(eq(schema.siteMember.email, e));
    return m?.role ?? null;
  } catch (err) {
    if (isMissingTable(err)) return null;
    throw err;
  }
}

/**
 * Returns the signed-in user when their role has `cap`. Without a session it redirects to
 * /sign-in; with a session but without the capability it shows the "not allowed" page.
 * Call inside a Suspense boundary.
 */
export async function requireCap(cap: Cap = "read"): Promise<SessionUser> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in/");
  const role = await roleFor(session.user.email);
  if (!role) redirect("/sign-in/?error=not-allowed");
  if (!can(role, cap)) redirect("/admin/?error=cap");
  return { id: session.user.id, name: session.user.name, email: session.user.email, role };
}

/** Administrators only. */
export function requireAdmin() {
  return requireCap("manage_options");
}

/** Authors can only touch their own posts; editors and administrators can touch any. */
export function canEditPost(user: SessionUser, p: { authorId: string | null; type: string }) {
  if (p.type === "page") return can(user.role, "edit_pages");
  return can(user.role, "edit_others_posts") || p.authorId === user.id;
}
