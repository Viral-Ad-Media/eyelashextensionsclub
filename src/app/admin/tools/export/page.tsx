import type { Metadata } from "next";
import { Suspense } from "react";
import { requireCap } from "@/lib/session";
import { PageHeader } from "../../_ui/ui";

export const metadata: Metadata = { title: "Export" };

export default function ExportPage() {
  return (
    <Suspense fallback={null}>
      <Export />
    </Suspense>
  );
}

async function Export() {
  await requireCap("manage_options");
  return (
    <>
      <PageHeader title="Export" />
      <p style={{ maxWidth: 720 }}>
        When you click the button below, this site creates an XML file for you to save to your computer. It uses the same
        format as WordPress, so you can keep it as a backup, import it back here, or import it into a WordPress site with
        its built-in importer.
      </p>
      <p style={{ maxWidth: 720 }}>
        It contains your posts and pages, categories, and each post&rsquo;s SEO title, meta description and focus keyword
        (as Rank Math fields). Images stay where they are; the file links to them.
      </p>
      <h2 style={{ fontSize: 18, fontWeight: 600 }}>Choose what to export</h2>
      <form method="get" action="/admin/tools/export/download/">
        <fieldset style={{ border: 0, padding: 0, margin: "0 0 16px" }}>
          <legend className="sr-only">Content to export</legend>
          <label style={{ display: "block", margin: "6px 0" }}><input type="radio" name="content" value="all" defaultChecked /> All content</label>
          <label style={{ display: "block", margin: "6px 0" }}><input type="radio" name="content" value="posts" /> Posts</label>
          <label style={{ display: "block", margin: "6px 0" }}><input type="radio" name="content" value="pages" /> Pages</label>
        </fieldset>
        <button className="adm-btn adm-btn-primary">Download Export File</button>
      </form>
    </>
  );
}
