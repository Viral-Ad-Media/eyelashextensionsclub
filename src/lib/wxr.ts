/**
 * WordPress eXtended RSS (WXR), the file format of WordPress's Tools > Export and Tools > Import.
 * buildWxr writes posts and pages in a file WordPress itself can import (Rank Math fields
 * included). parseWxr reads files exported from WordPress, Rank Math or Yoast SEO data
 * included. Pure TypeScript: parseWxr runs in the browser so big files never hit the
 * server's upload limit.
 */
import { XMLParser } from "fast-xml-parser";

export type WxrCategory = { slug: string; name: string; description: string };

export type WxrItem = {
  title: string;
  slug: string;
  type: "post" | "page";
  status: "published" | "draft" | "trash";
  content: string;
  excerpt: string;
  /** ISO date. */
  date: string;
  categories: string[];
  seoTitle: string;
  seoDescription: string;
  focusKeyword: string;
  coverImage: string;
  coverImageAlt: string;
};

export type WxrPost = Omit<WxrItem, "date"> & { id: number; date: Date; author: string };

const cdata = (s: string) => `<![CDATA[${s.replace(/]]>/g, "]]]]><![CDATA[>")}]]>`;
const x = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const wpDate = (d: Date) => d.toISOString().slice(0, 19).replace("T", " ");

export function buildWxr(opts: { siteName: string; siteUrl: string; description: string; categories: WxrCategory[]; posts: WxrPost[] }) {
  const base = opts.siteUrl.replace(/\/$/, "");
  const meta = (k: string, v: string) =>
    v ? `\n\t\t<wp:postmeta>\n\t\t\t<wp:meta_key>${cdata(k)}</wp:meta_key>\n\t\t\t<wp:meta_value>${cdata(v)}</wp:meta_value>\n\t\t</wp:postmeta>` : "";
  const cats = opts.categories
    .map((c, i) => `\t<wp:category>\n\t\t<wp:term_id>${i + 1}</wp:term_id>\n\t\t<wp:category_nicename>${cdata(c.slug)}</wp:category_nicename>\n\t\t<wp:category_parent>${cdata("")}</wp:category_parent>\n\t\t<wp:cat_name>${cdata(c.name)}</wp:cat_name>\n\t\t<wp:category_description>${cdata(c.description)}</wp:category_description>\n\t</wp:category>`)
    .join("\n");
  const names = new Map(opts.categories.map((c) => [c.slug, c.name]));
  const items = opts.posts
    .map((p) => {
      const status = p.status === "published" ? "publish" : p.status;
      return `\t<item>
\t\t<title>${cdata(p.title)}</title>
\t\t<link>${x(`${base}/${p.slug}/`)}</link>
\t\t<pubDate>${p.date.toUTCString()}</pubDate>
\t\t<dc:creator>${cdata(p.author)}</dc:creator>
\t\t<guid isPermaLink="false">${x(`${base}/?p=${p.id}`)}</guid>
\t\t<description></description>
\t\t<content:encoded>${cdata(p.content)}</content:encoded>
\t\t<excerpt:encoded>${cdata(p.excerpt)}</excerpt:encoded>
\t\t<wp:post_id>${p.id}</wp:post_id>
\t\t<wp:post_date>${cdata(wpDate(p.date))}</wp:post_date>
\t\t<wp:post_date_gmt>${cdata(wpDate(p.date))}</wp:post_date_gmt>
\t\t<wp:comment_status>${cdata("closed")}</wp:comment_status>
\t\t<wp:ping_status>${cdata("closed")}</wp:ping_status>
\t\t<wp:post_name>${cdata(p.slug)}</wp:post_name>
\t\t<wp:status>${cdata(status)}</wp:status>
\t\t<wp:post_parent>0</wp:post_parent>
\t\t<wp:menu_order>0</wp:menu_order>
\t\t<wp:post_type>${cdata(p.type)}</wp:post_type>
\t\t<wp:post_password>${cdata("")}</wp:post_password>
\t\t<wp:is_sticky>0</wp:is_sticky>${p.categories.map((c) => `\n\t\t<category domain="category" nicename="${x(c)}">${cdata(names.get(c) ?? c)}</category>`).join("")}${meta("rank_math_title", p.seoTitle)}${meta("rank_math_description", p.seoDescription)}${meta("rank_math_focus_keyword", p.focusKeyword)}${meta("_lash_cover_image", p.coverImage)}${meta("_lash_cover_image_alt", p.coverImageAlt)}
\t</item>`;
    })
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8" ?>
<!-- This is a WordPress eXtended RSS file. Import it from Tools > Import on this site or on a WordPress site. -->
<rss version="2.0"
\txmlns:excerpt="http://wordpress.org/export/1.2/excerpt/"
\txmlns:content="http://purl.org/rss/1.0/modules/content/"
\txmlns:wfw="http://wellformedweb.org/CommentAPI/"
\txmlns:dc="http://purl.org/dc/elements/1.1/"
\txmlns:wp="http://wordpress.org/export/1.2/"
>
<channel>
\t<title>${x(opts.siteName)}</title>
\t<link>${x(base)}</link>
\t<description>${x(opts.description)}</description>
\t<pubDate>${new Date().toUTCString()}</pubDate>
\t<language>en-US</language>
\t<wp:wxr_version>1.2</wp:wxr_version>
\t<wp:base_site_url>${x(base)}</wp:base_site_url>
\t<wp:base_blog_url>${x(base)}</wp:base_blog_url>
${cats}
${items}
</channel>
</rss>
`;
}

type Node = Record<string, unknown>;
const arr = <T,>(v: T | T[] | undefined): T[] => (v === undefined ? [] : Array.isArray(v) ? v : [v]);
const txt = (v: unknown): string => {
  if (v === undefined || v === null) return "";
  if (typeof v === "object") {
    const o = v as Node;
    if ("#text" in o) return String(o["#text"] ?? "");
    return "";
  }
  return String(v);
};

/** WordPress stores posts with blank lines instead of <p> tags; turn them into paragraphs. */
export function autop(html: string): string {
  if (/<p[\s>]/i.test(html)) return html;
  const block = /^\s*<(h[1-6]|ul|ol|li|table|blockquote|figure|div|pre|hr|img|iframe|!--)/i;
  return html
    .replace(/\r\n/g, "\n")
    .replace(/<!--\s*\/?wp:[^>]*-->/g, "")
    .split(/\n\s*\n/)
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .map((chunk) => (block.test(chunk) ? chunk : `<p>${chunk.replace(/\n/g, "<br>")}</p>`))
    .join("\n");
}

export function parseWxr(xml: string): { categories: WxrCategory[]; items: WxrItem[]; skipped: number } {
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "@",
    cdataPropName: false,
    parseTagValue: false,
    trimValues: false,
    processEntities: true,
  });
  const doc = parser.parse(xml) as Node;
  const channel = (doc.rss as Node | undefined)?.channel as Node | undefined;
  if (!channel) throw new Error("This doesn't look like a WordPress export file (no <rss><channel>).");

  const categories: WxrCategory[] = arr(channel["wp:category"] as Node[]).map((c) => ({
    slug: txt(c["wp:category_nicename"]).trim(),
    name: txt(c["wp:cat_name"]).trim(),
    description: txt(c["wp:category_description"]).trim(),
  })).filter((c) => c.slug && c.name);

  const rawItems = arr(channel.item as Node[]);
  // Attachments: map their ids to file URLs so featured images can be carried over.
  const attachments = new Map<string, { url: string; alt: string }>();
  for (const it of rawItems) {
    if (txt(it["wp:post_type"]) !== "attachment") continue;
    const metas = arr(it["wp:postmeta"] as Node[]);
    const alt = txt(metas.find((m) => txt(m["wp:meta_key"]) === "_wp_attachment_image_alt")?.["wp:meta_value"]);
    attachments.set(txt(it["wp:post_id"]), { url: txt(it["wp:attachment_url"]) || txt(it.guid), alt });
  }

  const items: WxrItem[] = [];
  let skipped = 0;
  for (const it of rawItems) {
    const type = txt(it["wp:post_type"]);
    if (type !== "post" && type !== "page") {
      if (type !== "attachment") skipped++;
      continue;
    }
    const wpStatus = txt(it["wp:status"]);
    if (wpStatus === "auto-draft" || wpStatus === "inherit") {
      skipped++;
      continue;
    }
    const metas = new Map(arr(it["wp:postmeta"] as Node[]).map((m) => [txt(m["wp:meta_key"]), txt(m["wp:meta_value"])]));
    const m = (...keys: string[]) => keys.map((k) => metas.get(k) ?? "").find((v) => v.trim())?.trim() ?? "";
    const thumb = attachments.get(m("_thumbnail_id"));
    const gmt = txt(it["wp:post_date_gmt"]);
    const local = txt(it["wp:post_date"]);
    const dateStr = gmt && !gmt.startsWith("0000") ? `${gmt.replace(" ", "T")}Z` : local ? local.replace(" ", "T") : "";
    const date = dateStr && !Number.isNaN(Date.parse(dateStr)) ? new Date(dateStr).toISOString() : new Date().toISOString();
    const title = txt(it.title).trim();
    items.push({
      title: title || "(no title)",
      slug: txt(it["wp:post_name"]).trim(),
      type,
      status: wpStatus === "publish" ? "published" : wpStatus === "trash" ? "trash" : "draft",
      content: autop(txt(it["content:encoded"])),
      excerpt: txt(it["excerpt:encoded"]).trim(),
      date,
      categories: arr(it.category as Node[])
        .filter((c) => typeof c === "object" && c["@domain"] === "category")
        .map((c) => String(c["@nicename"] ?? "").trim())
        .filter(Boolean),
      // Rank Math stores %title% style variables; those can't be used here, so they are dropped.
      seoTitle: /%/.test(m("rank_math_title", "_yoast_wpseo_title")) ? "" : m("rank_math_title", "_yoast_wpseo_title"),
      seoDescription: /%/.test(m("rank_math_description", "_yoast_wpseo_metadesc")) ? "" : m("rank_math_description", "_yoast_wpseo_metadesc"),
      focusKeyword: m("rank_math_focus_keyword", "_yoast_wpseo_focuskw"),
      coverImage: m("_lash_cover_image") || thumb?.url || "",
      coverImageAlt: m("_lash_cover_image_alt") || thumb?.alt || "",
    });
  }
  return { categories, items, skipped };
}
