import type { Metadata } from "next";
import { Suspense } from "react";
import { requireAdmin } from "@/lib/session";
import { site } from "@/lib/site";
import { PageHeader } from "../_ui/ui";

export const metadata: Metadata = { title: "General Settings" };

export default function GeneralSettingsPage() {
  return (
    <Suspense fallback={null}>
      <General />
    </Suspense>
  );
}

async function General() {
  await requireAdmin();
  return (
    <>
      <PageHeader title="General Settings" />
      <table className="adm-form-table">
        <tbody>
          <tr>
            <th scope="row">Site Title</th>
            <td><input type="text" readOnly value={site.name} style={{ width: 350, maxWidth: "100%" }} /></td>
          </tr>
          <tr>
            <th scope="row">Tagline</th>
            <td>
              <input type="text" readOnly value={site.description} style={{ width: 500, maxWidth: "100%" }} />
              <p className="description">Used as the home page description for search engines.</p>
            </td>
          </tr>
          <tr>
            <th scope="row">Site Address (URL)</th>
            <td>
              <input type="url" readOnly value={site.url} style={{ width: 350, maxWidth: "100%" }} />
              <p className="description">Set with the NEXT_PUBLIC_SITE_URL environment variable.</p>
            </td>
          </tr>
          <tr>
            <th scope="row">Permalink structure</th>
            <td><code>{site.url.replace(/\/$/, "")}/sample-post/</code><p className="description">Same as the old site, so existing links keep working.</p></td>
          </tr>
        </tbody>
      </table>
      <p className="description" style={{ color: "#646970" }}>These are set in the site code (<code>src/lib/site.ts</code>) and environment variables.</p>
    </>
  );
}
