import type { Metadata } from "next";
import Link from "next/link";
import { and, desc, eq, ne } from "drizzle-orm";
import { Suspense } from "react";
import { db, schema } from "@/db";
import { requireCap } from "@/lib/session";
import { commentCounts } from "@/lib/admin-data";
import { getSettings } from "@/lib/settings";
import { bulkComments, deleteComment, setCommentStatus } from "../actions";
import { CheckAllScript } from "../_ui/check-all";
import { Notice, PageHeader, StatusLinks } from "../_ui/ui";

export const metadata: Metadata = { title: "Comments" };

export default function CommentsPage(props: PageProps<"/admin/comments">) {
  return (
    <Suspense fallback={null}>
      <Comments {...props} />
    </Suspense>
  );
}

async function Comments({ searchParams }: PageProps<"/admin/comments">) {
  await requireCap("moderate_comments");
  const sp = await searchParams;
  const status = typeof sp.status === "string" ? sp.status : "";
  const { comment, post } = schema;
  const where =
    status === "pending" || status === "approved" || status === "spam" || status === "trash"
      ? eq(comment.status, status)
      : and(ne(comment.status, "spam"), ne(comment.status, "trash"));
  const [rows, counts, settings] = await Promise.all([
    db
      .select({
        id: comment.id,
        authorName: comment.authorName,
        authorEmail: comment.authorEmail,
        content: comment.content,
        status: comment.status,
        createdAt: comment.createdAt,
        postId: post.id,
        postTitle: post.title,
        postSlug: post.slug,
      })
      .from(comment)
      .innerJoin(post, eq(comment.postId, post.id))
      .where(where)
      .orderBy(desc(comment.createdAt))
      .limit(200),
    commentCounts(),
    getSettings(),
  ]);

  return (
    <>
      <PageHeader title="Comments" />
      {!settings.commentsOpen && (
        <Notice tone="info">
          Comments are closed on the site, so visitors can&apos;t leave new ones. Turn them on in{" "}
          <Link href="/admin/settings/discussion/">Settings › Discussion</Link>.
        </Notice>
      )}
      <StatusLinks
        base="/admin/comments/"
        current={status}
        links={[
          { key: "", label: "All", count: counts.all },
          { key: "pending", label: "Pending", count: counts.pending },
          { key: "approved", label: "Approved", count: counts.approved },
          { key: "spam", label: "Spam", count: counts.spam },
          { key: "trash", label: "Trash", count: counts.trash, hideEmpty: true },
        ]}
      />
      <form action={bulkComments}>
        <input type="hidden" name="from" value={status} />
        <div className="adm-tablenav">
          <div className="actions">
            <select name="action" defaultValue="" aria-label="Bulk actions">
              <option value="">Bulk actions</option>
              <option value="pending">Unapprove</option>
              <option value="approved">Approve</option>
              <option value="spam">Mark as spam</option>
              <option value="trash">Move to Trash</option>
              {(status === "trash" || status === "spam") && <option value="delete">Delete permanently</option>}
            </select>
            <button className="adm-btn">Apply</button>
          </div>
          <div className="pages">{rows.length} items</div>
        </div>
        <div style={{ overflowX: "auto" }}>
          <table className="adm-table">
            <thead>
              <tr>
                <td className="check"><input type="checkbox" aria-label="Select all" data-check-all /></td>
                <th scope="col">Author</th>
                <th scope="col">Comment</th>
                <th scope="col" className="col-hide">In response to</th>
                <th scope="col" className="col-hide">Submitted on</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id} style={c.status === "pending" ? { background: "#fef7f1", boxShadow: "inset 4px 0 0 #d63638" } : undefined}>
                  <th scope="row" className="check"><input type="checkbox" name="ids" value={c.id} aria-label={`Select comment by ${c.authorName}`} /></th>
                  <td>
                    <strong>{c.authorName}</strong>
                    <div><a href={`mailto:${c.authorEmail}`}>{c.authorEmail}</a></div>
                  </td>
                  <td>
                    <div style={{ whiteSpace: "pre-wrap" }}>{c.content}</div>
                    <div className="adm-row-actions">
                      {c.status !== "approved" && <span><button className="adm-link" style={{ color: "#007017" }} formAction={setCommentStatus.bind(null, c.id, "approved", status)}>Approve</button></span>}
                      {c.status === "approved" && <span><button className="adm-link" style={{ color: "#996800" }} formAction={setCommentStatus.bind(null, c.id, "pending", status)}>Unapprove</button></span>}
                      {c.status !== "spam" && <span><button className="adm-link" style={{ color: "#b32d2e" }} formAction={setCommentStatus.bind(null, c.id, "spam", status)}>Spam</button></span>}
                      {c.status !== "trash" ? (
                        <span className="trash"><button className="adm-link" style={{ color: "#b32d2e" }} formAction={setCommentStatus.bind(null, c.id, "trash", status)}>Trash</button></span>
                      ) : (
                        <span className="trash"><button className="adm-link" style={{ color: "#b32d2e" }} formAction={deleteComment.bind(null, c.id, status)}>Delete Permanently</button></span>
                      )}
                    </div>
                  </td>
                  <td className="col-hide">
                    <Link href={`/admin/posts/${c.postId}/`}>{c.postTitle}</Link>
                    <div><Link href={`/${c.postSlug}/`} target="_blank">View Post</Link></div>
                  </td>
                  <td className="col-hide">{c.createdAt.toISOString().slice(0, 16).replace("T", " at ")}</td>
                </tr>
              ))}
              {!rows.length && <tr><td colSpan={5} style={{ padding: 12 }}>No comments found.</td></tr>}
            </tbody>
          </table>
        </div>
      </form>
      <CheckAllScript />
    </>
  );
}
