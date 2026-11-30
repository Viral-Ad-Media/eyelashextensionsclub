"use client";

import { useActionState, useState } from "react";
import { uploadMedia } from "../../actions";

export function UploadForm() {
  const [state, action, pending] = useActionState(uploadMedia, null);
  const [names, setNames] = useState<string[]>([]);
  const [drag, setDrag] = useState(false);
  return (
    <form action={action}>
      {state?.error && <div className="adm-notice adm-notice-error" role="alert"><p>{state.error}</p></div>}
      <label
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={() => setDrag(false)}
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
          name="files"
          multiple
          accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
          onChange={(e) => setNames(Array.from(e.target.files ?? []).map((f) => f.name))}
          style={{ position: "absolute", inset: 0, opacity: 0, cursor: "pointer" }}
        />
        {names.length > 0 && <span style={{ display: "block", marginTop: 12 }}>{names.join(", ")}</span>}
      </label>
      <p style={{ color: "#646970" }}>Maximum upload file size: 4 MB. JPEG, PNG, WebP, GIF or AVIF.</p>
      <label style={{ display: "block", maxWidth: 480 }}>
        Alt text for these images <span style={{ color: "#646970" }}>(optional, you can edit it later)</span>
        <input type="text" name="alt" style={{ width: "100%", marginTop: 4 }} />
      </label>
      <p><button className="adm-btn adm-btn-primary adm-btn-large" disabled={pending || !names.length}>{pending ? "Uploading…" : "Upload"}</button></p>
    </form>
  );
}
