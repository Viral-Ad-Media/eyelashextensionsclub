/**
 * On-page SEO analysis for a post, scored 0-100.
 *
 * Modeled on the checks a Rank Math style plugin runs (focus keyword placement, title and
 * description, URL, content length, links, images, readability), plus the stricter rules
 * from the owner's own content pipeline (keyword density targets, short paragraphs, no H1
 * in the body, keyword in the conclusion, secondary keywords used at least twice).
 *
 * Pure TypeScript with no DOM or Node APIs, so the editor runs it live in the browser and the
 * save action runs the exact same code on the server before it allows a post to be published.
 */

export type CheckStatus = "pass" | "warn" | "fail";
export type CheckGroup = "basic" | "additional" | "title" | "readability";

export type SeoCheck = {
  id: string;
  group: CheckGroup;
  status: CheckStatus;
  /** What the check is about, e.g. "Focus keyword in the SEO title". */
  label: string;
  /** The result in plain words, including how to fix it when it doesn't pass. */
  message: string;
  points: number;
  max: number;
};

export type SeoInput = {
  title: string;
  seoTitle?: string | null;
  seoDescription?: string | null;
  excerpt?: string | null;
  slug: string;
  content: string;
  /** Comma-separated; the first is the primary keyword. */
  focusKeyword?: string | null;
  coverImage?: string | null;
  coverImageAlt?: string | null;
  /** This site's host, e.g. "eyelashextensionsclub.com", so its absolute links count as internal. */
  siteHost?: string;
  /** Primary keywords already used by other posts. */
  otherKeywords?: string[];
};

export type SeoResult = {
  score: number;
  checks: SeoCheck[];
  stats: {
    words: number;
    primaryKeyword: string;
    secondaryKeywords: string[];
    keywordCount: number;
    density: number;
    internalLinks: number;
    externalLinks: number;
    images: number;
    longestParagraph: number;
    titleLength: number;
    descriptionLength: number;
  };
};

export const GROUP_LABELS: Record<CheckGroup, string> = {
  basic: "Basic SEO",
  additional: "Additional",
  title: "Title readability",
  readability: "Content readability",
};

/** Limits shared by the snippet editor counters and the checks. */
export const LIMITS = {
  titleMin: 30,
  titleMax: 60,
  descriptionMin: 120,
  descriptionMax: 160,
  urlMax: 75,
  paragraphMaxWords: 120,
  /** Primary keyword density, in percent of all words. */
  densityMin: 1,
  densityIdealMin: 1.7,
  densityIdealMax: 2.2,
  densityMax: 2.5,
};

const POWER_WORDS = [
  "best", "essential", "ultimate", "complete", "proven", "easy", "simple", "quick", "fast",
  "expert", "honest", "secret", "secrets", "guide", "tips", "mistakes", "avoid", "stunning",
  "gorgeous", "beautiful", "perfect", "flawless", "effortless", "natural", "safe", "healthy",
  "affordable", "cheap", "free", "new", "now", "today", "instantly", "must", "never", "always",
  "everything", "need", "know", "truth", "real", "surprising", "amazing", "incredible",
  "powerful", "smart", "genius", "top", "ideal", "dramatic", "bold", "lasting", "long-lasting",
  "pro", "professional", "step-by-step", "beginner", "beginners", "ultimate", "why", "how",
  "worst", "warning", "damage", "risk", "love", "favorite", "popular", "trusted", "guaranteed",
];

/* ---------- text helpers ---------- */

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", "#39": "'" };

function decode(s: string) {
  return s
    .replace(/&(amp|lt|gt|quot|apos|nbsp|#39);/g, (_, e: string) => ENTITIES[e] ?? " ")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&[a-z]+;/gi, " ");
}

export function htmlToText(html: string) {
  return decode(
    html
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
      .replace(/<\/(p|h[1-6]|li|blockquote|figcaption|td|th|tr|div)>/gi, "\n")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/[ \t]+/g, " ")
    .trim();
}

function words(text: string) {
  return text.toLowerCase().match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) ?? [];
}

export function countWords(text: string) {
  return words(text).length;
}

function norm(s: string) {
  return words(s).join(" ");
}

/** Whole-phrase, case-insensitive occurrences of `phrase` in `text`. */
function countPhrase(text: string, phrase: string) {
  const p = norm(phrase);
  if (!p) return 0;
  const hay = ` ${norm(text)} `;
  let n = 0;
  let i = hay.indexOf(` ${p} `);
  while (i !== -1) {
    n++;
    i = hay.indexOf(` ${p} `, i + p.length + 1);
  }
  return n;
}

function hasPhrase(text: string, phrase: string) {
  return countPhrase(text, phrase) > 0;
}

/** Keyword match for URL slugs, where words are joined by hyphens. */
function slugHas(slug: string, phrase: string) {
  const p = norm(phrase).replace(/ /g, "-");
  return !!p && `-${slug.toLowerCase()}-`.includes(`-${p}-`);
}

export function parseKeywords(raw: string | null | undefined) {
  const seen = new Set<string>();
  return (raw ?? "")
    .split(",")
    .map((k) => k.trim().replace(/\s+/g, " "))
    .filter((k) => {
      const key = k.toLowerCase();
      if (!k || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

function attr(tag: string, name: string) {
  const m = tag.match(new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
  return m ? decode(m[2] ?? m[3] ?? m[4] ?? "") : null;
}

/* ---------- the analysis ---------- */

export function analyzeSeo(input: SeoInput): SeoResult {
  const keywords = parseKeywords(input.focusKeyword);
  const kw = keywords[0] ?? "";
  const secondary = keywords.slice(1);
  const seoTitle = (input.seoTitle?.trim() || input.title.trim());
  const description = (input.seoDescription?.trim() || input.excerpt?.trim() || "");
  const slug = input.slug.trim();
  const html = input.content ?? "";
  const text = htmlToText(html);
  const wordCount = countWords(text);
  const host = (input.siteHost ?? "").toLowerCase().replace(/^www\./, "");

  const headings = [...html.matchAll(/<h([2-6])[^>]*>([\s\S]*?)<\/h\1>/gi)].map((m) => htmlToText(m[2]));
  const h1Count = (html.match(/<h1[\s>]/gi) ?? []).length;
  const imgTags = html.match(/<img\b[^>]*>/gi) ?? [];
  const alts = imgTags.map((t) => attr(t, "alt") ?? "");
  if (input.coverImage) alts.push(input.coverImageAlt ?? "");
  const images = imgTags.length + (input.coverImage ? 1 : 0);

  const links = [...html.matchAll(/<a\b[^>]*>/gi)].map((m) => ({
    href: (attr(m[0], "href") ?? "").trim(),
    rel: (attr(m[0], "rel") ?? "").toLowerCase(),
  }));
  const isExternal = (href: string) => {
    const m = href.match(/^https?:\/\/(?:www\.)?([^/:?#]+)/i);
    return !!m && (!host || m[1].toLowerCase() !== host);
  };
  const external = links.filter((l) => isExternal(l.href));
  const internal = links.filter((l) => l.href && !isExternal(l.href) && !/^(mailto:|#)/i.test(l.href));
  const dofollowExternal = external.filter((l) => !/\b(nofollow|sponsored|ugc)\b/.test(l.rel));

  const paragraphs = [...html.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)].map((m) => countWords(htmlToText(m[1])));
  const longestParagraph = paragraphs.length ? Math.max(...paragraphs) : wordCount;

  const allWords = words(text);
  const opening = allWords.slice(0, Math.max(30, Math.ceil(allWords.length * 0.1))).join(" ");
  const closing = allWords.slice(-Math.max(30, Math.ceil(allWords.length * 0.1))).join(" ");
  const kwCount = kw ? countPhrase(text, kw) : 0;
  // Same formula as the content pipeline: exact-phrase uses per 100 words.
  const density = wordCount ? Math.round((kwCount / wordCount) * 10000) / 100 : 0;

  const checks: SeoCheck[] = [];
  const add = (
    id: string,
    group: CheckGroup,
    max: number,
    label: string,
    status: CheckStatus,
    message: string,
    points = status === "pass" ? max : 0,
  ) => checks.push({ id, group, max, label, status, message, points });

  const needKw = "Add a focus keyword first.";

  /* Basic SEO: 45 points */
  add("kw-title", "basic", 8, "Focus keyword in the SEO title",
    kw && hasPhrase(seoTitle, kw) ? "pass" : "fail",
    !kw ? needKw : hasPhrase(seoTitle, kw) ? "The SEO title uses the focus keyword." : `Use "${kw}" in the SEO title.`);
  add("kw-description", "basic", 5, "Focus keyword in the meta description",
    kw && hasPhrase(description, kw) ? "pass" : "fail",
    !kw ? needKw : !description ? "Write a meta description that includes the focus keyword."
      : hasPhrase(description, kw) ? "The meta description uses the focus keyword." : `Use "${kw}" in the meta description.`);
  add("kw-url", "basic", 5, "Focus keyword in the URL",
    kw && slugHas(slug, kw) ? "pass" : "fail",
    !kw ? needKw : slugHas(slug, kw) ? "The URL slug contains the focus keyword." : `Put "${kw}" in the URL slug.`);
  add("kw-opening", "basic", 5, "Focus keyword at the start of the content",
    kw && hasPhrase(opening, kw) ? "pass" : "fail",
    !kw ? needKw : hasPhrase(opening, kw) ? "The keyword appears in the first 10% of the content."
      : "Use the focus keyword in the first 10% of the content (the intro).");
  add("kw-content", "basic", 4, "Focus keyword in the content",
    kw && kwCount > 0 ? "pass" : "fail",
    !kw ? needKw : kwCount > 0 ? `The keyword appears ${kwCount} time${kwCount === 1 ? "" : "s"}.` : "The content never mentions the focus keyword.");
  {
    const [status, pts, msg] =
      wordCount >= 2500 ? ["pass", 8, "Great length for an in-depth article."] as const
      : wordCount >= 1500 ? ["pass", 7, "Good length. 2,500+ words scores best for competitive topics."] as const
      : wordCount >= 1000 ? ["warn", 5, "Decent length. Aim for 1,500 to 2,500 words to cover the topic in depth."] as const
      : wordCount >= 600 ? ["warn", 3, "A bit short. Aim for at least 1,000 words."] as const
      : ["fail", 0, "Too short. Write at least 600 words, ideally 1,000 or more."] as const;
    add("length", "basic", 8, "Content length", status, `${wordCount.toLocaleString("en-US")} words. ${msg}`, pts);
  }
  {
    const n = seoTitle.length;
    const ok = n >= LIMITS.titleMin && n <= LIMITS.titleMax;
    add("title-length", "basic", 5, "SEO title length", ok ? "pass" : n > LIMITS.titleMax ? "warn" : "fail",
      ok ? `${n} characters. Search engines will show the whole title.`
        : n > LIMITS.titleMax ? `${n} characters. Keep it to ${LIMITS.titleMax} or fewer so it isn't cut off.`
          : `${n} characters. Use ${LIMITS.titleMin} to ${LIMITS.titleMax}.`,
      ok ? 5 : n > LIMITS.titleMax ? 2 : 0);
  }
  {
    const n = description.length;
    const ok = n >= LIMITS.descriptionMin && n <= LIMITS.descriptionMax;
    add("description-length", "basic", 5, "Meta description length", ok ? "pass" : n ? "warn" : "fail",
      ok ? `${n} characters. A good length.`
        : !n ? "No meta description yet."
          : n > LIMITS.descriptionMax ? `${n} characters. Keep it to ${LIMITS.descriptionMax} or fewer.`
            : `${n} characters. Use ${LIMITS.descriptionMin} to ${LIMITS.descriptionMax}.`,
      ok ? 5 : n ? 2 : 0);
  }

  /* Additional: 33 points */
  {
    const inHeading = kw && headings.some((h) => hasPhrase(h, kw));
    add("kw-subheading", "additional", 5, "Focus keyword in a subheading", inHeading ? "pass" : "fail",
      !kw ? needKw : inHeading ? "At least one H2/H3 uses the keyword." : "Use the focus keyword in at least one H2 or H3.");
  }
  {
    const inAlt = kw && alts.some((a) => hasPhrase(a, kw));
    add("kw-alt", "additional", 4, "Focus keyword in image alt text", inAlt ? "pass" : "fail",
      !kw ? needKw : !images ? "Add an image whose alt text includes the focus keyword."
        : inAlt ? "An image alt text uses the keyword." : "Put the focus keyword in at least one image's alt text.");
  }
  {
    const { densityMin, densityIdealMin, densityIdealMax, densityMax } = LIMITS;
    const ideal = density >= densityIdealMin && density <= densityIdealMax;
    const ok = density >= densityMin && density <= densityMax;
    const near = density >= 0.5 && density <= 3;
    add("density", "additional", 6, "Keyword density", ok ? "pass" : near && kw ? "warn" : "fail",
      !kw ? needKw
        : `${density}% (${kwCount} use${kwCount === 1 ? "" : "s"}). ` +
          (ideal ? "Right in the ideal range."
            : ok ? `Good. The ideal range is ${densityIdealMin}% to ${densityIdealMax}%.`
              : density < densityMin ? `Too low. Use the keyword more naturally, aiming for ${densityIdealMin}% to ${densityIdealMax}%.`
                : `Too high, which reads as keyword stuffing. Stay under ${densityMax}%.`),
      ok ? 6 : near && kw ? 3 : 0);
  }
  add("url-length", "additional", 2, "URL length", slug.length && slug.length <= LIMITS.urlMax ? "pass" : "warn",
    slug.length <= LIMITS.urlMax ? `${slug.length} characters. Short and readable.` : `${slug.length} characters. Shorten the slug to ${LIMITS.urlMax} or fewer.`);
  add("external-links", "additional", 3, "Links to outside sources", external.length ? "pass" : "fail",
    external.length ? `${external.length} external link${external.length === 1 ? "" : "s"}.` : "Link to at least one trustworthy outside source.");
  add("dofollow-link", "additional", 2, "At least one followed external link", dofollowExternal.length ? "pass" : "warn",
    dofollowExternal.length ? "At least one external link passes authority (no nofollow)."
      : external.length ? "Every external link is nofollow. Leave one trustworthy source followed." : "No external links yet.");
  add("internal-links", "additional", 5, "Internal links", internal.length ? "pass" : "fail",
    internal.length ? `${internal.length} link${internal.length === 1 ? "" : "s"} to other pages on this site.` : "Link to at least one related post or page on this site.");
  {
    const used = kw && (input.otherKeywords ?? []).some((o) => norm(o) === norm(kw));
    add("kw-unique", "additional", 3, "Focus keyword not used before", !kw ? "fail" : used ? "fail" : "pass",
      !kw ? needKw : used ? "Another post already targets this keyword. Pick a different one so they don't compete." : "No other post targets this keyword.");
  }
  {
    const weak = secondary.filter((k) => countPhrase(text, k) < 2);
    add("secondary", "additional", 3, "Secondary keywords used", weak.length ? "warn" : "pass",
      !secondary.length ? "Optional: add secondary keywords after the first one, separated by commas."
        : weak.length ? `Use each secondary keyword at least twice: ${weak.join(", ")}.` : "Every secondary keyword appears at least twice.",
      weak.length ? 1 : 3);
  }

  /* Title readability: 10 points */
  {
    const tw = words(seoTitle);
    const k = norm(kw);
    const at = k ? ` ${tw.join(" ")} `.indexOf(` ${k} `) : -1;
    const prefix = at >= 0 ? ` ${tw.join(" ")} `.slice(0, at).trim() : "";
    const before = prefix ? prefix.split(" ").length : 0;
    const early = at >= 0 && before <= Math.floor(tw.length / 2);
    add("kw-title-start", "title", 4, "Focus keyword near the start of the title", early ? "pass" : "warn",
      !kw ? needKw : early ? "The keyword is in the first half of the title." : "Move the focus keyword closer to the start of the SEO title.",
      early ? 4 : at >= 0 ? 2 : 0);
  }
  add("title-number", "title", 2, "Number in the title", /\d/.test(seoTitle) ? "pass" : "warn",
    /\d/.test(seoTitle) ? "Titles with a number (like 7 tips or 2026) tend to get more clicks." : "Consider a number in the title, like \"7 Tips\" or the year.");
  {
    const found = words(seoTitle).filter((w) => POWER_WORDS.includes(w));
    add("title-power", "title", 4, "Power or emotional word in the title", found.length ? "pass" : "warn",
      found.length ? `Uses "${found[0]}".` : "Add a word that sparks interest, like essential, honest, proven or mistakes.");
  }

  /* Content readability: 12 points */
  add("paragraphs", "readability", 4, "Short paragraphs", longestParagraph <= LIMITS.paragraphMaxWords ? "pass" : "fail",
    longestParagraph <= LIMITS.paragraphMaxWords ? `Longest paragraph is ${longestParagraph} words.` : `One paragraph has ${longestParagraph} words. Split paragraphs over ${LIMITS.paragraphMaxWords} words.`);
  add("media", "readability", 3, "Images in the post", images ? "pass" : "fail",
    images ? `${images} image${images === 1 ? "" : "s"}.` : "Add at least one image to break up the text.");
  add("no-h1", "readability", 2, "No H1 inside the content", h1Count ? "fail" : "pass",
    h1Count ? "The post title is already the H1. Change headings in the body to H2 or H3." : "Body headings start at H2.");
  add("kw-conclusion", "readability", 3, "Focus keyword in the conclusion", kw && hasPhrase(closing, kw) ? "pass" : "warn",
    !kw ? needKw : hasPhrase(closing, kw) ? "The closing section mentions the keyword." : "Mention the focus keyword again in the last section.");

  const score = Math.max(0, Math.min(100, Math.round(checks.reduce((s, c) => s + c.points, 0))));
  return {
    score,
    checks,
    stats: {
      words: wordCount,
      primaryKeyword: kw,
      secondaryKeywords: secondary,
      keywordCount: kwCount,
      density,
      internalLinks: internal.length,
      externalLinks: external.length,
      images,
      longestParagraph,
      titleLength: seoTitle.length,
      descriptionLength: description.length,
    },
  };
}

export function scoreTone(score: number | null | undefined): "good" | "ok" | "bad" | "none" {
  if (score == null) return "none";
  return score >= 80 ? "good" : score >= 50 ? "ok" : "bad";
}
