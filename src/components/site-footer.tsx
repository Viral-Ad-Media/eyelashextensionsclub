import Link from "next/link";
import { cacheLife } from "next/cache";
import { site } from "@/lib/site";
import { getPublicMenus } from "@/lib/menus";

export async function SiteFooter() {
  const menus = await getPublicMenus();
  const cols = menus.footerColumns.filter((c) => c.links.length);
  return (
    <footer className="mt-20 bg-ink text-cream/80">
      <div className={`mx-auto grid max-w-6xl gap-8 px-4 py-12 ${cols.length >= 3 ? "sm:grid-cols-4" : "sm:grid-cols-3"}`}>
        <div>
          <p className="font-serif text-xl text-gold">{site.name}</p>
          {menus.footerAbout && <p className="mt-3 text-sm leading-relaxed whitespace-pre-line">{menus.footerAbout}</p>}
        </div>
        {cols.map((c, i) => (
          <div key={i}>
            {c.title && <p className="text-sm font-semibold uppercase tracking-wider text-cream">{c.title}</p>}
            <ul className="mt-3 space-y-2 text-sm">
              {c.links.map((l) => (
                <li key={`${l.href}-${l.label}`}>
                  <Link href={l.href} className="hover:text-gold">{l.label}</Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <p className="border-t border-cream/10 py-5 text-center text-xs">
        © <Year /> {site.name}.{menus.footerNote ? ` ${menus.footerNote}` : ""}
      </p>
    </footer>
  );
}

async function Year() {
  "use cache";
  cacheLife("days");
  return <>{new Date().getFullYear()}</>;
}
