import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { CONTENT_TAG, isMissingTable } from "@/lib/posts";
import { site } from "@/lib/site";

export type MenuLink = { label: string; href: string };
export type FooterColumn = { title: string; links: MenuLink[] };

/** Header menu, footer link columns and footer text, edited in Appearance. */
export type Menus = {
  header: MenuLink[];
  footerColumns: FooterColumn[];
  footerAbout: string;
  footerNote: string;
};

export const DEFAULT_MENUS: Menus = {
  header: site.nav,
  footerColumns: [
    {
      title: "Explore",
      links: [
        { label: "All articles", href: "/blog/" },
        { label: "Lash basics", href: "/category/general/" },
        { label: "Tips & tricks", href: "/category/tips-and-tricks/" },
        { label: "Reviews", href: "/category/reviews/" },
      ],
    },
    {
      title: "About",
      links: [
        { label: "FAQ", href: "/faq/" },
        { label: "Privacy policy", href: "/privacy-policy/" },
      ],
    },
  ],
  footerAbout: site.description,
  footerNote: "For general information only, not medical advice.",
};

const KEY = "menus";

function cleanLink(l: unknown): MenuLink | null {
  if (!l || typeof l !== "object") return null;
  const label = String((l as MenuLink).label ?? "").trim().slice(0, 60);
  const href = String((l as MenuLink).href ?? "").trim();
  if (!label || !/^(\/|https:\/\/)/.test(href) || href.startsWith("//")) return null;
  return { label, href };
}

/** Validates menus coming from the admin form or the database. */
export function cleanMenus(v: unknown): Menus {
  const m = (v && typeof v === "object" ? v : {}) as Partial<Menus>;
  const links = (a: unknown) => (Array.isArray(a) ? a.map(cleanLink).filter((x): x is MenuLink => !!x).slice(0, 12) : []);
  return {
    header: Array.isArray(m.header) ? links(m.header) : DEFAULT_MENUS.header,
    footerColumns: Array.isArray(m.footerColumns)
      ? m.footerColumns.slice(0, 4).map((c) => ({ title: String(c?.title ?? "").slice(0, 40), links: links(c?.links) }))
      : DEFAULT_MENUS.footerColumns,
    footerAbout: typeof m.footerAbout === "string" ? m.footerAbout.slice(0, 500) : DEFAULT_MENUS.footerAbout,
    footerNote: typeof m.footerNote === "string" ? m.footerNote.slice(0, 200) : DEFAULT_MENUS.footerNote,
  };
}

export async function getMenus(): Promise<Menus> {
  try {
    const [row] = await db.select().from(schema.setting).where(eq(schema.setting.key, KEY));
    return row ? cleanMenus(JSON.parse(row.value)) : DEFAULT_MENUS;
  } catch (e) {
    if (isMissingTable(e) || e instanceof SyntaxError) return DEFAULT_MENUS;
    throw e;
  }
}

/** Cached for the public header and footer; saving menus calls updateTag(CONTENT_TAG). */
export async function getPublicMenus(): Promise<Menus> {
  "use cache";
  cacheTag(CONTENT_TAG);
  cacheLife("days");
  return getMenus();
}

export async function saveMenus(m: Menus) {
  const value = JSON.stringify(cleanMenus(m));
  await db.insert(schema.setting).values({ key: KEY, value }).onConflictDoUpdate({ target: schema.setting.key, set: { value } });
}
