import Link from "next/link";
import { and, desc, eq, ilike, inArray, ne, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { can } from "@/lib/roles";
import type { SessionUser } from "@/lib/session";
import { approvedCommentCounts, allPrimaryKeywords, categoriesFor, scoreAll, statusCounts } from "@/lib/admin-data";
import { bulkPosts, deletePost, restorePost, trashPost } from "../actions";
import { CheckAllScript } from "./check-all";
import { Notice, PageHeader, ScoreBadge, StatusLinks, formatAdminDate } from "./ui";

const PER_PAGE = 20;
const { post, postCategory } = schema;

type Search = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

const DONE: Record<string, (n: string) => string> = {
  trashed: () => "1 item moved to the Trash.",
  restored: () => "1 item restored from the Trash.",
  deleted: () => "1 item permanently deleted.",
  trash: (n) => `${n} item(s) moved to the Trash.`,
  restore: (n) => `${n} item(s) restored from the Trash.`,
  draft: (n) => `${n} item(s) switched to draft.`,
  delete: (n) => `${n} item(s) permanently deleted.`,
  addcat: (n) => `${n} post(s) added to the category.`,
  removecat: (n) => `${n} post(s) removed from the category.`,
};

export async function PostList({ type, searchParams, user }: { type: "post" | "page"; searchParams: Search; user: SessionUser }) {
  const status = one(searchParams.status);
  const q = one(searchParams.s).trim();
  const cat = one(searchParams.cat);
  const page = Math.max(1, Number(one(searchParams.paged)) || 1);
  const done = one(searchParams.done);
  const base = type === "page" ? "/admin/pages/" : "/admin/posts/";
  const noun = type === "page" ? "Pages" : "Posts";

  // Authors only see their own posts, like in WordPress. Everyone else can pick "Mine".
  const othersToo = can(user.role, "edit_others_posts");
  const mine = !othersToo || one(searchParams.author) === "me";
  const filters = [eq(post.type, type)];
  if (mine) filters.push(eq(post.authorId, user.id));
  if (status === "published" || status === "draft" || status === "trash") filters.push(eq(post.status, status));
  else filters.push(ne(post.status, "trash"));
  if (q) filters.push(ilike(post.title, `%${q.replace(/[%_\\]/g, "\\$&")}%`));
  if (cat) {
    filters.push(
      inArray(post.id, db.select({ id: postCategory.postId }).from(postCategory).where(eq(postCategory.categorySlug, cat))),
    );
  }
  const where = and(...filters);

  const [{ total }] = await db.select({ total: sql<number>`count(*)::int` }).from(post).where(where);
  const rows = await db
    .select({
      id: post.id,
      title: post.title,
      slug: post.slug,
      status: post.status,
      content: post.content,
      excerpt: post.excerpt,
      seoTitle: post.seoTitle,
      seoDescription: post.seoDescription,
      focusKeyword: post.focusKeyword,
      coverImage: post.coverImage,
      coverImageAlt: post.coverImageAlt,
      publishedAt: post.publishedAt,
      updatedAt: post.updatedAt,
      authorName: schema.user.name,
    })
    .from(post)
    .leftJoin(schema.user, eq(post.authorId, schema.user.id))
    .where(where)
    .orderBy(desc(post.publishedAt))
    .limit(PER_PAGE)
    .offset((page - 1) * PER_PAGE);

  const ids = rows.map((r) => r.id);
  const [counts, cats, commentsBy, keywords, allCats] = await Promise.all([
    statusCounts(type, othersToo ? undefined : user.id),
    categoriesFor(ids),
    approvedCommentCounts(ids),
    allPrimaryKeywords(),
    type === "post" ? db.select().from(schema.category).orderBy(schema.category.name) : Promise.resolve([]),
  ]);
  const scores = scoreAll(rows, keywords);
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));
  const qs = (extra: Record<string, string | number>) => {
    const p = new URLSearchParams();
    if (status) p.set("status", status);
    if (q) p.set("s", q);
    if (cat) p.set("cat", cat);
    if (mine && othersToo) p.set("author", "me");
    for (const [k, v] of Object.entries(extra)) p.set(k, String(v));
    const s = p.toString();
    return s ? `${base}?${s}` : base;
  };
  const inTrash = status === "trash";
  const bulk = bulkPosts.bind(null, type);
  const addNew = type === "page" ? "/admin/pages/new/" : "/admin/posts/new/";

  return (
    <>
      <PageHeader title={noun} addNew={{ href: addNew, label: type === "page" ? "Add New Page" : "Add New Post" }} />
      {done && DONE[done] && <Notice>{DONE[done](one(searchParams.n) || "1")}</Notice>}
      {one(searchParams.error) === "not-yours" && <Notice tone="error">You can only edit your own posts.</Notice>}
      {one(searchParams.error) === "pick-category" && <Notice tone="error">Pick a category next to the bulk action, then press Apply.</Notice>}

      <StatusLinks
        base={base}
        current={status}
        links={[
          { key: "", label: othersToo ? "All" : "Mine", count: counts.all },
          { key: "published", label: "Published", count: counts.published },
          { key: "draft", label: "Drafts", count: counts.draft, hideEmpty: true },
          { key: "trash", label: "Trash", count: counts.trash, hideEmpty: true },
        ]}
      />

      {othersToo && (
        <p style={{ margin: "-6px 0 10px", fontSize: 13 }}>
          {mine ? <Link href={base}>Show everyone&rsquo;s {noun.toLowerCase()}</Link> : <Link href={`${base}?author=me`}>Show only mine</Link>}
        </p>
      )}
      <form method="get" action={base} style={{ display: "flex", justifyContent: "flex-end", gap: 4, margin: "-26px 0 0" }}>
        {status && <input type="hidden" name="status" value={status} />}
        <label className="sr-only" htmlFor="post-search">Search {noun}</label>
        <input id="post-search" type="search" name="s" defaultValue={q} />
        <button className="adm-btn">Search {noun}</button>
      </form>

      <form action={bulk}>
        <input type="hidden" name="from" value={status} />
        <div className="adm-tablenav">
          <div className="actions">
            <label className="sr-only" htmlFor="bulk-action">Select bulk action</label>
            <select id="bulk-action" name="action" defaultValue="">
              <option value="">Bulk actions</option>
              {inTrash ? (
                <>
                  <option value="restore">Restore</option>
                  <option value="delete">Delete permanently</option>
                </>
              ) : (
                <>
                  <option value="draft">Switch to draft</option>
                  <option value="trash">Move to Trash</option>
                  {type === "post" && allCats.length > 0 && (
                    <>
                      <option value="addcat">Add to category…</option>
                      <option value="removecat">Remove from category…</option>
                    </>
                  )}
                </>
              )}
            </select>
            {type === "post" && !inTrash && allCats.length > 0 && (
              <>
                <label className="sr-only" htmlFor="bulk-cat">Category for the bulk action</label>
                <select id="bulk-cat" name="bulkcat" defaultValue="">
                  <option value="">— Category —</option>
                  {allCats.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
                </select>
              </>
            )}
            <button className="adm-btn">Apply</button>
            {type === "post" && allCats.length > 0 && (
              <CategoryFilter base={base} status={status} q={q} cat={cat} cats={allCats} />
            )}
          </div>
          <Pager total={total} page={page} pages={pages} href={(p) => qs({ paged: p })} />
        </div>

        <div style={{ overflowX: "auto" }}>
          <table className="adm-table">
            <thead>
              <tr>
                <td className="check"><input type="checkbox" aria-label="Select all" data-check-all /></td>
                <th scope="col">Title</th>
                <th scope="col" className="col-hide">Author</th>
                {type === "post" && <th scope="col" className="col-hide">Categories</th>}
                {type === "post" && <th scope="col" className="col-hide" title="Comments">💬</th>}
                <th scope="col">SEO Details</th>
                <th scope="col" className="col-hide">Date</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const seo = scores.get(r.id)!;
                return (
                  <tr key={r.id}>
                    <th scope="row" className="check">
                      <input type="checkbox" name="ids" value={r.id} aria-label={`Select ${r.title}`} />
                    </th>
                    <td>
                      <strong>
                        {inTrash ? (
                          <span className="row-title">{r.title}</span>
                        ) : (
                          <Link className="row-title" href={`/admin/posts/${r.id}/${type === "page" ? "?type=page" : ""}`}>{r.title}</Link>
                        )}
                        {r.status === "draft" && !inTrash && <span className="post-state"> — Draft</span>}
                      </strong>
                      <div className="adm-row-actions">
                        {inTrash ? (
                          <>
                            <span><button className="adm-link" formAction={restorePost.bind(null, r.id)}>Restore</button></span>
                            <span className="trash"><button className="adm-link-danger" style={{ textDecoration: "none" }} formAction={deletePost.bind(null, r.id)}>Delete Permanently</button></span>
                          </>
                        ) : (
                          <>
                            <span><Link href={`/admin/posts/${r.id}/${type === "page" ? "?type=page" : ""}`}>Edit</Link></span>
                            <span className="trash"><button className="adm-link" style={{ color: "#b32d2e" }} formAction={trashPost.bind(null, r.id)}>Trash</button></span>
                            {r.status === "published" && <span><Link href={`/${r.slug}/`} target="_blank">View</Link></span>}
                          </>
                        )}
                      </div>
                    </td>
                    <td className="col-hide">{r.authorName ?? "—"}</td>
                    {type === "post" && (
                      <td className="col-hide">
                        {(cats.get(r.id) ?? []).map((c, i) => (
                          <span key={c.slug}>{i > 0 && ", "}<Link href={qs({ cat: c.slug })}>{c.name}</Link></span>
                        ))}
                        {!(cats.get(r.id) ?? []).length && "—"}
                      </td>
                    )}
                    {type === "post" && <td className="col-hide">{commentsBy.get(r.id) ?? 0}</td>}
                    <td>
                      <ScoreBadge score={r.focusKeyword || type === "post" ? seo.score : null} />
                      <div style={{ color: "#646970", marginTop: 3, fontSize: 12 }}>
                        {r.focusKeyword ? <>Keyword: <strong>{seo.stats.primaryKeyword}</strong></> : "No focus keyword"}
                      </div>
                    </td>
                    <td className="col-hide" style={{ whiteSpace: "nowrap" }}>
                      {r.status === "published" ? "Published" : r.status === "draft" ? "Last Modified" : "Trashed"}
                      <br />
                      {formatAdminDate(r.status === "published" ? r.publishedAt : r.updatedAt)}
                    </td>
                  </tr>
                );
              })}
              {!rows.length && (
                <tr>
                  <td colSpan={7} style={{ padding: 12 }}>No {noun.toLowerCase()} found{inTrash ? " in Trash" : ""}.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="adm-tablenav">
          <span />
          <Pager total={total} page={page} pages={pages} href={(p) => qs({ paged: p })} />
        </div>
      </form>
      <CheckAllScript />
    </>
  );
}

function CategoryFilter({ base, status, q, cat, cats }: { base: string; status: string; q: string; cat: string; cats: { slug: string; name: string }[] }) {
  // A tiny separate GET form would nest inside the bulk form, so use links instead.
  return (
    <details style={{ position: "relative" }}>
      <summary className="adm-btn" style={{ listStyle: "none" }}>{cat ? cats.find((c) => c.slug === cat)?.name ?? "Category" : "All Categories"} ▾</summary>
      <ul style={{ position: "absolute", zIndex: 5, background: "#fff", border: "1px solid #c3c4c7", listStyle: "none", margin: 0, padding: 4, minWidth: 180 }}>
        <li><Link href={`${base}?${new URLSearchParams({ ...(status && { status }), ...(q && { s: q }) })}`} style={{ display: "block", padding: 4 }}>All Categories</Link></li>
        {cats.map((c) => (
          <li key={c.slug}>
            <Link href={`${base}?${new URLSearchParams({ ...(status && { status }), ...(q && { s: q }), cat: c.slug })}`} style={{ display: "block", padding: 4 }}>{c.name}</Link>
          </li>
        ))}
      </ul>
    </details>
  );
}

function Pager({ total, page, pages, href }: { total: number; page: number; pages: number; href: (p: number) => string }) {
  return (
    <div className="pages">
      <span>{total} item{total === 1 ? "" : "s"}</span>
      {pages > 1 && (
        <>
          {page > 1 ? <Link className="adm-btn adm-btn-small" href={href(1)} aria-label="First page">«</Link> : <span className="adm-btn adm-btn-small" aria-hidden style={{ opacity: .5 }}>«</span>}
          {page > 1 ? <Link className="adm-btn adm-btn-small" href={href(page - 1)} aria-label="Previous page">‹</Link> : <span className="adm-btn adm-btn-small" aria-hidden style={{ opacity: .5 }}>‹</span>}
          <span>{page} of {pages}</span>
          {page < pages ? <Link className="adm-btn adm-btn-small" href={href(page + 1)} aria-label="Next page">›</Link> : <span className="adm-btn adm-btn-small" aria-hidden style={{ opacity: .5 }}>›</span>}
          {page < pages ? <Link className="adm-btn adm-btn-small" href={href(pages)} aria-label="Last page">»</Link> : <span className="adm-btn adm-btn-small" aria-hidden style={{ opacity: .5 }}>»</span>}
        </>
      )}
    </div>
  );
}

