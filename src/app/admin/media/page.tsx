import type { Metadata } from "next";
import Link from "next/link";
import { eq } from "drizzle-orm";
import { Suspense } from "react";
import { db, schema } from "@/db";
import { requireCap } from "@/lib/session";
import { can } from "@/lib/roles";
import { deleteMedia, updateMediaAlt } from "../actions";
import { mediaItems } from "../_ui/editor-page";
import { Notice, PageHeader } from "../_ui/ui";
import { ImageEditor } from "./image-editor";

export const metadata: Metadata = { title: "Media Library" };

export default function MediaPage(props: PageProps<"/admin/media">) {
  return (
    <Suspense fallback={null}>
      <Library {...props} />
    </Suspense>
  );
}

async function Library({ searchParams }: PageProps<"/admin/media">) {
  const user = await requireCap("upload_files");
  const sp = await searchParams;
  const done = sp.done;
  const item = typeof sp.item === "string" ? sp.item : "";
  const items = await mediaItems();
  const sel = items.find((m) => m.id === item);
  const uploadId = sel?.id.startsWith("m") ? Number(sel.id.slice(1)) : null;
  const upload = uploadId
    ? (await db.select({ size: schema.media.size, createdAt: schema.media.createdAt, mimeType: schema.media.mimeType }).from(schema.media).where(eq(schema.media.id, uploadId)))[0]
    : null;

  return (
    <>
      <PageHeader title="Media Library" addNew={{ href: "/admin/media/new/", label: "Add New Media File" }} />
      {done === "uploaded" && <Notice>Upload complete.</Notice>}
      {done === "saved" && <Notice>Alt text saved.</Notice>}
      {done === "deleted" && <Notice>Media file deleted permanently.</Notice>}
      {done === "edited" && <Notice>Edited image saved as a new file. The original is unchanged.</Notice>}
      <p style={{ color: "#646970" }}>
        {items.length} items. Uploaded files can be edited and deleted; images from the original site&apos;s uploads folder are listed so you can reuse them.
      </p>
      <div style={{ display: "grid", gridTemplateColumns: sel ? "minmax(0,1fr) 300px" : "minmax(0,1fr)", gap: 20, alignItems: "start" }}>
        <div className="adm-media-grid">
          {items.map((m) => (
            <Link key={m.id} href={`/admin/media/?item=${encodeURIComponent(m.id)}`} className={m.id === item ? "sel" : ""} title={m.filename} scroll={false}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={m.url} alt={m.alt} loading="lazy" />
            </Link>
          ))}
        </div>
        {sel && (
          <aside className="adm-postbox" style={{ position: "sticky", top: 52 }}>
            <h2 className="hndle">
              Attachment details
              <Link href="/admin/media/" aria-label="Close" style={{ textDecoration: "none", fontSize: 18 }}>×</Link>
            </h2>
            <div className="inside">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={sel.url} alt="" style={{ maxWidth: "100%", maxHeight: 220, display: "block", margin: "0 auto 10px" }} />
              {!/\.gif$/i.test(sel.filename) && <ImageEditor key={sel.id} src={sel.url} filename={sel.filename} alt={sel.alt} />}
              <p style={{ margin: "4px 0", wordBreak: "break-all" }}><strong>{sel.filename}</strong></p>
              {upload && (
                <p style={{ margin: "4px 0", color: "#646970" }}>
                  {upload.mimeType} · {(upload.size / 1024).toFixed(0)} KB · uploaded {upload.createdAt.toISOString().slice(0, 10)}
                </p>
              )}
              <label style={{ display: "block", marginTop: 8 }}>
                File URL
                <input type="text" readOnly value={sel.url} style={{ width: "100%", marginTop: 2 }} />
              </label>
              {uploadId ? (
                <>
                  <form action={updateMediaAlt.bind(null, uploadId)} style={{ marginTop: 8 }}>
                    <label style={{ display: "block" }}>
                      Alt text
                      <input type="text" name="alt" defaultValue={sel.alt} style={{ width: "100%", marginTop: 2 }} />
                    </label>
                    <button className="adm-btn" style={{ marginTop: 8 }}>Save</button>
                  </form>
                  {can(user.role, "delete_media") && (
                    <form action={deleteMedia.bind(null, uploadId)} style={{ marginTop: 12 }}>
                      <button className="adm-link-danger">Delete permanently</button>
                    </form>
                  )}
                </>
              ) : (
                <p style={{ color: "#646970" }}>Alt text: {sel.alt || <em>none</em>}. Edit it in the post that uses this image.</p>
              )}
            </div>
          </aside>
        )}
      </div>
    </>
  );
}
