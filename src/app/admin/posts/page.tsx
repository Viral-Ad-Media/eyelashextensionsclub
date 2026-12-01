import type { Metadata } from "next";
import { Suspense } from "react";
import { requireCap } from "@/lib/session";
import { PostList } from "../_ui/post-list";

export const metadata: Metadata = { title: "Posts" };

export default function PostsPage(props: PageProps<"/admin/posts">) {
  return (
    <Suspense fallback={null}>
      <List {...props} />
    </Suspense>
  );
}

async function List({ searchParams }: PageProps<"/admin/posts">) {
  const user = await requireCap("edit_posts");
  return <PostList user={user} type="post" searchParams={await searchParams} />;
}
