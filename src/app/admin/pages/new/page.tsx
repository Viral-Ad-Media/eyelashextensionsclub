import type { Metadata } from "next";
import { Suspense } from "react";
import { requireAdmin } from "@/lib/session";
import { EditorPage } from "../../_ui/editor-page";

export const metadata: Metadata = { title: "Add New Page" };

export default function NewPagePage() {
  return (
    <Suspense fallback={null}>
      <Form />
    </Suspense>
  );
}

async function Form() {
  await requireAdmin();
  return <EditorPage type="page" />;
}
