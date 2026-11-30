import type { Metadata } from "next";
import { and, eq } from "drizzle-orm";
import { Suspense } from "react";
import { db, schema } from "@/db";
import { requireAdmin } from "@/lib/session";
import { getMenus } from "@/lib/menus";
import { Notice, PageHeader } from "../../_ui/ui";
import { MenuEditor } from "./menu-editor";

export const metadata: Metadata = { title: "Menus" };

export default function MenusPage(props: PageProps<"/admin/appearance/menus">) {
  return (
    <Suspense fallback={null}>
      <Menus {...props} />
    </Suspense>
  );
}

async function Menus({ searchParams }: PageProps<"/admin/appearance/menus">) {
  await requireAdmin();
  const { done, error } = await searchParams;
  const [menus, items, cats] = await Promise.all([
    getMenus(),
    db
      .select({ title: schema.post.title, slug: schema.post.slug, type: schema.post.type })
      .from(schema.post)
      .where(and(eq(schema.post.status, "published")))
      .orderBy(schema.post.title),
    db.select().from(schema.category).orderBy(schema.category.name),
  ]);
  const options = [
    { label: "Home", href: "/", group: "Site" },
    { label: "Blog", href: "/blog/", group: "Site" },
    ...items.filter((i) => i.type === "page").map((i) => ({ label: i.title, href: `/${i.slug}/`, group: "Pages" })),
    ...cats.map((c) => ({ label: c.name, href: `/category/${c.slug}/`, group: "Categories" })),
    ...items.filter((i) => i.type === "post").map((i) => ({ label: i.title, href: `/${i.slug}/`, group: "Posts" })),
  ];
  return (
    <>
      <PageHeader title="Menus" />
      {done === "saved" && <Notice>Menus saved. The site shows them right away.</Notice>}
      {error && <Notice tone="error">Couldn&apos;t read the menu. Please try again.</Notice>}
      <MenuEditor header={menus.header} footerColumns={menus.footerColumns} options={options} />
    </>
  );
}
