import type { Metadata } from "next";
import Link from "next/link";
import { eq, sql } from "drizzle-orm";
import { Suspense } from "react";
import { db, schema } from "@/db";
import { requireAdmin } from "@/lib/session";
import { adminEmails } from "@/lib/auth";
import { PageHeader } from "../_ui/ui";

export const metadata: Metadata = { title: "Users" };

export default function UsersPage() {
  return (
    <Suspense fallback={null}>
      <Users />
    </Suspense>
  );
}

async function Users() {
  const me = await requireAdmin();
  const allowed = adminEmails();
  const rows = await db
    .select({
      id: schema.user.id,
      name: schema.user.name,
      email: schema.user.email,
      createdAt: schema.user.createdAt,
      posts: sql<number>`count(${schema.post.id})::int`,
    })
    .from(schema.user)
    .leftJoin(schema.post, eq(schema.post.authorId, schema.user.id))
    .groupBy(schema.user.id)
    .orderBy(schema.user.createdAt);

  return (
    <>
      <PageHeader title="Users" />
      <div className="adm-notice adm-notice-info">
        <p>
          To add a user, put their email in the <code>ADMIN_EMAILS</code> environment variable on your host and redeploy.
          They can then create an account at <Link href="/sign-in/">/sign-in/</Link>. Nobody else can register, which keeps
          hidden admin accounts (like the ones on the old hacked site) out.
        </p>
      </div>
      <div style={{ overflowX: "auto" }}>
        <table className="adm-table">
          <thead>
            <tr>
              <th scope="col">Username</th>
              <th scope="col">Email</th>
              <th scope="col">Role</th>
              <th scope="col" className="col-hide">Posts</th>
              <th scope="col" className="col-hide">Registered</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((u) => (
              <tr key={u.id}>
                <td>
                  <strong>{u.name}</strong>
                  {u.id === me.id && <span style={{ color: "#646970" }}> (you)</span>}
                  {u.id === me.id && <div className="adm-row-actions"><span><Link href="/admin/profile/">Edit</Link></span></div>}
                </td>
                <td><a href={`mailto:${u.email}`}>{u.email}</a></td>
                <td>{allowed.includes(u.email.toLowerCase()) ? "Administrator" : <span style={{ color: "#b32d2e" }}>No access (removed from ADMIN_EMAILS)</span>}</td>
                <td className="col-hide">{u.posts}</td>
                <td className="col-hide">{u.createdAt.toISOString().slice(0, 10)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
