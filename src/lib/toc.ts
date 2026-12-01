import { slugify } from "./sanitize";

export type TocHeading = { id: string; text: string; level: 2 | 3 };

const HEADING = /<(h2|h3)(\s[^>]*)?>([\s\S]*?)<\/\1>/gi;

function decodeEntities(s: string) {
  return s
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

/**
 * Gives every h2 and h3 in a post body an id (so it can be linked to) and returns the list
 * of headings for the table of contents. Post HTML is sanitized on save and has no ids,
 * so they are added here at render time. A heading that already has an id keeps it.
 */
export function withHeadingIds(html: string): { html: string; headings: TocHeading[] } {
  const headings: TocHeading[] = [];
  const used = new Set<string>();
  const out = html.replace(HEADING, (match, tag: string, attrs: string | undefined, inner: string) => {
    const text = decodeEntities(inner.replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();
    if (!text) return match;
    const existing = attrs?.match(/\sid="([^"]+)"/)?.[1];
    let id = existing ?? (slugify(text).slice(0, 60) || "section");
    if (!existing) {
      const base = id;
      for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
    }
    used.add(id);
    headings.push({ id, text, level: tag.toLowerCase() === "h2" ? 2 : 3 });
    return existing ? match : `<${tag}${attrs ?? ""} id="${id}">${inner}</${tag}>`;
  });
  return { html: out, headings };
}
