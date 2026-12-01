import type { Metadata } from "next";
import { Suspense } from "react";
import { requireCap } from "@/lib/session";
import { PostList } from "../_ui/post-list";

export const metadata: Metadata = { title: "Pages" };

export default function PagesPage(props: PageProps<"/admin/pages">) {
  return (
    <Suspense fallback={null}>
      <List {...props} />
    </Suspense>
  );
}

async function List({ searchParams }: PageProps<"/admin/pages">) {
  const user = await requireCap("edit_pages");
  return <PostList user={user} type="page" searchParams={await searchParams} />;
}
