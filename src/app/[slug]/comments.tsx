import { cacheLife, cacheTag } from "next/cache";
import { and, asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { CONTENT_TAG, isMissingTable } from "@/lib/posts";
import { getPublicSettings } from "@/lib/settings";
import { formatDate } from "@/lib/site";
import { CommentForm } from "./comment-form";

async function approvedComments(postId: number) {
  "use cache";
  cacheTag(CONTENT_TAG);
  cacheLife("days");
  try {
    return await db
      .select({ id: schema.comment.id, authorName: schema.comment.authorName, content: schema.comment.content, createdAt: schema.comment.createdAt })
      .from(schema.comment)
      .where(and(eq(schema.comment.postId, postId), eq(schema.comment.status, "approved")))
      .orderBy(asc(schema.comment.createdAt));
  } catch (e) {
    if (isMissingTable(e)) return [];
    throw e;
  }
}

export async function Comments({ postId }: { postId: number }) {
  const [settings, comments] = await Promise.all([getPublicSettings(), approvedComments(postId)]);
  if (!settings.commentsOpen && !comments.length) return null;
  return (
    <section className="mx-auto mt-14 max-w-3xl px-4" aria-labelledby="comments-title">
      <h2 id="comments-title" className="font-serif text-2xl">
        {comments.length ? `${comments.length} ${comments.length === 1 ? "comment" : "comments"}` : "Leave a comment"}
      </h2>
      {comments.length > 0 && (
        <ol className="mt-6 space-y-5">
          {comments.map((c) => (
            <li key={c.id} className="rounded-2xl bg-white p-5 ring-1 ring-sand">
              <p className="text-sm"><strong>{c.authorName}</strong> <span className="text-muted">· {formatDate(c.createdAt)}</span></p>
              <p className="mt-2 whitespace-pre-line">{c.content}</p>
            </li>
          ))}
        </ol>
      )}
      {settings.commentsOpen && <CommentForm postId={postId} />}
    </section>
  );
}
