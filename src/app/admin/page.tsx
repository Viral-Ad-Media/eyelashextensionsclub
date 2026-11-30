import Link from "next/link";
import { and, desc, eq, ne } from "drizzle-orm";
import { Suspense } from "react";
import { db, schema } from "@/db";
import { requireCap } from "@/lib/session";
import { allPrimaryKeywords, commentCounts, recentPublished, scoreAll, statusCounts } from "@/lib/admin-data";
import { getSettings } from "@/lib/settings";
import { scoreTone } from "@/lib/seo/analyze";
import { quickDraft } from "./actions";
import { Notice, PageHeader, Postbox, ScoreBadge, formatAdminDate } from "./_ui/ui";

export default function DashboardPage(props: PageProps<"/admin">) {
  return (
    <Suspense fallback={null}>
      <Dashboard {...props} />
    </Suspense>
  );
}

async function Dashboard({ searchParams }: PageProps<"/admin">) {
  // Layouts and pages render independently, so each admin page checks the session itself.
  const user = await requireCap("read");
  const { done, error } = await searchParams;
  const [posts, pages, comments, recent, settings] = await Promise.all([
    statusCounts("post"),
    statusCounts("page"),
    commentCounts(),
    recentPublished(5),
    getSettings(),
  ]);
  const drafts = await db
    .select({ id: schema.post.id, title: schema.post.title, updatedAt: schema.post.updatedAt })
    .from(schema.post)
    .where(and(eq(schema.post.type, "post"), eq(schema.post.status, "draft")))
    .orderBy(desc(schema.post.updatedAt))
    .limit(3);
  const latestComments = await db
    .select({
      id: schema.comment.id,
      authorName: schema.comment.authorName,
      content: schema.comment.content,
      status: schema.comment.status,
      postTitle: schema.post.title,
      postId: schema.post.id,
    })
    .from(schema.comment)
    .innerJoin(schema.post, eq(schema.comment.postId, schema.post.id))
    .where(ne(schema.comment.status, "trash"))
    .orderBy(desc(schema.comment.createdAt))
    .limit(4);

  // SEO overview across every non-trashed post.
  const rows = await db
    .select()
    .from(schema.post)
    .where(and(eq(schema.post.type, "post"), ne(schema.post.status, "trash")));
  const scores = scoreAll(rows, await allPrimaryKeywords());
  const list = rows.map((r) => ({ ...r, score: scores.get(r.id)!.score }));
  const buckets = { good: 0, ok: 0, bad: 0, nokw: 0 };
  for (const r of list) {
    if (!r.focusKeyword) buckets.nokw++;
    else buckets[scoreTone(r.score) as "good" | "ok" | "bad"]++;
  }
  const avg = list.length ? Math.round(list.reduce((s, r) => s + r.score, 0) / list.length) : 0;
  const worst = [...list].filter((r) => r.status === "published").sort((a, b) => a.score - b.score).slice(0, 5);

  return (
    <>
      <PageHeader title="Dashboard" />
      {done === "draft" && <Notice>Draft saved.</Notice>}
      {error === "cap" && <Notice tone="error">Sorry, your role isn&rsquo;t allowed to open that page.</Notice>}
      <div className="adm-notice adm-notice-info" style={{ padding: "12px 16px" }}>
        <h2 style={{ margin: "0 0 4px", fontSize: 21, fontWeight: 400 }}>Welcome back, {user.name || "editor"}</h2>
        <p style={{ margin: 0, color: "#646970" }}>
          Every blog post is checked by the built-in SEO analyzer. Posts need a score of at least{" "}
          <strong>{settings.seoMinScore}/100</strong> to be published{settings.seoEnforce ? "" : " (the publish gate is currently turned off)"}.{" "}
          <Link href="/admin/posts/new/">Write your first post</Link> · <Link href="/admin/seo/">Open the SEO report</Link>
        </p>
      </div>

      <div className="adm-grid-dash">
        <div>
          <Postbox title="At a Glance">
            <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <li><Link href="/admin/posts/">{posts.published} Published Posts</Link></li>
              <li><Link href="/admin/pages/">{pages.published} Pages</Link></li>
              <li><Link href="/admin/posts/?status=draft">{posts.draft} Drafts</Link></li>
              <li><Link href="/admin/comments/">{comments.approved} Comments</Link></li>
              {comments.pending > 0 && (
                <li><Link href="/admin/comments/?status=pending">{comments.pending} in moderation</Link></li>
              )}
            </ul>
          </Postbox>

          <Postbox title="Activity">
            <h3 style={{ margin: "0 0 6px", fontSize: 14, color: "#646970", fontWeight: 400 }}>Recently Published</h3>
            <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
              {recent.map((p) => (
                <li key={p.id} style={{ display: "grid", gridTemplateColumns: "110px 1fr", gap: 8, padding: "3px 0" }}>
                  <span style={{ color: "#646970" }}>{formatAdminDate(p.publishedAt)}</span>
                  <Link href={`/admin/posts/${p.id}/`}>{p.title}</Link>
                </li>
              ))}
              {!recent.length && <li style={{ color: "#646970" }}>Nothing published yet.</li>}
            </ul>
            <h3 style={{ margin: "14px 0 6px", fontSize: 14, color: "#646970", fontWeight: 400 }}>Recent Comments</h3>
            <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
              {latestComments.map((c) => (
                <li key={c.id} style={{ padding: "4px 0", borderTop: "1px solid #f0f0f1" }}>
                  From <strong>{c.authorName}</strong> on <Link href={`/admin/posts/${c.postId}/`}>{c.postTitle}</Link>
                  {c.status === "pending" && <span style={{ color: "#996800" }}> [Pending]</span>}
                  <div style={{ color: "#50575e" }}>{c.content.slice(0, 120)}{c.content.length > 120 ? "…" : ""}</div>
                </li>
              ))}
              {!latestComments.length && <li style={{ color: "#646970" }}>No comments yet.</li>}
            </ul>
          </Postbox>
        </div>

        <div>
          <Postbox title="SEO Overview">
            <div style={{ display: "flex", alignItems: "center", gap: 16, marginBottom: 12 }}>
              <div style={{ textAlign: "center" }}>
                <div style={{ fontSize: 34, fontWeight: 600, lineHeight: 1 }}>{avg}</div>
                <div style={{ color: "#646970" }}>average score</div>
              </div>
              <ul style={{ listStyle: "none", padding: 0, margin: 0, flex: 1, display: "grid", gap: 4 }}>
                <li><span className="adm-score good" style={{ minWidth: 30 }}>{buckets.good}</span> Good (80+)</li>
                <li><span className="adm-score ok" style={{ minWidth: 30 }}>{buckets.ok}</span> Needs work (50 to 79)</li>
                <li><span className="adm-score bad" style={{ minWidth: 30 }}>{buckets.bad}</span> Poor (under 50)</li>
                <li><span className="adm-score none" style={{ minWidth: 30 }}>{buckets.nokw}</span> No focus keyword</li>
              </ul>
            </div>
            {worst.length > 0 && (
              <>
                <h3 style={{ margin: "6px 0", fontSize: 14, color: "#646970", fontWeight: 400 }}>Published posts that need the most work</h3>
                <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
                  {worst.map((p) => (
                    <li key={p.id} style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "3px 0" }}>
                      <Link href={`/admin/posts/${p.id}/`}>{p.title}</Link>
                      <ScoreBadge score={p.focusKeyword ? p.score : null} />
                    </li>
                  ))}
                </ul>
              </>
            )}
            <p style={{ marginBottom: 0 }}><Link href="/admin/seo/">See the full SEO report →</Link></p>
          </Postbox>

          <Postbox title="Quick Draft">
            <form action={quickDraft} style={{ display: "grid", gap: 10 }}>
              <label>
                Title
                <input type="text" name="title" required style={{ width: "100%", marginTop: 4 }} />
              </label>
              <label>
                Content
                <textarea name="content" rows={4} placeholder="What's on your mind?" style={{ width: "100%", marginTop: 4 }} />
              </label>
              <div><button className="adm-btn adm-btn-primary">Save Draft</button></div>
            </form>
            {drafts.length > 0 && (
              <>
                <h3 style={{ margin: "14px 0 6px", fontSize: 14, color: "#646970", fontWeight: 400 }}>Your Recent Drafts</h3>
                <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
                  {drafts.map((d) => (
                    <li key={d.id} style={{ padding: "2px 0" }}>
                      <Link href={`/admin/posts/${d.id}/`}>{d.title}</Link>{" "}
                      <span style={{ color: "#646970" }}>{formatAdminDate(d.updatedAt)}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Postbox>
        </div>
      </div>
    </>
  );
}
