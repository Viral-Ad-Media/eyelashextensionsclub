import type { Metadata } from "next";
import { Suspense } from "react";
import { requireAdmin } from "@/lib/session";
import { EditorPage } from "../../_ui/editor-page";

export const metadata: Metadata = { title: "Add New Post" };

export default function NewPostPage() {
  return (
    <Suspense fallback={null}>
      <Form />
    </Suspense>
  );
}

async function Form() {
  await requireAdmin();
  return <EditorPage type="post" />;
}
