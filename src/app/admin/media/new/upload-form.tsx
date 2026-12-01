"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { uploadOne } from "../../actions";
import { prepareUpload } from "../../_ui/image-tools";

type Row = { name: string; status: "waiting" | "resizing" | "uploading" | "done" | "error"; note?: string };

const MAX_ORIGINAL = 40 * 1024 * 1024;

export function UploadForm() {
  const router = useRouter();
  const [files, setFiles] = useState<File[]>([]);
  const [rows, setRows] = useState<Row[]>([]);
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [alt, setAlt] = useState("");

  const pick = (list: FileList | null) => {
    const picked = Array.from(list ?? []).filter((f) => f.type.startsWith("image/"));
    setFiles(picked);
    setRows(picked.map((f) => ({ name: f.name, status: "waiting" })));
  };
  const update = (i: number, r: Partial<Row>) => setRows((cur) => cur.map((x, k) => (k === i ? { ...x, ...r } : x)));

  async function upload(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    let ok = 0;
    let lastId = 0;
    for (let i = 0; i < files.length; i++) {
      const original = files[i];
      try {
        if (original.size > MAX_ORIGINAL) throw new Error("Larger than 40 MB. Export a smaller copy first.");
        update(i, { status: "resizing" });
        const file = await prepareUpload(original);
        update(i, { status: "uploading", note: file !== original ? `scaled to ${(file.size / 1024 / 1024).toFixed(1)} MB` : undefined });
        const fd = new FormData();
        fd.set("file", file);
        fd.set("name", original.name);
        fd.set("alt", alt);
        const res = await uploadOne(fd);
        if ("error" in res) throw new Error(res.error);
        lastId = res.id;
        ok++;
        update(i, { status: "done" });
      } catch (err) {
        update(i, { status: "error", note: (err as Error).message });
      }
    }
    setBusy(false);
    if (ok === files.length && ok > 0) router.push(`/admin/media/?done=uploaded&n=${ok}${ok === 1 ? `&item=m${lastId}` : ""}`);
  }

  const label: Record<Row["status"], string> = {
    waiting: "Waiting",
    resizing: "Preparing…",
    uploading: "Uploading…",
    done: "Uploaded",
    error: "Failed",
  };

  return (
    <form onSubmit={upload}>
      <label
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); pick(e.dataTransfer.files); }}
        style={{
          display: "block", border: `4px dashed ${drag ? "#2271b1" : "#c3c4c7"}`, background: "#fff",
          padding: "60px 20px", textAlign: "center", cursor: "pointer", position: "relative",
        }}
      >
        <span style={{ display: "block", fontSize: 20, marginBottom: 10 }}>Drop files to upload</span>
        <span style={{ display: "block", color: "#646970", marginBottom: 12 }}>or</span>
        <span className="adm-btn adm-btn-large">Select Files</span>
        <input
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
          onChange={(e) => pick(e.target.files)}
          style={{ position: "absolute", inset: 0, opacity: 0, cursor: "pointer" }}
        />
      </label>
      <p style={{ color: "#646970" }}>
        JPEG, PNG, WebP, GIF or AVIF. Photos larger than 4 MB or wider than 2560 pixels are scaled down automatically before
        uploading (GIFs must already be under 4 MB).
      </p>
      {rows.length > 0 && (
        <ul style={{ listStyle: "none", padding: 0, margin: "0 0 14px", maxWidth: 640, background: "#fff", border: "1px solid #dcdcde" }}>
          {rows.map((r, i) => (
            <li key={i} style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "6px 10px", borderTop: i ? "1px solid #f0f0f1" : 0 }}>
              <span style={{ wordBreak: "break-all" }}>{r.name}{r.note && <span style={{ color: r.status === "error" ? "#b32d2e" : "#646970" }}> ({r.note})</span>}</span>
              <strong style={{ color: r.status === "error" ? "#b32d2e" : r.status === "done" ? "#00a32a" : "#646970", whiteSpace: "nowrap" }}>{label[r.status]}</strong>
            </li>
          ))}
        </ul>
      )}
      <label style={{ display: "block", maxWidth: 480 }}>
        Alt text for these images <span style={{ color: "#646970" }}>(optional, you can edit it later)</span>
        <input type="text" value={alt} onChange={(e) => setAlt(e.target.value)} style={{ width: "100%", marginTop: 4 }} />
      </label>
      <p><button className="adm-btn adm-btn-primary adm-btn-large" disabled={busy || !files.length}>{busy ? "Uploading…" : "Upload"}</button></p>
    </form>
  );
}
