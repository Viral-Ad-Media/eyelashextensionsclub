import type { Metadata } from "next";
import { Suspense } from "react";
import { requireAdmin } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { saveSettingsAction } from "../../actions";
import { Notice, PageHeader } from "../../_ui/ui";

export const metadata: Metadata = { title: "Discussion Settings" };

export default function DiscussionSettingsPage(props: PageProps<"/admin/settings/discussion">) {
  return (
    <Suspense fallback={null}>
      <Discussion {...props} />
    </Suspense>
  );
}

async function Discussion({ searchParams }: PageProps<"/admin/settings/discussion">) {
  await requireAdmin();
  const { done } = await searchParams;
  const s = await getSettings();
  return (
    <>
      <PageHeader title="Discussion Settings" />
      {done === "saved" && <Notice>Settings saved.</Notice>}
      <form action={saveSettingsAction.bind(null, "discussion")}>
        <table className="adm-form-table">
          <tbody>
            <tr>
              <th scope="row">Comments</th>
              <td>
                <label>
                  <input type="checkbox" name="commentsOpen" value="1" defaultChecked={s.commentsOpen} /> Allow people to submit comments on new posts
                </label>
                <p className="description">Every comment is held for moderation until you approve it in Comments.</p>
              </td>
            </tr>
          </tbody>
        </table>
        <p><button className="adm-btn adm-btn-primary">Save Changes</button></p>
      </form>
    </>
  );
}
