"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { uploadOne } from "../actions";
import { NO_TRANSFORM, encode, loadImage, orient, render, type Transform } from "../_ui/image-tools";

type Crop = NonNullable<Transform["crop"]>;
const RATIOS: [string, number | null][] = [["Free", null], ["1:1", 1], ["4:3", 4 / 3], ["3:2", 3 / 2], ["16:9", 16 / 9]];

/** "Edit Image" in the media library: rotate, flip, crop and scale, saved as a new copy. */
export function ImageEditor({ src, filename, alt }: { src: string; filename: string; alt: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [t, setT] = useState<Transform>(NO_TRANSFORM);
  const [ratio, setRatio] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!open || img) return;
    loadImage(src).then(setImg, (e: Error) => setError(e.message));
  }, [open, img, src]);

  // Draw the rotated and flipped image; the crop box is an overlay on top of it.
  useEffect(() => {
    if (!img || !canvas.current) return;
    const o = orient(img, t);
    const c = canvas.current;
    c.width = o.width;
    c.height = o.height;
    c.getContext("2d")!.drawImage(o, 0, 0);
  }, [img, t.rotate, t.flipH, t.flipV]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open]);

  const oriented = img ? (t.rotate % 180 ? { w: img.naturalHeight, h: img.naturalWidth } : { w: img.naturalWidth, h: img.naturalHeight }) : { w: 1, h: 1 };
  const crop = t.crop;
  const cropPx = crop ? { w: Math.round(crop.w * oriented.w), h: Math.round(crop.h * oriented.h) } : oriented;
  const outW = t.width && t.width < cropPx.w ? t.width : cropPx.w;
  const outH = Math.round((cropPx.h * outW) / cropPx.w);

  const point = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
  };
  const boxFrom = (a: { x: number; y: number }, b: { x: number; y: number }): Crop => {
    let w = Math.abs(b.x - a.x);
    let h = Math.abs(b.y - a.y);
    if (ratio) {
      // Keep the chosen aspect ratio in pixels, not in fractions of a non-square image.
      const hFromW = (w * oriented.w) / ratio / oriented.h;
      if (hFromW <= h || !h) h = hFromW;
      else w = (h * oriented.h * ratio) / oriented.w;
    }
    let x = b.x < a.x ? a.x - w : a.x;
    let y = b.y < a.y ? a.y - h : a.y;
    x = Math.max(0, Math.min(x, 1 - w));
    y = Math.max(0, Math.min(y, 1 - h));
    return { x, y, w: Math.min(w, 1), h: Math.min(h, 1) };
  };
  const set = (p: Partial<Transform>) => setT((c) => ({ ...c, ...p }));
  const turn = (d: 90 | -90) => setT((c) => ({ ...c, rotate: (((c.rotate + d + 360) % 360) as Transform["rotate"]), crop: null, width: null }));

  async function save() {
    if (!img) return;
    setBusy(true);
    setError(null);
    try {
      const c = render(img, t);
      const blob = await encode(c, /\.png$/i.test(filename) && c.width * c.height <= 1_000_000);
      const fd = new FormData();
      fd.set("file", new File([blob], filename, { type: blob.type }));
      fd.set("name", `${filename.replace(/\.[^.]+$/, "")}-edited`);
      fd.set("alt", alt);
      const res = await uploadOne(fd);
      if ("error" in res) throw new Error(res.error);
      setOpen(false);
      router.push(`/admin/media/?item=m${res.id}&done=edited`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" className="adm-btn" onClick={() => setOpen(true)} style={{ marginTop: 8 }}>Edit Image</button>
      {open && (
        <div className="adm-modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}>
          <div className="adm-modal" role="dialog" aria-modal aria-label="Edit image" style={{ height: "min(820px, 100%)", maxWidth: 1100 }}>
            <header>
              <h2>Edit Image</h2>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close" style={{ fontSize: 24, background: "none", border: 0, cursor: "pointer" }}>×</button>
            </header>
            <div className="adm-imgedit" style={{ flex: 1, minHeight: 0, display: "grid", gridTemplateColumns: "minmax(0,1fr) 260px", overflow: "auto" }}>
              <div style={{ padding: 16, background: "#f0f0f1", display: "flex", flexDirection: "column", alignItems: "center", gap: 10, minHeight: 0 }}>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <button type="button" className="adm-btn" onClick={() => turn(-90)} title="Rotate left">⟲ Rotate left</button>
                  <button type="button" className="adm-btn" onClick={() => turn(90)} title="Rotate right">⟳ Rotate right</button>
                  <button type="button" className="adm-btn" aria-pressed={t.flipH} onClick={() => set({ flipH: !t.flipH })}>⇋ Flip horizontal</button>
                  <button type="button" className="adm-btn" aria-pressed={t.flipV} onClick={() => set({ flipV: !t.flipV })}>⇵ Flip vertical</button>
                </div>
                {!img && !error && <p>Loading image…</p>}
                <div style={{ position: "relative", lineHeight: 0, maxWidth: "100%", touchAction: "none", display: img ? "block" : "none" }}>
                  <canvas
                    ref={canvas}
                    aria-label="Drag on the image to select the area to keep"
                    style={{ maxWidth: "100%", maxHeight: "min(560px, 60vh)", cursor: "crosshair", display: "block" }}
                    onPointerDown={(e) => {
                      (e.target as HTMLElement).setPointerCapture(e.pointerId);
                      drag.current = point(e);
                      set({ crop: null, width: null });
                    }}
                    onPointerMove={(e) => {
                      if (!drag.current) return;
                      const box = boxFrom(drag.current, point(e));
                      set({ crop: box.w > 0.01 && box.h > 0.01 ? box : null });
                    }}
                    onPointerUp={() => (drag.current = null)}
                  />
                  {crop && (
                    <div
                      aria-hidden
                      style={{
                        position: "absolute", pointerEvents: "none", border: "1px dashed #fff", outline: "1px dashed #000",
                        left: `${crop.x * 100}%`, top: `${crop.y * 100}%`, width: `${crop.w * 100}%`, height: `${crop.h * 100}%`,
                        boxShadow: "0 0 0 9999px rgba(0,0,0,.45)",
                      }}
                    />
                  )}
                </div>
                <p style={{ margin: 0, color: "#50575e", fontSize: 13 }}>Drag across the image to crop it.</p>
              </div>
              <div style={{ padding: 16, borderLeft: "1px solid #dcdcde" }}>
                <h3 style={{ margin: "0 0 8px", fontSize: 14 }}>Crop</h3>
                <div role="radiogroup" aria-label="Aspect ratio" style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                  {RATIOS.map(([l, r]) => (
                    <button
                      key={l}
                      type="button"
                      role="radio"
                      aria-checked={ratio === r}
                      className={`adm-btn adm-btn-small${ratio === r ? " adm-btn-primary" : ""}`}
                      onClick={() => {
                        setRatio(r);
                        if (r) {
                          // Centre the largest box with this ratio as a starting point.
                          const wpx = Math.min(oriented.w, oriented.h * r);
                          const hpx = wpx / r;
                          set({ crop: { x: (1 - wpx / oriented.w) / 2, y: (1 - hpx / oriented.h) / 2, w: wpx / oriented.w, h: hpx / oriented.h }, width: null });
                        }
                      }}
                    >{l}</button>
                  ))}
                </div>
                <p style={{ margin: "8px 0", fontSize: 13, color: "#50575e" }}>
                  Selection: {cropPx.w} × {cropPx.h} px{" "}
                  {crop && <button type="button" className="adm-link" onClick={() => set({ crop: null, width: null })}>Clear</button>}
                </p>
                <h3 style={{ margin: "16px 0 8px", fontSize: 14 }}>Scale</h3>
                <label style={{ display: "block", fontSize: 13 }}>
                  Width (px)
                  <input
                    type="number"
                    min={16}
                    max={cropPx.w}
                    value={outW}
                    onChange={(e) => set({ width: Math.max(16, Math.min(cropPx.w, Number(e.target.value) || cropPx.w)) })}
                    style={{ display: "block", width: 120, marginTop: 3 }}
                  />
                </label>
                <p style={{ margin: "6px 0", fontSize: 13, color: "#50575e" }}>New size: {outW} × {outH} px</p>
                <p style={{ fontSize: 12, color: "#646970", marginTop: 16 }}>
                  Saving keeps the original and adds the edited image to the library as a new file.
                </p>
                {error && <p role="alert" style={{ color: "#b32d2e" }}>{error}</p>}
              </div>
            </div>
            <footer style={{ borderTop: "1px solid #dcdcde", padding: "10px 16px", display: "flex", justifyContent: "space-between", gap: 8 }}>
              <button type="button" className="adm-btn" onClick={() => { setT(NO_TRANSFORM); setRatio(null); }}>Restore original</button>
              <span style={{ display: "flex", gap: 8 }}>
                <button type="button" className="adm-btn" onClick={() => setOpen(false)}>Cancel</button>
                <button type="button" className="adm-btn adm-btn-primary" disabled={!img || busy} onClick={save}>{busy ? "Saving…" : "Save as new image"}</button>
              </span>
            </footer>
          </div>
        </div>
      )}
    </>
  );
}
