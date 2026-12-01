/**
 * Content blocks the admin editor can insert: affiliate product boxes, buttons, columns and
 * galleries. Each one is plain HTML with "aff-" / "blk-" classes, which lib/sanitize.ts allows
 * and globals.css styles inside .prose-lash (and inside the admin editor's visual mode).
 *
 * An affiliate box also keeps its settings as JSON in data-aff, so the editor can reopen it
 * in the builder and change it later. Pure TypeScript: runs in the browser and on the server.
 */

export const BUTTON_COLORS = ["gold", "black", "pink", "green", "blue"] as const;
export type ButtonColor = (typeof BUTTON_COLORS)[number];

export type AffiliateProduct = {
  name: string;
  url: string;
  image: string;
  imageAlt: string;
  price: string;
  badge: string;
  /** 0 to 5, halves allowed; 0 hides the stars. */
  rating: number;
  description: string;
  pros: string[];
  cons: string[];
  buttonText: string;
  buttonColor: ButtonColor;
  layout: "horizontal" | "vertical" | "compact";
  border: "subtle" | "bold" | "highlight" | "none";
};

export const EMPTY_PRODUCT: AffiliateProduct = {
  name: "",
  url: "",
  image: "",
  imageAlt: "",
  price: "",
  badge: "",
  rating: 0,
  description: "",
  pros: [],
  cons: [],
  buttonText: "Check price",
  buttonColor: "gold",
  layout: "horizontal",
  border: "subtle",
};

export function esc(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** Only site paths and http(s) links; anything else becomes "#". */
export function safeUrl(u: string) {
  const v = u.trim();
  return /^(https?:\/\/|\/)/i.test(v) && !v.startsWith("//") ? v : "#";
}

function stars(rating: number) {
  const r = Math.max(0, Math.min(5, Math.round(rating * 2) / 2));
  if (!r) return "";
  const full = Math.floor(r);
  const half = r - full >= 0.5;
  return `<span class="aff-stars" aria-label="Rated ${r} out of 5">${"★".repeat(full)}${half ? "☆" : ""}${"☆".repeat(5 - full - (half ? 1 : 0))}<span class="aff-rating-num"> ${r}/5</span></span>`;
}

export function renderAffiliate(p: AffiliateProduct): string {
  const url = esc(safeUrl(p.url));
  const rel = 'rel="sponsored nofollow noopener"';
  const json = esc(JSON.stringify(p));
  const parts: string[] = [];
  parts.push(`<div class="aff-box aff-layout-${p.layout} aff-border-${p.border}" data-aff="${json}">`);
  if (p.badge) parts.push(`<span class="aff-badge">${esc(p.badge)}</span>`);
  if (p.image) {
    parts.push(
      `<div class="aff-media"><a href="${url}" ${rel} target="_blank"><img src="${esc(safeUrl(p.image))}" alt="${esc(p.imageAlt || p.name)}"></a></div>`,
    );
  }
  parts.push(`<div class="aff-body">`);
  parts.push(`<p class="aff-title"><a href="${url}" ${rel} target="_blank">${esc(p.name || "Product name")}</a></p>`);
  const meta = [stars(p.rating), p.price ? `<span class="aff-price">${esc(p.price)}</span>` : ""].filter(Boolean).join(" ");
  if (meta) parts.push(`<p class="aff-meta">${meta}</p>`);
  if (p.description) parts.push(`<p class="aff-desc">${esc(p.description)}</p>`);
  const pros = p.pros.filter((x) => x.trim());
  const cons = p.cons.filter((x) => x.trim());
  if (pros.length || cons.length) {
    parts.push(`<div class="aff-procon">`);
    if (pros.length) parts.push(`<ul class="aff-pros">${pros.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`);
    if (cons.length) parts.push(`<ul class="aff-cons">${cons.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`);
    parts.push(`</div>`);
  }
  parts.push(
    `<p class="aff-cta"><a class="blk-btn blk-btn-${p.buttonColor}" href="${url}" ${rel} target="_blank">${esc(p.buttonText || "Check price")}</a></p>`,
  );
  parts.push(`</div></div>`);
  return parts.join("");
}

export function parseAffiliate(json: string | null | undefined): AffiliateProduct | null {
  if (!json) return null;
  try {
    const v = JSON.parse(json);
    if (!v || typeof v !== "object") return null;
    const p = { ...EMPTY_PRODUCT, ...v } as AffiliateProduct;
    p.pros = Array.isArray(p.pros) ? p.pros.map(String) : [];
    p.cons = Array.isArray(p.cons) ? p.cons.map(String) : [];
    p.rating = Number(p.rating) || 0;
    if (!BUTTON_COLORS.includes(p.buttonColor)) p.buttonColor = "gold";
    if (!["horizontal", "vertical", "compact"].includes(p.layout)) p.layout = "horizontal";
    if (!["subtle", "bold", "highlight", "none"].includes(p.border)) p.border = "subtle";
    return p;
  } catch {
    return null;
  }
}

export type ButtonBlock = {
  text: string;
  url: string;
  color: ButtonColor;
  size: "small" | "medium" | "large";
  align: "left" | "center" | "right";
  sponsored: boolean;
};

export function renderButton(b: ButtonBlock): string {
  const external = /^https?:\/\//i.test(b.url);
  const rel = b.sponsored ? ' rel="sponsored nofollow noopener"' : "";
  const target = external ? ' target="_blank"' : "";
  return `<p class="blk-buttons blk-align-${b.align}"><a class="blk-btn blk-btn-${b.color} blk-btn-${b.size}" href="${esc(safeUrl(b.url))}"${rel}${target}>${esc(b.text || "Click here")}</a></p>`;
}

export function renderColumns(n: 2 | 3): string {
  const col = (i: number) => `<div class="blk-col"><h3>Column ${i}</h3><p>Write something here.</p></div>`;
  return `<div class="blk-columns blk-columns-${n}">${Array.from({ length: n }, (_, i) => col(i + 1)).join("")}</div><p></p>`;
}

export function renderGallery(images: { url: string; alt: string }[], columns: 2 | 3 | 4): string {
  const items = images
    .map((m) => `<figure class="blk-gallery-item"><img src="${esc(safeUrl(m.url))}" alt="${esc(m.alt)}"></figure>`)
    .join("");
  return `<div class="blk-gallery blk-gallery-${columns}">${items}</div><p></p>`;
}
