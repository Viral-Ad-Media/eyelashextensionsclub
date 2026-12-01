import sanitizeHtml from "sanitize-html";

/**
 * Every piece of post HTML goes through here before it is stored.
 * No scripts, iframes, inline event handlers or style attributes survive,
 * and links/images must be http(s) or site-relative.
 */
export function sanitizeContent(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: [
      "h2", "h3", "h4", "p", "br", "hr", "strong", "em", "b", "i", "u", "s",
      "a", "ul", "ol", "li", "blockquote", "figure", "figcaption", "img",
      "table", "thead", "tbody", "tr", "th", "td", "code", "pre", "span", "div",
    ],
    allowedAttributes: {
      a: ["href", "title", "rel", "target"],
      img: ["src", "alt", "width", "height", "loading"],
      th: ["scope"],
      td: ["colspan", "rowspan"],
      span: ["aria-label"],
      // Affiliate boxes keep their builder settings as JSON so the editor can reopen them.
      div: ["data-aff"],
    },
    // Only the editor's own block classes (lib/blocks.ts); any other class is dropped.
    allowedClasses: {
      div: ["aff-*", "blk-*"],
      p: ["aff-*", "blk-*"],
      span: ["aff-*"],
      a: ["blk-*"],
      ul: ["aff-*"],
      figure: ["blk-*"],
    },
    allowedSchemes: ["http", "https", "mailto"],
    allowProtocolRelative: false,
    transformTags: {
      a: (tagName, attribs) => {
        const external = /^https?:\/\//.test(attribs.href ?? "");
        if (!external) return { tagName, attribs };
        // External links open in a new tab without access to this page. They stay "followed"
        // unless the author marked them nofollow, sponsored or ugc: SEO checks reward linking
        // to at least one trustworthy source, and affiliate links should be marked sponsored.
        const kept = (attribs.rel ?? "")
          .toLowerCase()
          .split(/\s+/)
          .filter((r) => ["nofollow", "sponsored", "ugc"].includes(r));
        return {
          tagName,
          attribs: { ...attribs, rel: ["noopener", "noreferrer", ...kept].join(" "), target: "_blank" },
        };
      },
      img: (tagName, attribs) => ({
        tagName,
        attribs: { ...attribs, loading: "lazy" },
      }),
    },
  });
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
}
