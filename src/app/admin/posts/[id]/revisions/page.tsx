import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { Suspense } from "react";
import { db, schema } from "@/db";
import { canEditPost, requireCap } from "@/lib/session";
import { diffLines, htmlToLines } from "@/lib/diff";
import { PageHeader } from "../../../_ui/ui";

export const metadata: Metadata = { title: "Revisions" };

export default function RevisionsPage(props: PageProps<"/admin/posts/[id]/revisions">) {
  return (
    <Suspense fallback={null}>
      <Revisions {...props} />
    </Suspense>
  );
}

function when(d: Date) {
  return d.toISOString().slice(0, 16).replace("T", " at ") + " UTC";
}

async function Revisions({ params, searchParams }: PageProps<"/admin/posts/[id]/revisions">) {
  const user = await requireCap("edit_posts");
  const postId = Number((await params).id);
  if (!Number.isInteger(postId)) notFound();
  const sp = await searchParams;
  const [row] = await db.select().from(schema.post).where(eq(schema.post.id, postId));
  if (!row) notFound();
  if (!canEditPost(user, row)) redirect("/admin/posts/?error=not-yours");
  const { postRevision } = schema;
  const revs = await db
    .select({
      id: postRevision.id,
      kind: postRevision.kind,
      title: postRevision.title,
      content: postRevision.content,
      excerpt: postRevision.excerpt,
      seoTitle: postRevision.seoTitle,
      seoDescription: postRevision.seoDescription,
      focusKeyword: postRevision.focusKeyword,
      createdAt: postRevision.createdAt,
      author: schema.user.name,
    })
    .from(postRevision)
    .leftJoin(schema.user, eq(postRevision.authorId, schema.user.id))
    .where(eq(postRevision.postId, postId))
    .orderBy(desc(postRevision.createdAt));

  if (!revs.length) {
    return (
      <>
        <PageHeader title={`Compare Revisions of “${row.title}”`} />
        <p>No revisions yet. One is stored every time the post is saved.</p>
        <p><Link href={`/admin/posts/${postId}/`}>← Return to editor</Link></p>
      </>
    );
  }

  const selId = typeof sp.rev === "string" ? Number(sp.rev) : revs[0].id;
  const idx = Math.max(0, revs.findIndex((r) => r.id === selId));
  const sel = revs[idx];
  const prev = revs[idx + 1];
  const fieldDiffs = (
    [
      ["Title", prev?.title ?? "", sel.title],
      ["SEO title", prev?.seoTitle ?? "", sel.seoTitle ?? ""],
      ["Meta description", prev?.seoDescription ?? "", sel.seoDescription ?? ""],
      ["Focus keyword", prev?.focusKeyword ?? "", sel.focusKeyword ?? ""],
      ["Excerpt", prev?.excerpt ?? "", sel.excerpt ?? ""],
    ] as const
  ).filter(([, a, b]) => a !== b);
  const lines = diffLines(htmlToLines(prev?.content ?? ""), htmlToLines(sel.content));
  const changed = lines.filter((l) => l.op !== "same").length;

  return (
    <>
      <PageHeader title={`Compare Revisions of “${row.title}”`} />
      <p><Link href={`/admin/posts/${postId}/`}>← Return to editor</Link></p>

      <div className="adm-postbox" style={{ padding: 12 }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", justifyContent: "space-between" }}>
          <div>
            <strong>{sel.kind === "autosave" ? "Autosave" : "Revision"}</strong> by {sel.author ?? "unknown"}, {when(sel.createdAt)}
            {idx === 0 && sel.kind === "revision" && <span style={{ color: "#008a20" }}> (current)</span>}
            <div style={{ color: "#646970" }}>
              {prev ? <>Compared with the version from {when(prev.createdAt)}. {changed} line{changed === 1 ? "" : "s"} changed.</> : "The first saved version."}
            </div>
          </div>
          <div style={{ display: "flex", gap: 6 }}>
            {revs[idx + 1] && <Link className="adm-btn" href={`?rev=${revs[idx + 1].id}`}>← Previous</Link>}
            {idx > 0 && <Link className="adm-btn" href={`?rev=${revs[idx - 1].id}`}>Next →</Link>}
            {!(idx === 0 && sel.kind === "revision") && (
              <Link className="adm-btn adm-btn-primary" href={`/admin/posts/${postId}/?restore=${sel.id}`}>Restore This {sel.kind === "autosave" ? "Autosave" : "Revision"}</Link>
            )}
          </div>
        </div>
        <ol style={{ listStyle: "none", display: "flex", gap: 4, flexWrap: "wrap", padding: 0, margin: "12px 0 0" }} aria-label="Revisions, newest first">
          {revs.map((r, i) => (
            <li key={r.id}>
              <Link
                href={`?rev=${r.id}`}
                title={when(r.createdAt)}
                aria-current={i === idx ? "true" : undefined}
                style={{
                  display: "block", width: 14, height: 14, borderRadius: "50%",
                  background: i === idx ? "#2271b1" : r.kind === "autosave" ? "#dba617" : "#c3c4c7",
                }}
              >
                <span className="sr-only">{when(r.createdAt)}</span>
              </Link>
            </li>
          ))}
        </ol>
      </div>

      {fieldDiffs.length > 0 && (
        <table className="adm-table" style={{ marginBottom: 16 }}>
          <thead><tr><th>Field</th><th>Before</th><th>After</th></tr></thead>
          <tbody>
            {fieldDiffs.map(([label, a, b]) => (
              <tr key={label}>
                <th scope="row" style={{ fontWeight: 600 }}>{label}</th>
                <td style={{ background: "#fcf0f1" }}>{a || <em>empty</em>}</td>
                <td style={{ background: "#edfaef" }}>{b || <em>empty</em>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <div className="adm-postbox">
        <h2 className="hndle">Content</h2>
        <div style={{ fontFamily: "Georgia, serif", fontSize: 15, lineHeight: 1.6 }}>
          {lines.map((l, i) => (
            <div
              key={i}
              style={{
                padding: "4px 12px",
                background: l.op === "add" ? "#edfaef" : l.op === "del" ? "#fcf0f1" : undefined,
                borderLeft: `4px solid ${l.op === "add" ? "#00a32a" : l.op === "del" ? "#d63638" : "transparent"}`,
                textDecoration: l.op === "del" ? "line-through" : undefined,
                color: l.op === "same" ? "#50575e" : undefined,
              }}
            >
              <span aria-hidden style={{ fontFamily: "monospace", marginRight: 8 }}>{l.op === "add" ? "+" : l.op === "del" ? "−" : " "}</span>
              {l.text}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
