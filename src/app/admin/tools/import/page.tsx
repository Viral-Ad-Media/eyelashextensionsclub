import type { Metadata } from "next";
import { Suspense } from "react";
import { requireCap } from "@/lib/session";
import { PageHeader } from "../../_ui/ui";
import { Importer } from "./importer";

export const metadata: Metadata = { title: "Import" };

export default function ImportPage() {
  return (
    <Suspense fallback={null}>
      <Import />
    </Suspense>
  );
}

async function Import() {
  await requireCap("manage_options");
  return (
    <>
      <PageHeader title="Import WordPress" />
      <p style={{ maxWidth: 720 }}>
        Upload a WordPress export file (WXR, the .xml file from <em>Tools &gt; Export</em> on a WordPress site or on this one). Posts, pages and
        categories are imported, along with Rank Math or Yoast SEO titles, meta descriptions and focus keywords, and featured images.
      </p>
      <p style={{ maxWidth: 720, color: "#50575e" }}>
        Images are not copied: posts keep linking to them where they are. All HTML is cleaned on the way in, so scripts and
        hidden spam links from a hacked site are dropped. Imported published posts skip the SEO publish check, so review their
        scores on the SEO Report afterwards.
      </p>
      <Importer />
    </>
  );
}
