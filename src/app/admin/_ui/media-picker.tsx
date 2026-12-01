"use client";

import { useEffect, useState } from "react";

export type MediaItem = { id: string; url: string; alt: string; filename: string };

export function MediaPicker({
  items,
  title,
  button,
  onPick,
  onPickMany,
  onClose,
}: {
  items: MediaItem[];
  title: string;
  button: string;
  onPick?: (m: MediaItem) => void;
  /** Gallery mode: click several images, then insert them all. */
  onPickMany?: (m: MediaItem[]) => void;
  onClose: () => void;
}) {
  const [sel, setSel] = useState<MediaItem | null>(null);
  const [many, setMany] = useState<MediaItem[]>([]);
  const [alt, setAlt] = useState("");
  const [url, setUrl] = useState("");
  const [q, setQ] = useState("");

  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);

  const shown = items.filter((m) => !q || `${m.filename} ${m.alt}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="adm-modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="adm-modal" role="dialog" aria-modal aria-label={title} style={{ height: "min(720px, 100%)" }}>
        <header>
          <h2>{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" style={{ fontSize: 24, background: "none", border: 0, cursor: "pointer" }}>×</button>
        </header>
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 260px", flex: 1, minHeight: 0 }}>
          <div style={{ overflowY: "auto", padding: 16 }}>
            <input type="search" placeholder="Search media items…" value={q} onChange={(e) => setQ(e.target.value)} style={{ marginBottom: 12, width: 240 }} />
            <div className="adm-media-grid">
              {shown.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className={(onPickMany ? many.some((x) => x.id === m.id) : sel?.id === m.id) ? "sel" : ""}
                  onClick={() => {
                    if (onPickMany) {
                      setMany((cur) => (cur.some((x) => x.id === m.id) ? cur.filter((x) => x.id !== m.id) : [...cur, m]));
                      return;
                    }
                    setSel(m);
                    setAlt(m.alt);
                    setUrl("");
                  }}
                  title={m.filename}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={m.url} alt={m.alt} loading="lazy" />
                </button>
              ))}
            </div>
            {!shown.length && <p>No media found. <a href="/admin/media/new/" target="_blank">Upload files</a>.</p>}
          </div>
          <div style={{ background: "#f6f7f7", borderLeft: "1px solid #dcdcde", padding: 16, overflowY: "auto" }}>
            {onPickMany ? (
              <>
                <h3 style={{ marginTop: 0, fontSize: 12, textTransform: "uppercase", color: "#646970" }}>Gallery</h3>
                <p>{many.length} image{many.length === 1 ? "" : "s"} selected. Click images to add or remove them; they appear in the order you click.</p>
              </>
            ) : sel ? (
              <>
                <h3 style={{ marginTop: 0, fontSize: 12, textTransform: "uppercase", color: "#646970" }}>Attachment details</h3>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={sel.url} alt="" style={{ maxWidth: "100%", maxHeight: 140 }} />
                <p style={{ wordBreak: "break-all", fontWeight: 600 }}>{sel.filename}</p>
                <label style={{ display: "block" }}>
                  Alt text
                  <input type="text" value={alt} onChange={(e) => setAlt(e.target.value)} style={{ width: "100%", marginTop: 2 }} />
                </label>
                <p style={{ color: "#646970", fontSize: 12 }}>Describe the image. Include the focus keyword where it fits naturally.</p>
              </>
            ) : (
              <>
                <h3 style={{ marginTop: 0, fontSize: 12, textTransform: "uppercase", color: "#646970" }}>Insert from URL</h3>
                <label style={{ display: "block" }}>
                  Image URL
                  <input type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://… or /wp-content/…" style={{ width: "100%", marginTop: 2 }} />
                </label>
                <label style={{ display: "block", marginTop: 8 }}>
                  Alt text
                  <input type="text" value={alt} onChange={(e) => setAlt(e.target.value)} style={{ width: "100%", marginTop: 2 }} />
                </label>
              </>
            )}
          </div>
        </div>
        <footer style={{ borderTop: "1px solid #dcdcde", padding: "10px 16px", display: "flex", justifyContent: "flex-end" }}>
          <button
            type="button"
            className="adm-btn adm-btn-primary adm-btn-large"
            disabled={onPickMany ? many.length < 2 : !sel && !/^(\/|https:\/\/)/.test(url)}
            onClick={() =>
              onPickMany ? onPickMany(many) : onPick?.(sel ? { ...sel, alt } : { id: "url", url, alt, filename: url })
            }
          >
            {button}
          </button>
        </footer>
      </div>
    </div>
  );
}
