import type { Metadata } from "next";
import Link from "next/link";
import { eq, ne, and } from "drizzle-orm";
import { Suspense } from "react";
import { db, schema } from "@/db";
import { requireCap } from "@/lib/session";
import { allPrimaryKeywords, scoreAll } from "@/lib/admin-data";
import { getSettings } from "@/lib/settings";
import { PageHeader, ScoreBadge } from "../_ui/ui";

export const metadata: Metadata = { title: "SEO Report" };

export default function SeoReportPage() {
  return (
    <Suspense fallback={null}>
      <Report />
    </Suspense>
  );
}

async function Report() {
  await requireCap("edit_others_posts");
  const settings = await getSettings();
  const rows = await db
    .select()
    .from(schema.post)
    .where(and(eq(schema.post.type, "post"), ne(schema.post.status, "trash")));
  const scores = scoreAll(rows, await allPrimaryKeywords());
  const list = rows
    .map((r) => ({ ...r, seo: scores.get(r.id)! }))
    .sort((a, b) => a.seo.score - b.seo.score);
  const below = list.filter((r) => r.seo.score < settings.seoMinScore);

  return (
    <>
      <PageHeader title="SEO Report" />
      <p style={{ maxWidth: 760 }}>
        Every blog post scored against the same checks as the editor. {below.length} of {list.length} posts are under the
        publishing minimum of <strong>{settings.seoMinScore}</strong>. Posts that are already live stay live, but they can only be
        updated once they reach the minimum.
      </p>
      <div style={{ overflowX: "auto" }}>
        <table className="adm-table">
          <thead>
            <tr>
              <th scope="col">Post</th>
              <th scope="col">Score</th>
              <th scope="col" className="col-hide">Focus keyword</th>
              <th scope="col" className="col-hide">Words</th>
              <th scope="col" className="col-hide">Density</th>
              <th scope="col">Top fixes</th>
            </tr>
          </thead>
          <tbody>
            {list.map((r) => {
              const fixes = r.seo.checks.filter((c) => c.status !== "pass").sort((a, b) => b.max - b.points - (a.max - a.points)).slice(0, 3);
              return (
                <tr key={r.id}>
                  <td>
                    <Link className="row-title" href={`/admin/posts/${r.id}/`}>{r.title}</Link>
                    {r.status === "draft" && <span className="post-state"> — Draft</span>}
                  </td>
                  <td><ScoreBadge score={r.seo.score} /></td>
                  <td className="col-hide">{r.seo.stats.primaryKeyword || <span style={{ color: "#b32d2e" }}>missing</span>}</td>
                  <td className="col-hide">{r.seo.stats.words.toLocaleString("en-US")}</td>
                  <td className="col-hide">{r.seo.stats.primaryKeyword ? `${r.seo.stats.density}%` : "—"}</td>
                  <td>
                    <ul style={{ margin: 0, paddingLeft: 16, listStyle: "disc" }}>
                      {fixes.map((f) => <li key={f.id}>{f.label} <span style={{ color: "#646970" }}>(+{f.max - f.points})</span></li>)}
                      {!fixes.length && <li style={{ listStyle: "none", marginLeft: -16, color: "#008a20" }}>Nothing to fix</li>}
                    </ul>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
