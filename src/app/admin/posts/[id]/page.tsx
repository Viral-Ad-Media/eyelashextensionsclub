import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { Suspense } from "react";
import { db, schema } from "@/db";
import { canEditPost, requireCap } from "@/lib/session";
import { EditorPage } from "../../_ui/editor-page";

export const metadata: Metadata = { title: "Edit" };

export default function EditPostPage(props: PageProps<"/admin/posts/[id]">) {
  return (
    <Suspense fallback={null}>
      <Load {...props} />
    </Suspense>
  );
}

async function Load({ params, searchParams }: PageProps<"/admin/posts/[id]">) {
  const user = await requireCap("edit_posts");
  const { id } = await params;
  const { saved, restore } = await searchParams;
  const postId = Number(id);
  if (!Number.isInteger(postId)) notFound();
  const [row] = await db.select().from(schema.post).where(eq(schema.post.id, postId));
  if (!row) notFound();
  if (!canEditPost(user, row)) redirect("/admin/posts/?error=not-yours");
  const cats = await db
    .select({ slug: schema.postCategory.categorySlug })
    .from(schema.postCategory)
    .where(eq(schema.postCategory.postId, postId));
  return (
    <EditorPage
      post={row}
      type={row.type}
      categorySlugs={cats.map((c) => c.slug)}
      saved={typeof saved === "string" ? saved : undefined}
      restoreId={typeof restore === "string" && /^\d+$/.test(restore) ? Number(restore) : undefined}
    />
  );
}
