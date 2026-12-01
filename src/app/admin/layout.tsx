import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireCap } from "@/lib/session";
import { commentCounts } from "@/lib/admin-data";
import { site } from "@/lib/site";
import { can } from "@/lib/roles";
import { signOut } from "./actions";
import { Icons } from "./_ui/icons";
import { MenuToggle, Sidebar } from "./_ui/sidebar";

export const metadata: Metadata = {
  title: { default: "Dashboard", template: `%s ‹ ${site.name} admin` },
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="adm">
      <Suspense fallback={<p style={{ padding: 40 }}>Checking your account…</p>}>
        <Gate>{children}</Gate>
      </Suspense>
    </div>
  );
}

async function Gate({ children }: { children: React.ReactNode }) {
  const user = await requireCap("read");
  const comments = await commentCounts();
  return (
    <>
      <div className="adm-bar">
        <div style={{ display: "flex", alignItems: "center" }}>
          <MenuToggle />
          <Link href="/" title="Visit site">
            {Icons.home}
            <span className="adm-hide-sm">{site.name}</span>
          </Link>
          {comments.pending > 0 && can(user.role, "moderate_comments") && (
            <Link href="/admin/comments/?status=pending" title={`${comments.pending} comments awaiting moderation`}>
              {Icons.comments}
              <span>{comments.pending}</span>
            </Link>
          )}
          <Link href="/admin/posts/new/">
            {Icons.plus}
            <span>New</span>
          </Link>
        </div>
        <div style={{ display: "flex", alignItems: "center" }}>
          <Link href="/admin/profile/" className="adm-hide-sm">Howdy, {user.name || user.email}</Link>
          <form action={signOut}>
            <button type="submit" style={{ background: "none", border: 0, cursor: "pointer", font: "inherit" }}>Log Out</button>
          </form>
        </div>
      </div>
      <Sidebar pendingComments={comments.pending} role={user.role} />
      <div className="adm-main">
        <div className="adm-wrap">{children}</div>
      </div>
    </>
  );
}
