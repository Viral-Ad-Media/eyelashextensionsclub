import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireAdmin } from "@/lib/session";
import { getMenus } from "@/lib/menus";
import { saveMenusAction } from "../../actions";
import { Notice, PageHeader } from "../../_ui/ui";

export const metadata: Metadata = { title: "Widgets" };

export default function WidgetsPage(props: PageProps<"/admin/appearance/widgets">) {
  return (
    <Suspense fallback={null}>
      <Widgets {...props} />
    </Suspense>
  );
}

async function Widgets({ searchParams }: PageProps<"/admin/appearance/widgets">) {
  await requireAdmin();
  const { done } = await searchParams;
  const m = await getMenus();
  return (
    <>
      <PageHeader title="Widgets" />
      {done === "saved" && <Notice>Widgets saved.</Notice>}
      <p style={{ color: "#50575e", maxWidth: 760 }}>
        The footer has an About text block, up to three link columns (edit them in <Link href="/admin/appearance/menus/">Menus</Link>) and a note in the
        bottom bar.
      </p>
      <form action={saveMenusAction.bind(null, "widgets")} style={{ maxWidth: 640 }}>
        <section className="adm-postbox">
          <h2 className="hndle">Footer: About</h2>
          <div className="inside">
            <textarea name="footerAbout" rows={4} defaultValue={m.footerAbout} maxLength={500} style={{ width: "100%" }} />
          </div>
        </section>
        <section className="adm-postbox">
          <h2 className="hndle">Footer: Bottom note</h2>
          <div className="inside">
            <input type="text" name="footerNote" defaultValue={m.footerNote} maxLength={200} style={{ width: "100%" }} />
            <p style={{ color: "#646970", margin: "6px 0 0" }}>Shown after “© year {"{site name}"}.”</p>
          </div>
        </section>
        <p><button className="adm-btn adm-btn-primary adm-btn-large">Save Widgets</button></p>
      </form>
    </>
  );
}
