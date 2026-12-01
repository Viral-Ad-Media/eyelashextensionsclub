"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { can, type Cap, type Role } from "@/lib/roles";
import { Icons } from "./icons";

type Item = {
  label: string;
  href: string;
  icon: keyof typeof Icons;
  /** Path prefixes that make this menu current. */
  match: string[];
  sub?: { label: string; href: string; exact?: boolean; cap?: Cap }[];
  bubble?: number;
  /** Hidden from roles without this capability. */
  cap?: Cap;
};

export function Sidebar({ pendingComments, role }: { pendingComments: number; role: Role }) {
  const path = usePathname();
  const params = useSearchParams();
  const type = params.get("type");

  // Close the mobile menu when navigating.
  useEffect(() => {
    document.querySelector(".adm")?.classList.remove("menu-open");
  }, [path]);

  const all: (Item | "sep")[] = [
    { label: "Dashboard", href: "/admin/", icon: "dashboard", match: ["/admin/"], sub: [{ label: "Home", href: "/admin/", exact: true }] },
    "sep",
    {
      label: "Posts",
      href: "/admin/posts/",
      icon: "posts",
      match: ["/admin/posts/", "/admin/categories/"],
      sub: [
        { label: "All Posts", href: "/admin/posts/", exact: true },
        { label: "Add New Post", href: "/admin/posts/new/" },
        { label: "Categories", href: "/admin/categories/", cap: "manage_categories" },
      ],
    },
    {
      label: "Media",
      href: "/admin/media/",
      icon: "media",
      match: ["/admin/media/"],
      sub: [
        { label: "Library", href: "/admin/media/", exact: true },
        { label: "Add New Media File", href: "/admin/media/new/" },
      ],
    },
    {
      label: "Pages",
      href: "/admin/pages/",
      icon: "pages",
      match: ["/admin/pages/"],
      cap: "edit_pages",
      sub: [
        { label: "All Pages", href: "/admin/pages/", exact: true },
        { label: "Add New Page", href: "/admin/pages/new/" },
      ],
    },
    { label: "Comments", href: "/admin/comments/", icon: "comments", match: ["/admin/comments/"], bubble: pendingComments, cap: "moderate_comments" },
    "sep",
    {
      label: "Appearance",
      href: "/admin/appearance/menus/",
      icon: "appearance",
      match: ["/admin/appearance/"],
      cap: "manage_options",
      sub: [
        { label: "Menus", href: "/admin/appearance/menus/" },
        { label: "Widgets", href: "/admin/appearance/widgets/" },
      ],
    },
    {
      label: "SEO",
      href: "/admin/seo/",
      icon: "seo",
      match: ["/admin/seo/"],
      cap: "edit_others_posts",
      sub: [
        { label: "SEO Report", href: "/admin/seo/", exact: true },
        { label: "Redirects", href: "/admin/seo/redirects/", cap: "manage_options" },
        { label: "SEO Settings", href: "/admin/settings/seo/", cap: "manage_options" },
      ],
    },
    can(role, "manage_options") ? {
      label: "Users",
      href: "/admin/users/",
      icon: "users",
      match: ["/admin/users/", "/admin/profile/"],
      sub: [
        { label: "All Users", href: "/admin/users/" },
        { label: "Profile", href: "/admin/profile/" },
      ],
    } : { label: "Profile", href: "/admin/profile/", icon: "users", match: ["/admin/profile/"] },
    {
      label: "Tools",
      href: "/admin/tools/import/",
      icon: "tools",
      match: ["/admin/tools/"],
      cap: "manage_options",
      sub: [
        { label: "Import", href: "/admin/tools/import/" },
        { label: "Export", href: "/admin/tools/export/" },
      ],
    },
    {
      label: "Settings",
      href: "/admin/settings/",
      icon: "settings",
      match: ["/admin/settings/"],
      cap: "manage_options",
      sub: [
        { label: "General", href: "/admin/settings/", exact: true },
        { label: "Discussion", href: "/admin/settings/discussion/" },
        { label: "SEO", href: "/admin/settings/seo/" },
      ],
    },
  ];
  const items = all
    .filter((it) => it === "sep" || !it.cap || can(role, it.cap))
    .map((it) => (it === "sep" || !it.sub ? it : { ...it, sub: it.sub.filter((x) => !x.cap || can(role, x.cap)) }));

  // An open post editor belongs under Posts or Pages depending on what is being edited.
  const editingPage = path.startsWith("/admin/posts/") && type === "page";
  const isCurrent = (it: Item) => {
    if (editingPage) return it.label === "Pages";
    if (it.label === "Dashboard") return path === "/admin/";
    if (it.label === "SEO") return path.startsWith("/admin/seo/") || path.startsWith("/admin/settings/seo/");
    if (it.label === "Settings") return path.startsWith("/admin/settings/") && !path.startsWith("/admin/settings/seo/");
    return it.match.some((m) => path.startsWith(m));
  };
  const subCurrent = (href: string, exact?: boolean) => (exact ? path === href : path.startsWith(href));

  return (
    <nav className="adm-side" aria-label="Admin menu">
      <ul className="adm-menu" style={{ listStyle: "none", margin: "12px 0 0", padding: 0 }}>
        {items.map((it, i) =>
          it === "sep" ? (
            <li key={`sep-${i}`} className="adm-sep" aria-hidden />
          ) : (
            <li key={it.label} className={isCurrent(it) ? "current" : ""}>
              <Link href={it.href}>
                {Icons[it.icon]}
                <span>
                  {it.label}
                  {!!it.bubble && <span className="adm-bubble" aria-label={`${it.bubble} pending`}>{it.bubble}</span>}
                </span>
              </Link>
              {it.sub && isCurrent(it) && (
                <ul className="adm-sub" style={{ listStyle: "none", margin: 0 }}>
                  {it.sub.map((s) => (
                    <li key={s.href}>
                      <Link href={s.href} className={subCurrent(s.href, s.exact) ? "current" : ""}>{s.label}</Link>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ),
        )}
      </ul>
    </nav>
  );
}

export function MenuToggle() {
  return (
    <button
      type="button"
      className="adm-side-toggle"
      aria-label="Menu"
      onClick={() => document.querySelector(".adm")?.classList.toggle("menu-open")}
      style={{ background: "none", border: 0, cursor: "pointer" }}
    >
      {Icons.menu}
    </button>
  );
}
