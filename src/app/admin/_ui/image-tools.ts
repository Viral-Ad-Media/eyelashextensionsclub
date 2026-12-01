/**
 * Browser-side image helpers for the media screens. Big photos are scaled down before upload,
 * like WordPress's "big image" threshold: longest side 2560 px, and under 4 MB so the request
 * fits the server's body limit. Editing (rotate, flip, crop, scale) happens on a canvas.
 */

export const MAX_BYTES = 3.9 * 1024 * 1024;
export const MAX_SIDE = 2560;

export type Transform = {
  /** Clockwise quarter turns: 0, 90, 180 or 270. */
  rotate: 0 | 90 | 180 | 270;
  flipH: boolean;
  flipV: boolean;
  /** Crop as fractions of the rotated image, or null for the whole image. */
  crop: { x: number; y: number; w: number; h: number } | null;
  /** Output width in pixels, or null to keep the cropped size. */
  width: number | null;
};

export const NO_TRANSFORM: Transform = { rotate: 0, flipH: false, flipV: false, crop: null, width: null };

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("This image could not be opened."));
    img.src = src;
  });
}

/** The image after rotation and flips, at full size. */
export function orient(img: HTMLImageElement, t: Pick<Transform, "rotate" | "flipH" | "flipV">): HTMLCanvasElement {
  const side = t.rotate === 90 || t.rotate === 270;
  const c = document.createElement("canvas");
  c.width = side ? img.naturalHeight : img.naturalWidth;
  c.height = side ? img.naturalWidth : img.naturalHeight;
  const ctx = c.getContext("2d")!;
  ctx.translate(c.width / 2, c.height / 2);
  ctx.rotate((t.rotate * Math.PI) / 180);
  ctx.scale(t.flipH ? -1 : 1, t.flipV ? -1 : 1);
  ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
  return c;
}

/** Applies a full transform and returns the result as a canvas. */
export function render(img: HTMLImageElement, t: Transform): HTMLCanvasElement {
  const o = orient(img, t);
  const cr = t.crop ?? { x: 0, y: 0, w: 1, h: 1 };
  const sx = Math.round(cr.x * o.width);
  const sy = Math.round(cr.y * o.height);
  const sw = Math.max(1, Math.round(cr.w * o.width));
  const sh = Math.max(1, Math.round(cr.h * o.height));
  const outW = Math.max(1, Math.round(t.width && t.width < sw ? t.width : sw));
  const outH = Math.max(1, Math.round((sh * outW) / sw));
  const c = document.createElement("canvas");
  c.width = outW;
  c.height = outH;
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(o, sx, sy, sw, sh, 0, 0, outW, outH);
  return c;
}

function toBlob(c: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not encode the image."))), type, quality));
}

/**
 * Encodes a canvas, keeping PNG for small graphics with transparency and otherwise using WebP
 * (falling back to JPEG), stepping the quality and size down until it fits under MAX_BYTES.
 */
export async function encode(c: HTMLCanvasElement, preferPng: boolean): Promise<Blob> {
  if (preferPng) {
    const png = await toBlob(c, "image/png");
    if (png.size <= MAX_BYTES) return png;
  }
  let canvas = c;
  for (let attempt = 0; attempt < 6; attempt++) {
    for (const q of [0.86, 0.78, 0.7]) {
      let blob = await toBlob(canvas, "image/webp", q);
      if (blob.type !== "image/webp") blob = await toBlob(canvas, "image/jpeg", q);
      if (blob.size <= MAX_BYTES) return blob;
    }
    // Still too big: shrink by 20% and try again.
    const smaller = document.createElement("canvas");
    smaller.width = Math.round(canvas.width * 0.8);
    smaller.height = Math.round(canvas.height * 0.8);
    smaller.getContext("2d")!.drawImage(canvas, 0, 0, smaller.width, smaller.height);
    canvas = smaller;
  }
  throw new Error("This image is too large to upload, even after resizing.");
}

const EXT: Record<string, string> = { "image/webp": "webp", "image/jpeg": "jpg", "image/png": "png" };

/**
 * Returns the file unchanged when it is already small enough, otherwise a scaled-down copy.
 * GIFs are never re-encoded (that would drop their animation).
 */
export async function prepareUpload(file: File): Promise<File> {
  if (file.type === "image/gif") return file;
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const longest = Math.max(img.naturalWidth, img.naturalHeight);
    if (file.size <= MAX_BYTES && longest <= MAX_SIDE) return file;
    const scale = Math.min(1, MAX_SIDE / longest);
    const c = render(img, { ...NO_TRANSFORM, width: Math.round(img.naturalWidth * scale) });
    const blob = await encode(c, file.type === "image/png" && c.width * c.height <= 1_000_000);
    const base = file.name.replace(/\.[^.]+$/, "");
    return new File([blob], `${base}-scaled.${EXT[blob.type] ?? "jpg"}`, { type: blob.type });
  } finally {
    URL.revokeObjectURL(url);
  }
}
