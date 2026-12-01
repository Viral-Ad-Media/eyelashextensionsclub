import type { Metadata } from "next";
import Link from "next/link";
import { eq, sql } from "drizzle-orm";
import { Suspense } from "react";
import { db, schema } from "@/db";
import { requireAdmin } from "@/lib/session";
import { adminEmails } from "@/lib/auth";
import { emailConfigured } from "@/lib/email";
import { ROLES, ROLE_LABELS, type Role } from "@/lib/roles";
import { addMember, removeMember, setMemberRole } from "../actions";
import { Notice, PageHeader } from "../_ui/ui";

export const metadata: Metadata = { title: "Users" };

const DONE: Record<string, string> = {
  added: "User added. They can now create their account at /sign-in/.",
  role: "Role changed.",
  removed: "Access removed. They have been signed out.",
};
const ERRORS: Record<string, string> = {
  invalid: "Enter a valid email address and pick a role.",
  "env-admin": "That email is already an administrator through ADMIN_EMAILS.",
  self: "You can't change your own role or remove yourself.",
};

const ROLE_HELP: Record<Role, string> = {
  administrator: "Everything, including settings, users, menus and redirects.",
  editor: "Writes and publishes any post or page, manages categories, comments and media.",
  author: "Writes and publishes their own posts and uploads images.",
};

export default function UsersPage(props: PageProps<"/admin/users">) {
  return (
    <Suspense fallback={null}>
      <Users {...props} />
    </Suspense>
  );
}

type Row = { email: string; name: string | null; userId: string | null; role: Role; fromEnv: boolean; posts: number; registered: Date | null };

async function Users({ searchParams }: PageProps<"/admin/users">) {
  const me = await requireAdmin();
  const { done, error } = await searchParams;
  const envAdmins = adminEmails();
  const [accounts, members] = await Promise.all([
    db
      .select({
        id: schema.user.id,
        name: schema.user.name,
        email: schema.user.email,
        createdAt: schema.user.createdAt,
        posts: sql<number>`count(${schema.post.id})::int`,
      })
      .from(schema.user)
      .leftJoin(schema.post, eq(schema.post.authorId, schema.user.id))
      .groupBy(schema.user.id),
    db.select().from(schema.siteMember),
  ]);

  // One row per person with access: env admins, members (even before they sign up), and old accounts that lost access.
  const byEmail = new Map<string, Row>();
  for (const e of envAdmins) byEmail.set(e, { email: e, name: null, userId: null, role: "administrator", fromEnv: true, posts: 0, registered: null });
  for (const m of members) if (!byEmail.has(m.email)) byEmail.set(m.email, { email: m.email, name: null, userId: null, role: m.role, fromEnv: false, posts: 0, registered: null });
  const noAccess: typeof accounts = [];
  for (const a of accounts) {
    const r = byEmail.get(a.email.toLowerCase());
    if (r) Object.assign(r, { name: a.name, userId: a.id, posts: a.posts, registered: a.createdAt });
    else noAccess.push(a);
  }
  const order: Record<Role, number> = { administrator: 0, editor: 1, author: 2 };
  const rows = [...byEmail.values()].sort((a, b) => order[a.role] - order[b.role] || a.email.localeCompare(b.email));
  const counts = ROLES.map((r) => [r, rows.filter((x) => x.role === r).length] as const);

  return (
    <>
      <PageHeader title="Users" />
      {typeof done === "string" && DONE[done] && <Notice>{DONE[done]}</Notice>}
      {typeof error === "string" && ERRORS[error] && <Notice tone="error">{ERRORS[error]}</Notice>}
      <ul className="adm-subsubsub" style={{ display: "flex", gap: 8, listStyle: "none", padding: 0, margin: "0 0 10px", fontSize: 13 }}>
        <li>All <span style={{ color: "#646970" }}>({rows.length})</span></li>
        {counts.map(([r, n]) => n > 0 && <li key={r}>{ROLE_LABELS[r]}s <span style={{ color: "#646970" }}>({n})</span></li>)}
      </ul>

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
            {rows.map((u) => {
              const self = u.userId === me.id || u.email === me.email.toLowerCase();
              return (
                <tr key={u.email}>
                  <td>
                    <strong>{u.name ?? <span style={{ color: "#646970", fontWeight: 400 }}>Not signed up yet</span>}</strong>
                    {self && <span style={{ color: "#646970" }}> (you)</span>}
                    <div className="adm-row-actions">
                      {self && <span><Link href="/admin/profile/">Edit profile</Link></span>}
                      {!self && !u.fromEnv && (
                        <form style={{ display: "inline" }}>
                          <span className="trash"><button className="adm-link" style={{ color: "#b32d2e" }} formAction={removeMember.bind(null, u.email)}>Remove access</button></span>
                        </form>
                      )}
                    </div>
                  </td>
                  <td><a href={`mailto:${u.email}`}>{u.email}</a></td>
                  <td>
                    {u.fromEnv || self ? (
                      <>
                        {ROLE_LABELS[u.role]}
                        {u.fromEnv && <div style={{ color: "#646970", fontSize: 12 }}>Set in ADMIN_EMAILS on the host</div>}
                      </>
                    ) : (
                      <form action={setMemberRole.bind(null, u.email)} style={{ display: "flex", gap: 4 }}>
                        <label className="sr-only" htmlFor={`role-${u.email}`}>Role for {u.email}</label>
                        <select id={`role-${u.email}`} name="role" defaultValue={u.role}>
                          {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                        </select>
                        <button className="adm-btn adm-btn-small">Change</button>
                      </form>
                    )}
                  </td>
                  <td className="col-hide">{u.posts}</td>
                  <td className="col-hide">{u.registered ? u.registered.toISOString().slice(0, 10) : "—"}</td>
                </tr>
              );
            })}
            {noAccess.map((a) => (
              <tr key={a.id}>
                <td><strong>{a.name}</strong></td>
                <td>{a.email}</td>
                <td style={{ color: "#b32d2e" }}>No access</td>
                <td className="col-hide">{a.posts}</td>
                <td className="col-hide">{a.createdAt.toISOString().slice(0, 10)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 style={{ fontSize: 20, fontWeight: 400, margin: "28px 0 8px" }}>Add New User</h2>
      <p style={{ maxWidth: 680, color: "#50575e", marginTop: 0 }}>
        Only people listed here can create an account, which keeps hidden admin accounts (like the ones on the old hacked site) out.
        After you add someone, send them to <Link href="/sign-in/">/sign-in/</Link> to choose their password
        {emailConfigured() ? "." : ". Tell them yourself: this site doesn't send email yet."}
      </p>
      <form action={addMember} style={{ maxWidth: 680 }}>
        <table className="adm-form-table" role="presentation">
          <tbody>
            <tr>
              <th scope="row"><label htmlFor="new-email">Email (required)</label></th>
              <td><input id="new-email" name="email" type="email" required style={{ width: "100%", maxWidth: 340 }} /></td>
            </tr>
            <tr>
              <th scope="row"><label htmlFor="new-role">Role</label></th>
              <td>
                <select id="new-role" name="role" defaultValue="author">
                  {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                </select>
                <ul style={{ margin: "8px 0 0", paddingLeft: 18, color: "#646970", fontSize: 13 }}>
                  {ROLES.map((r) => <li key={r}><strong>{ROLE_LABELS[r]}:</strong> {ROLE_HELP[r]}</li>)}
                </ul>
              </td>
            </tr>
          </tbody>
        </table>
        <p><button className="adm-btn adm-btn-primary">Add New User</button></p>
      </form>
    </>
  );
}
