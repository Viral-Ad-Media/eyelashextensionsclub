import Image from "next/image";
import Link from "next/link";
import { site } from "@/lib/site";
import { getPublicMenus } from "@/lib/menus";
import { MobileNav } from "./mobile-nav";

export async function SiteHeader() {
  const { header: nav } = await getPublicMenus();
  return (
    <header className="sticky top-0 z-40 bg-ink text-cream">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
        <Link href="/" className="flex items-center" aria-label={`${site.name} home`}>
          <Image src="/brand/logo.png" alt={site.name} width={233} height={63} priority className="h-12 w-auto" />
        </Link>
        <nav className="hidden md:block" aria-label="Main">
          <ul className="flex gap-7 text-sm font-medium">
            {nav.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className="hover:text-gold transition-colors">
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <MobileNav items={nav} />
      </div>
    </header>
  );
}
