import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { Suspense } from "react";
import { ReadingProgress } from "@/components/blog/reading-progress";
import { TableOfContents } from "@/components/blog/table-of-contents";
import { PostGrid } from "@/components/post-card";
import { getAllPublishedSlugs, getPublishedBySlug, getPublishedPosts, type PostSummary } from "@/lib/posts";
import { formatDate, site } from "@/lib/site";
import { withHeadingIds } from "@/lib/toc";
import { Comments } from "./comments";
import { findRedirect } from "@/lib/redirects";

export async function generateStaticParams() {
  const rows = await getAllPublishedSlugs();
  // Cache Components requires at least one param. On an empty database, use a placeholder
  // that simply renders the 404 page, so the build still succeeds.
  return rows.length ? rows.map((r) => ({ slug: r.slug })) : [{ slug: "__none__" }];
}

export async function generateMetadata({ params }: PageProps<"/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const item = await getPublishedBySlug(slug);
  if (!item) return {};
  const description = item.seoDescription ?? item.excerpt ?? undefined;
  return {
    title: item.seoTitle ?? item.title,
    description,
    alternates: { canonical: `/${item.slug}/` },
    openGraph: {
      type: item.type === "post" ? "article" : "website",
      title: item.title,
      description,
      images: item.coverImage ? [item.coverImage] : undefined,
      publishedTime: item.type === "post" ? item.publishedAt.toISOString() : undefined,
    },
    // Without this, X/Twitter keeps showing the site-wide twitter-image instead of the post's cover.
    ...(item.coverImage ? { twitter: { card: "summary_large_image", title: item.title, description, images: [item.coverImage] } } : {}),
  };
}

// Params are resolved outside a Suspense boundary on purpose: unknown URLs (including the
// spam pages the hacked WordPress site used to serve) must return a real 404 status, not a
// streamed "not found" page with a 200.
export default async function ContentPage({ params }: PageProps<"/[slug]">) {
  const { slug } = await params;
  const item = await getPublishedBySlug(slug);
  if (!item) {
    // Redirects from SEO > Redirects (and old slugs of renamed posts) before giving up.
    const r = await findRedirect(`/${slug}/`);
    if (r) (r.permanent ? permanentRedirect : redirect)(r.destination);
    notFound();
  }

  if (item.type === "page") {
    return (
      <article className="mx-auto max-w-3xl px-4 py-14">
        <h1 className="font-serif text-4xl sm:text-5xl">{item.title}</h1>
        <div className="prose-lash mt-8" dangerouslySetInnerHTML={{ __html: item.content }} />
      </article>
    );
  }

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: item.title,
    description: item.excerpt ?? undefined,
    image: item.coverImage ? new URL(item.coverImage, site.url).toString() : undefined,
    datePublished: item.publishedAt.toISOString(),
    dateModified: item.updatedAt.toISOString(),
    mainEntityOfPage: new URL(`/${item.slug}/`, site.url).toString(),
    publisher: { "@type": "Organization", name: site.name },
  };

  const { html, headings } = withHeadingIds(item.content);
  // Shown when the post has the table of contents switched on in /admin and has 3+ sections.
  const tocHeadings = item.showToc && headings.filter((h) => h.level === 2).length >= 3 ? headings : [];
  const primary = item.categories[0];
  const updated = item.updatedAt.getTime() - item.publishedAt.getTime() > 1000 * 60 * 60 * 24 * 7;
  const url = new URL(`/${item.slug}/`, site.url).toString();

  return (
    <>
      <ReadingProgress targetId="article-body" />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <article>
        {/* Header */}
        <header className="relative overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -left-32 top-10 size-[26rem] rounded-full bg-gold/15 blur-3xl"
          />
          <div className="relative mx-auto max-w-4xl px-4 pt-10 text-center sm:pt-16">
            <nav aria-label="Breadcrumb" className="text-sm text-muted">
              <ol className="flex flex-wrap items-center justify-center gap-2">
                <li><Link href="/blog/" className="hover:text-gold-deep">Blog</Link></li>
                {primary && (
                  <>
                    <li aria-hidden="true">/</li>
                    <li>
                      <Link href={`/category/${primary.slug}/`} className="hover:text-gold-deep">
                        {primary.name}
                      </Link>
                    </li>
                  </>
                )}
              </ol>
            </nav>
            <h1 className="mt-6 font-serif text-4xl leading-[1.1] text-balance sm:text-6xl">{item.title}</h1>
            {item.excerpt && (
              <p className="mx-auto mt-6 max-w-2xl font-serif text-xl italic leading-relaxed text-muted text-pretty">
                {item.excerpt}
              </p>
            )}
            <p className="mt-6 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-sm text-muted">
              <span className="font-semibold text-ink">{site.name}</span>
              <span aria-hidden="true">·</span>
              <time dateTime={item.publishedAt.toISOString()}>{formatDate(item.publishedAt)}</time>
              <span aria-hidden="true">·</span>
              <span>{item.readingMinutes} min read</span>
              {updated && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    Updated <time dateTime={item.updatedAt.toISOString()}>{formatDate(item.updatedAt)}</time>
                  </span>
                </>
              )}
            </p>
          </div>
          {item.coverImage && (
            <div className="relative mx-auto mt-10 max-w-5xl px-4">
              <div aria-hidden="true" className="absolute inset-x-8 -bottom-3 top-3 rounded-3xl border-2 border-gold sm:inset-x-12 sm:-bottom-4 sm:top-4" />
              <div className="relative aspect-[16/9] overflow-hidden rounded-3xl bg-sand shadow-xl">
                <Image
                  src={item.coverImage}
                  alt={item.coverImageAlt || item.title}
                  fill
                  priority
                  sizes="(min-width: 1024px) 992px, 100vw"
                  className="object-cover"
                />
              </div>
            </div>
          )}
        </header>

        {/* Body, with a sticky sidebar on large screens */}
        <div className="mx-auto mt-14 grid max-w-6xl grid-cols-[minmax(0,1fr)] gap-12 px-4 lg:grid-cols-[minmax(0,1fr)_17rem] xl:gap-16">
          <div id="article-body" className="mx-auto w-full max-w-[44rem] min-w-0">
            {tocHeadings.length > 0 && (
              <div className="mb-10 lg:hidden">
                <TableOfContents headings={tocHeadings} variant="inline" />
              </div>
            )}
            <div className="prose-lash prose-lash--article" dangerouslySetInnerHTML={{ __html: html }} />

            {/* Footer of the article */}
            <footer className="mt-14 space-y-8">
              {item.categories.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="mr-1 text-xs font-semibold uppercase tracking-[0.16em] text-muted">Filed under</span>
                  {item.categories.map((c) => (
                    <Link
                      key={c.slug}
                      href={`/category/${c.slug}/`}
                      className="rounded-full bg-white px-3 py-1 text-xs font-medium ring-1 ring-sand transition hover:bg-gold hover:ring-gold"
                    >
                      {c.name}
                    </Link>
                  ))}
                </div>
              )}
              <ShareLinks url={url} title={item.title} image={item.coverImage ? new URL(item.coverImage, site.url).toString() : null} />
              <div className="flex items-center gap-5 rounded-3xl bg-sand/70 p-6">
                <Image src="/brand/icon.png" alt="" width={56} height={56} className="size-14 shrink-0 rounded-full bg-ink p-2" />
                <div>
                  <p className="font-serif text-lg">From the {site.name}</p>
                  <p className="mt-1 text-sm text-muted">
                    Plain-English lash guides, written to help you choose with confidence. Got a question?{" "}
                    <Link href="/faq/" className="font-semibold text-gold-deep hover:underline">Check the FAQ</Link>.
                  </p>
                </div>
              </div>
            </footer>
          </div>

          <aside className="hidden lg:block">
            {/* Sidebar widgets stack here: the table of contents now, and affiliate product boxes
                (managed from /admin) can be added below it. */}
            <div className="sticky top-28 space-y-8">
              {tocHeadings.length > 0 && <TableOfContents headings={tocHeadings} variant="rail" />}
              <Link
                href="/blog/"
                className="block rounded-2xl bg-ink p-5 text-cream transition hover:bg-ink/90"
              >
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gold">Not sure which curl?</p>
                <p className="mt-2 font-serif text-lg leading-snug">Compare J, B, C and D curls side by side</p>
                <span className="mt-3 inline-block text-sm text-gold">Browse the guides →</span>
              </Link>
            </div>
          </aside>
        </div>
      </article>

      <Suspense fallback={null}>
        <Comments postId={item.id} />
      </Suspense>

      <Suspense fallback={null}>
        <MoreReading current={item.slug} categorySlugs={item.categories.map((c) => c.slug)} />
      </Suspense>
    </>
  );
}

function ShareLinks({ url, title, image }: { url: string; title: string; image: string | null }) {
  const u = encodeURIComponent(url);
  const t = encodeURIComponent(title);
  const links = [
    {
      label: "Pinterest",
      href: `https://pinterest.com/pin/create/button/?url=${u}&description=${t}${image ? `&media=${encodeURIComponent(image)}` : ""}`,
    },
    { label: "Facebook", href: `https://www.facebook.com/sharer/sharer.php?u=${u}` },
    { label: "X", href: `https://x.com/intent/post?url=${u}&text=${t}` },
    { label: "Email", href: `mailto:?subject=${t}&body=${u}` },
  ];
  return (
    <div className="flex flex-wrap items-center gap-2 border-y border-ink/10 py-5">
      <span className="mr-2 text-sm font-semibold">Share this guide</span>
      {links.map((l) => (
        <a
          key={l.label}
          href={l.href}
          target={l.label === "Email" ? undefined : "_blank"}
          rel="noopener noreferrer"
          className="rounded-full border border-ink/15 px-3 py-1.5 text-xs font-medium transition hover:border-gold hover:bg-gold"
        >
          {l.label}
        </a>
      ))}
    </div>
  );
}

/** Previous/next post, then up to three related posts (same topic first, then newest). */
async function MoreReading({ current, categorySlugs }: { current: string; categorySlugs: string[] }) {
  const all = await getPublishedPosts();
  const i = all.findIndex((p) => p.slug === current);
  const newer = i > 0 ? all[i - 1] : null;
  const older = i >= 0 && i < all.length - 1 ? all[i + 1] : null;

  const specific = categorySlugs.filter((s) => s !== "general" && s !== "uncategorized");
  const score = (p: PostSummary) => p.categories.filter((c) => specific.includes(c.slug) || categorySlugs.includes(c.slug)).length;
  const related = all
    .filter((p) => p.slug !== current && p.slug !== newer?.slug && p.slug !== older?.slug)
    .map((p, order) => ({ p, s: score(p), order }))
    .sort((a, b) => b.s - a.s || a.order - b.order)
    .slice(0, 3)
    .map((x) => x.p);

  return (
    <div className="mx-auto max-w-6xl px-4 pt-16">
      {(newer || older) && (
        <nav aria-label="More articles" className="grid gap-4 sm:grid-cols-2">
          {older ? <AdjacentLink post={older} label="Previous guide" align="left" /> : <span />}
          {newer && <AdjacentLink post={newer} label="Next guide" align="right" />}
        </nav>
      )}
      {related.length > 0 && (
        <section aria-labelledby="keep-reading" className="mt-16">
          <div className="flex items-end justify-between gap-4 border-b-2 border-ink pb-4">
            <h2 id="keep-reading" className="font-serif text-3xl">Keep reading</h2>
            <Link href="/blog/" className="text-sm font-semibold text-gold-deep hover:underline">All guides →</Link>
          </div>
          <div className="mt-8">
            <PostGrid posts={related} />
          </div>
        </section>
      )}
    </div>
  );
}

function AdjacentLink({ post, label, align }: { post: PostSummary; label: string; align: "left" | "right" }) {
  return (
    <Link
      href={`/${post.slug}/`}
      className={`group flex flex-col rounded-2xl bg-white p-5 ring-1 ring-sand transition hover:ring-gold ${
        align === "right" ? "sm:items-end sm:text-right" : ""
      }`}
    >
      <span className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">
        {align === "left" ? "← " : ""}
        {label}
        {align === "right" ? " →" : ""}
      </span>
      <span className="mt-2 font-serif text-lg leading-snug group-hover:text-gold-deep">{post.title}</span>
    </Link>
  );
}
