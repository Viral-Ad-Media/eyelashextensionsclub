import type { Metadata } from "next";
import { Suspense } from "react";
import { requireAdmin } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { GROUP_LABELS, LIMITS } from "@/lib/seo/analyze";
import { saveSettingsAction } from "../../actions";
import { Notice, PageHeader } from "../../_ui/ui";

export const metadata: Metadata = { title: "SEO Settings" };

export default function SeoSettingsPage(props: PageProps<"/admin/settings/seo">) {
  return (
    <Suspense fallback={null}>
      <Seo {...props} />
    </Suspense>
  );
}

async function Seo({ searchParams }: PageProps<"/admin/settings/seo">) {
  await requireAdmin();
  const { done } = await searchParams;
  const s = await getSettings();
  return (
    <>
      <PageHeader title="SEO Settings" />
      {done === "saved" && <Notice>Settings saved.</Notice>}
      <form action={saveSettingsAction.bind(null, "seo")}>
        <table className="adm-form-table">
          <tbody>
            <tr>
              <th scope="row"><label htmlFor="min">Minimum score to publish</label></th>
              <td>
                <input id="min" type="number" name="seoMinScore" min={0} max={100} defaultValue={s.seoMinScore} style={{ width: 90 }} /> / 100
                <p className="description">Blog posts below this score can be saved as drafts but not published or updated while live. 80 is &quot;good&quot;.</p>
              </td>
            </tr>
            <tr>
              <th scope="row">Publish gate</th>
              <td>
                <label><input type="checkbox" name="seoEnforce" value="1" defaultChecked={s.seoEnforce} /> Block publishing until a post reaches the minimum score</label>
              </td>
            </tr>
          </tbody>
        </table>
        <p><button className="adm-btn adm-btn-primary">Save Changes</button></p>
      </form>
      <h2>What the score checks</h2>
      <p style={{ maxWidth: 760 }}>
        The score adds up 25 checks worth 100 points in four groups: {Object.values(GROUP_LABELS).join(", ")}. Highlights:
        the primary focus keyword in the SEO title, meta description, URL, first 10% of the text, a subheading, an image alt and the conclusion;
        keyword density of {LIMITS.densityMin}% to {LIMITS.densityMax}% (ideal {LIMITS.densityIdealMin}% to {LIMITS.densityIdealMax}%);
        SEO title up to {LIMITS.titleMax} characters; meta description {LIMITS.descriptionMin} to {LIMITS.descriptionMax}; 1,000+ words;
        internal links, at least one followed external link; paragraphs under {LIMITS.paragraphMaxWords} words; no H1 in the body;
        secondary keywords used at least twice; and a keyword no other post already targets.
      </p>
    </>
  );
}
