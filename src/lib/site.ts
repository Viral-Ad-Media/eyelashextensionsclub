/**
 * The canonical production address. Vercel serves the site on www.eyelashextensionsclub.com and
 * 308-redirects the bare domain to it, so every sitemap, canonical and Open Graph URL must use www.
 */
export const PRODUCTION_URL = "https://www.eyelashextensionsclub.com";

/**
 * NEXT_PUBLIC_SITE_URL can override the address (e.g. for a staging domain), but a *.vercel.app
 * host or the bare domain that redirects is never used: either would point search engines at URLs
 * that redirect or that duplicate the real site.
 */
function canonicalSiteUrl(raw: string | undefined) {
  const value = raw?.trim();
  if (!value) return PRODUCTION_URL;
  try {
    const u = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
    if (u.hostname.endsWith(".vercel.app")) return PRODUCTION_URL;
    if (u.hostname === "eyelashextensionsclub.com") return PRODUCTION_URL;
    return `${u.protocol}//${u.host}`;
  } catch {
    return PRODUCTION_URL;
  }
}

export const site = {
  name: "Eyelash Extensions Club",
  url: canonicalSiteUrl(process.env.NEXT_PUBLIC_SITE_URL),
  description:
    "Honest, practical guides to eyelash extensions, lash curls, lash lifts, tinting and aftercare.",
  nav: [
    { href: "/", label: "Home" },
    { href: "/blog/", label: "Blog" },
    { href: "/category/tips-and-tricks/", label: "Tips & Tricks" },
    { href: "/category/reviews/", label: "Reviews" },
    { href: "/faq/", label: "FAQ" },
  ],
};

export function formatDate(d: Date | string) {
  return new Date(d).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}
