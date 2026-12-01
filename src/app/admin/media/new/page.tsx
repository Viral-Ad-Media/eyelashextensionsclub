import type { Metadata } from "next";
import { Suspense } from "react";
import { requireCap } from "@/lib/session";
import { PageHeader } from "../../_ui/ui";
import { UploadForm } from "./upload-form";

export const metadata: Metadata = { title: "Upload New Media" };

export default function NewMediaPage() {
  return (
    <Suspense fallback={null}>
      <Upload />
    </Suspense>
  );
}

async function Upload() {
  await requireCap("upload_files");
  return (
    <>
      <PageHeader title="Upload New Media" />
      <UploadForm />
    </>
  );
}
