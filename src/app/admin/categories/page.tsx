import type { Metadata } from "next";
import Link from "next/link";
import { sql, eq } from "drizzle-orm";
import { Suspense } from "react";
import { db, schema } from "@/db";
import { requireCap } from "@/lib/session";
import { addCategory, deleteCategory } from "../actions";
import { Notice, PageHeader } from "../_ui/ui";

export const metadata: Metadata = { title: "Categories" };

export default function CategoriesPage(props: PageProps<"/admin/categories">) {
  return (
    <Suspense fallback={null}>
      <Categories {...props} />
    </Suspense>
  );
}

async function Categories({ searchParams }: PageProps<"/admin/categories">) {
  await requireCap("manage_categories");
  const { done, error } = await searchParams;
  const rows = await db
    .select({
      slug: schema.category.slug,
      name: schema.category.name,
      description: schema.category.description,
      count: sql<number>`count(${schema.postCategory.postId})::int`,
    })
    .from(schema.category)
    .leftJoin(schema.postCategory, eq(schema.postCategory.categorySlug, schema.category.slug))
    .groupBy(schema.category.slug)
    .orderBy(schema.category.name);

  return (
    <>
      <PageHeader title="Categories" />
      {done === "added" && <Notice>Category added.</Notice>}
      {done === "deleted" && <Notice>Category deleted. Its posts were kept.</Notice>}
      {error === "exists" && <Notice tone="error">A category with that slug already exists.</Notice>}
      {error === "name" && <Notice tone="error">A category needs a name.</Notice>}
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 340px) minmax(0, 1fr)", gap: 24 }} className="adm-cat-grid">
        <div>
          <h2>Add New Category</h2>
          <form action={addCategory} style={{ display: "grid", gap: 14 }}>
            <label>
              Name
              <input type="text" name="name" required style={{ width: "100%", marginTop: 4 }} />
              <span style={{ display: "block", color: "#646970", fontSize: 13 }}>The name is how it appears on your site.</span>
            </label>
            <label>
              Slug
              <input type="text" name="slug" style={{ width: "100%", marginTop: 4 }} />
              <span style={{ display: "block", color: "#646970", fontSize: 13 }}>The URL-friendly version of the name: /category/slug/.</span>
            </label>
            <label>
              Description
              <textarea name="description" rows={4} style={{ width: "100%", marginTop: 4 }} />
            </label>
            <div><button className="adm-btn adm-btn-primary">Add New Category</button></div>
          </form>
        </div>
        <div style={{ overflowX: "auto" }}>
          <table className="adm-table" style={{ marginTop: 12 }}>
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col" className="col-hide">Description</th>
                <th scope="col">Slug</th>
                <th scope="col">Count</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.slug}>
                  <td>
                    <strong className="row-title">{c.name}</strong>
                    <form className="adm-row-actions">
                      <span><Link href={`/category/${c.slug}/`} target="_blank">View</Link></span>
                      <span className="trash"><button className="adm-link" style={{ color: "#b32d2e" }} formAction={deleteCategory.bind(null, c.slug)}>Delete</button></span>
                    </form>
                  </td>
                  <td className="col-hide">{c.description || "—"}</td>
                  <td>{c.slug}</td>
                  <td><Link href={`/admin/posts/?cat=${c.slug}`}>{c.count}</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
