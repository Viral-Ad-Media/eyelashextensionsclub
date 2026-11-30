"use client";

import { useEffect, useState } from "react";
import {
  BUTTON_COLORS,
  EMPTY_PRODUCT,
  renderAffiliate,
  renderButton,
  type AffiliateProduct,
  type ButtonBlock,
} from "@/lib/blocks";
import { MediaPicker, type MediaItem } from "./media-picker";

function Modal({ title, onClose, children, footer }: { title: string; onClose: () => void; children: React.ReactNode; footer: React.ReactNode }) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);
  return (
    <div className="adm-modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="adm-modal" role="dialog" aria-modal aria-label={title} style={{ height: "min(760px, 100%)" }}>
        <header>
          <h2>{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" style={{ fontSize: 24, background: "none", border: 0, cursor: "pointer" }}>×</button>
        </header>
        <div style={{ flex: 1, minHeight: 0, overflow: "auto" }}>{children}</div>
        <footer style={{ borderTop: "1px solid #dcdcde", padding: "10px 16px", display: "flex", justifyContent: "flex-end", gap: 8 }}>{footer}</footer>
      </div>
    </div>
  );
}

const field: React.CSSProperties = { display: "block", marginBottom: 12 };
const full: React.CSSProperties = { width: "100%", marginTop: 3 };
const hint: React.CSSProperties = { color: "#646970", fontSize: 12, display: "block", marginTop: 2 };

function Swatches({ value, onChange }: { value: string; onChange: (c: (typeof BUTTON_COLORS)[number]) => void }) {
  const colors: Record<string, string> = { gold: "#e8b923", black: "#1d1a17", pink: "#e7849b", green: "#1f8a4c", blue: "#2563eb" };
  return (
    <div style={{ display: "flex", gap: 6, marginTop: 4 }} role="radiogroup" aria-label="Button color">
      {BUTTON_COLORS.map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={value === c}
          aria-label={c}
          title={c}
          onClick={() => onChange(c)}
          style={{
            width: 28, height: 28, borderRadius: "50%", background: colors[c], cursor: "pointer",
            border: value === c ? "3px solid #2271b1" : "2px solid #fff", boxShadow: "0 0 0 1px #c3c4c7",
          }}
        />
      ))}
    </div>
  );
}

function Segments<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} style={{ display: "flex", marginTop: 4 }}>
      {options.map(([v, l], i) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={value === v}
          onClick={() => onChange(v)}
          style={{
            padding: "4px 10px", fontSize: 13, cursor: "pointer",
            border: "1px solid #8c8f94", marginLeft: i ? -1 : 0,
            background: value === v ? "#2271b1" : "#fff", color: value === v ? "#fff" : "#1d2327",
            borderRadius: i === 0 ? "3px 0 0 3px" : i === options.length - 1 ? "0 3px 3px 0" : 0,
          }}
        >
          {l}
        </button>
      ))}
    </div>
  );
}

/** Builds (or edits) an affiliate product box with a live preview. */
export function AffiliateBuilder({
  initial,
  media,
  onInsert,
  onClose,
}: {
  initial?: AffiliateProduct | null;
  media: MediaItem[];
  onInsert: (html: string) => void;
  onClose: () => void;
}) {
  const [p, setP] = useState<AffiliateProduct>(initial ?? EMPTY_PRODUCT);
  const [picking, setPicking] = useState(false);
  const set = <K extends keyof AffiliateProduct>(k: K, v: AffiliateProduct[K]) => setP((c) => ({ ...c, [k]: v }));
  const urlOk = /^https?:\/\//i.test(p.url.trim());
  const ready = p.name.trim() && urlOk;

  return (
    <>
      <Modal
        title={initial ? "Edit affiliate product" : "Add affiliate product"}
        onClose={onClose}
        footer={
          <>
            <button type="button" className="adm-btn" onClick={onClose}>Cancel</button>
            <button type="button" className="adm-btn adm-btn-primary adm-btn-large" disabled={!ready} onClick={() => onInsert(renderAffiliate(p))}>
              {initial ? "Update product" : "Insert product"}
            </button>
          </>
        }
      >
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 360px) minmax(0, 1fr)", minHeight: "100%" }} className="adm-builder">
          <div style={{ padding: 16, borderRight: "1px solid #dcdcde" }}>
            <h3 style={{ margin: "0 0 10px", fontSize: 13, textTransform: "uppercase", color: "#646970" }}>Product</h3>
            <label style={field}>
              Product name *
              <input type="text" value={p.name} onChange={(e) => set("name", e.target.value)} style={full} />
            </label>
            <label style={field}>
              Product URL (affiliate link) *
              <input type="url" value={p.url} placeholder="https://www.amazon.com/dp/…?tag=…" onChange={(e) => set("url", e.target.value)} style={full} />
              <span style={hint}>Used on the image, the name and the button. Marked as sponsored automatically.</span>
              {p.url && !urlOk && <span style={{ ...hint, color: "#b32d2e" }}>Start the link with https://</span>}
            </label>
            <div style={field}>
              Product image
              <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 4 }}>
                {p.image && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.image} alt="" style={{ width: 48, height: 48, objectFit: "contain", border: "1px solid #dcdcde", background: "#fff" }} />
                )}
                <button type="button" className="adm-btn" onClick={() => setPicking(true)}>{p.image ? "Replace image" : "Choose image"}</button>
                {p.image && <button type="button" className="adm-link-danger" onClick={() => set("image", "")}>Remove</button>}
              </div>
            </div>
            <label style={field}>
              Image alt text
              <input type="text" value={p.imageAlt} placeholder={p.name} onChange={(e) => set("imageAlt", e.target.value)} style={full} />
            </label>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <label style={field}>
                Price
                <input type="text" value={p.price} placeholder="$24.99" onChange={(e) => set("price", e.target.value)} style={full} />
              </label>
              <label style={field}>
                Rating (0 to 5)
                <input type="number" min={0} max={5} step={0.5} value={p.rating} onChange={(e) => set("rating", Number(e.target.value))} style={full} />
              </label>
            </div>
            <label style={field}>
              Badge
              <input type="text" value={p.badge} placeholder="Top pick, Best value…" onChange={(e) => set("badge", e.target.value)} style={full} />
            </label>
            <label style={field}>
              Short description
              <textarea rows={3} value={p.description} onChange={(e) => set("description", e.target.value)} style={full} />
            </label>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <label style={field}>
                Pros (one per line)
                <textarea rows={4} value={p.pros.join("\n")} onChange={(e) => set("pros", e.target.value.split("\n"))} style={full} />
              </label>
              <label style={field}>
                Cons (one per line)
                <textarea rows={4} value={p.cons.join("\n")} onChange={(e) => set("cons", e.target.value.split("\n"))} style={full} />
              </label>
            </div>

            <h3 style={{ margin: "8px 0 10px", fontSize: 13, textTransform: "uppercase", color: "#646970" }}>Design</h3>
            <div style={field}>
              Layout
              <Segments label="Layout" value={p.layout} onChange={(v) => set("layout", v)} options={[["horizontal", "Wide"], ["vertical", "Card"], ["compact", "Compact"]]} />
            </div>
            <div style={field}>
              Frame
              <Segments label="Frame" value={p.border} onChange={(v) => set("border", v)} options={[["subtle", "Soft"], ["bold", "Bold"], ["highlight", "Highlight"], ["none", "Flat"]]} />
            </div>
            <label style={field}>
              Button text
              <input type="text" value={p.buttonText} onChange={(e) => set("buttonText", e.target.value)} style={full} />
            </label>
            <div style={field}>
              Button color
              <Swatches value={p.buttonColor} onChange={(c) => set("buttonColor", c)} />
            </div>
          </div>
          <div style={{ padding: 16, background: "#faf6f0" }}>
            <h3 style={{ margin: "0 0 10px", fontSize: 13, textTransform: "uppercase", color: "#646970" }}>Preview</h3>
            <div className="adm-visual" style={{ minHeight: 0, maxHeight: "none", padding: "8px 4px", overflow: "visible" }} dangerouslySetInnerHTML={{ __html: renderAffiliate(p) }} />
            <p style={hint}>Shown exactly like this in the post. On phones the wide layout stacks into a card.</p>
          </div>
        </div>
      </Modal>
      {picking && (
        <MediaPicker
          items={media}
          title="Product image"
          button="Use this image"
          onClose={() => setPicking(false)}
          onPick={(m) => {
            setP((c) => ({ ...c, image: m.url, imageAlt: c.imageAlt || m.alt }));
            setPicking(false);
          }}
        />
      )}
    </>
  );
}

/** A call-to-action button. */
export function ButtonBuilder({ onInsert, onClose }: { onInsert: (html: string) => void; onClose: () => void }) {
  const [b, setB] = useState<ButtonBlock>({ text: "Shop now", url: "", color: "gold", size: "medium", align: "center", sponsored: false });
  const set = <K extends keyof ButtonBlock>(k: K, v: ButtonBlock[K]) => setB((c) => ({ ...c, [k]: v }));
  const ok = /^(https?:\/\/|\/)/i.test(b.url.trim());
  return (
    <Modal
      title="Add button"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="adm-btn" onClick={onClose}>Cancel</button>
          <button type="button" className="adm-btn adm-btn-primary adm-btn-large" disabled={!ok || !b.text.trim()} onClick={() => onInsert(renderButton(b))}>Insert button</button>
        </>
      }
    >
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 360px) minmax(0, 1fr)" }} className="adm-builder">
        <div style={{ padding: 16, borderRight: "1px solid #dcdcde" }}>
          <label style={field}>Button text<input type="text" value={b.text} onChange={(e) => set("text", e.target.value)} style={full} /></label>
          <label style={field}>
            Link
            <input type="text" value={b.url} placeholder="https://… or /a-post-on-this-site/" onChange={(e) => set("url", e.target.value)} style={full} />
          </label>
          <label style={{ ...field, display: "flex", gap: 6, alignItems: "center" }}>
            <input type="checkbox" checked={b.sponsored} onChange={(e) => set("sponsored", e.target.checked)} /> Affiliate or paid link (marks it sponsored)
          </label>
          <div style={field}>Color<Swatches value={b.color} onChange={(c) => set("color", c)} /></div>
          <div style={field}>Size<Segments label="Size" value={b.size} onChange={(v) => set("size", v)} options={[["small", "Small"], ["medium", "Medium"], ["large", "Large"]]} /></div>
          <div style={field}>Alignment<Segments label="Alignment" value={b.align} onChange={(v) => set("align", v)} options={[["left", "Left"], ["center", "Center"], ["right", "Right"]]} /></div>
        </div>
        <div style={{ padding: 16, background: "#faf6f0" }}>
          <h3 style={{ margin: "0 0 10px", fontSize: 13, textTransform: "uppercase", color: "#646970" }}>Preview</h3>
          <div className="adm-visual" style={{ minHeight: 0, padding: 8 }} dangerouslySetInnerHTML={{ __html: renderButton(b) }} />
        </div>
      </div>
    </Modal>
  );
}
