import type { Metadata } from "next";
import Link from "next/link";
import { desc } from "drizzle-orm";
import { Suspense } from "react";
import { db, schema } from "@/db";
import { requireAdmin } from "@/lib/session";
import { deleteRedirect, saveRedirect } from "../../actions";
import { Notice, PageHeader } from "../../_ui/ui";

export const metadata: Metadata = { title: "Redirects" };

const ERRORS: Record<string, string> = {
  invalid: "Enter a valid old path (like /old-post/) and a new path or https:// URL.",
  loop: "The old and new URLs are the same.",
  reserved: "The home page, /admin/ and /api/ can't be redirected.",
};

export default function RedirectsPage(props: PageProps<"/admin/seo/redirects">) {
  return (
    <Suspense fallback={null}>
      <Redirects {...props} />
    </Suspense>
  );
}

async function Redirects({ searchParams }: PageProps<"/admin/seo/redirects">) {
  await requireAdmin();
  const { done, error } = await searchParams;
  const rows = await db.select().from(schema.redirect).orderBy(desc(schema.redirect.createdAt));
  return (
    <>
      <PageHeader title="Redirections" />
      {done === "saved" && <Notice>Redirect saved.</Notice>}
      {done === "deleted" && <Notice>Redirect deleted.</Notice>}
      {typeof error === "string" && ERRORS[error] && <Notice tone="error">{ERRORS[error]}</Notice>}
      <p style={{ maxWidth: 760, color: "#50575e" }}>
        Send visitors and search engines from an old URL to a new one. When you change the URL of a published post, a redirect from the old URL is
        added here automatically. Redirects apply to single-level paths like <code>/old-post/</code> that no longer exist on the site.
      </p>
      <form action={saveRedirect} className="adm-postbox" style={{ padding: 12, display: "flex", flexWrap: "wrap", gap: 10, alignItems: "flex-end" }}>
        <label>
          Old URL
          <input type="text" name="source" required placeholder="/old-post/" style={{ display: "block", width: 260, marginTop: 3 }} />
        </label>
        <label>
          New URL
          <input type="text" name="destination" required placeholder="/new-post/ or https://…" style={{ display: "block", width: 300, marginTop: 3 }} />
        </label>
        <label>
          Type
          <select name="type" defaultValue="301" style={{ display: "block", marginTop: 3 }}>
            <option value="301">301 Permanent</option>
            <option value="302">302 Temporary</option>
          </select>
        </label>
        <button className="adm-btn adm-btn-primary">Add Redirect</button>
      </form>
      <div style={{ overflowX: "auto" }}>
        <table className="adm-table">
          <thead>
            <tr>
              <th scope="col">From</th>
              <th scope="col">To</th>
              <th scope="col">Type</th>
              <th scope="col" className="col-hide">Created</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>
                  <code>{r.source}</code>
                  <form className="adm-row-actions">
                    <span><Link href={r.source} target="_blank">Test</Link></span>
                    <span className="trash"><button className="adm-link" style={{ color: "#b32d2e" }} formAction={deleteRedirect.bind(null, r.id)}>Delete</button></span>
                  </form>
                </td>
                <td><code>{r.destination}</code></td>
                <td>{r.permanent ? "301" : "302"}</td>
                <td className="col-hide">{r.createdAt.toISOString().slice(0, 10)}</td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={4} style={{ padding: 12 }}>No redirects yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
