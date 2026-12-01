import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CURLS, CurlMark } from "@/components/blog/curl-mark";
import { ArchiveRow, CompactCard, FeatureCard } from "@/components/post-card";
import { getCategories, getPublishedPosts, type PostSummary } from "@/lib/posts";

export const metadata: Metadata = {
  title: "Blog",
  description: "Every guide on Eyelash Extensions Club: lash types, curls, lifts, tinting, brows and aftercare.",
  alternates: { canonical: "/blog/" },
};

export default function BlogPage() {
  return (
    <Suspense fallback={<BlogSkeleton />}>
      <Blog />
    </Suspense>
  );
}

async function Blog() {
  const [posts, categories] = await Promise.all([getPublishedPosts(), getCategories()]);
  const counts = new Map<string, number>();
  for (const p of posts) for (const c of p.categories) counts.set(c.slug, (counts.get(c.slug) ?? 0) + 1);
  const topics = categories.filter((c) => c.slug !== "uncategorized" && (counts.get(c.slug) ?? 0) > 0);
  const avgMinutes = posts.length ? Math.round(posts.reduce((n, p) => n + p.readingMinutes, 0) / posts.length) : 0;

  const [lead, ...rest] = posts;
  const sideStories = rest.slice(0, 3);
  const archive = rest.slice(3);

  return (
    <>
      {/* Masthead */}
      <section className="relative overflow-hidden border-b border-ink/10">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 size-[28rem] rounded-full bg-gold/15 blur-3xl"
        />
        <div className="relative mx-auto max-w-6xl px-4 pb-10 pt-14 sm:pt-20">
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-gold-deep">The Lash Blog</p>
          <div className="mt-4 grid items-end gap-8 lg:grid-cols-[1fr_auto]">
            <div>
              <h1 className="max-w-3xl font-serif text-5xl leading-[1.05] sm:text-7xl">
                Lash talk, <em className="text-gold-deep">minus</em> the jargon.
              </h1>
              <p className="mt-5 max-w-xl text-lg text-muted">
                Curls, lifts, tints, brows and aftercare, explained plainly, so you walk into your next
                appointment knowing exactly what to ask for.
              </p>
            </div>
            {posts.length > 0 && (
              <dl className="grid grid-cols-3 gap-6 rounded-2xl bg-white/70 px-6 py-5 ring-1 ring-sand backdrop-blur sm:gap-10">
                <Stat value={posts.length} label="guides" />
                <Stat value={topics.length} label="topics" />
                <Stat value={avgMinutes} label="min avg read" />
              </dl>
            )}
          </div>

          {topics.length > 0 && (
            <nav aria-label="Topics" className="-mx-4 mt-10 overflow-x-auto px-4 [scrollbar-width:none]">
              <ul className="flex w-max gap-2">
                <li>
                  <span className="inline-flex items-center gap-2 rounded-full bg-ink px-4 py-2 text-sm font-semibold text-cream">
                    All
                    <span className="rounded-full bg-gold px-1.5 text-xs text-ink">{posts.length}</span>
                  </span>
                </li>
                {topics.map((c) => (
                  <li key={c.slug}>
                    <Link
                      href={`/category/${c.slug}/`}
                      className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-medium ring-1 ring-sand transition hover:bg-gold hover:ring-gold"
                    >
                      {c.name}
                      <span className="text-xs text-muted">{counts.get(c.slug)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          )}
        </div>
      </section>

      {!lead ? (
        <p className="mx-auto max-w-6xl px-4 py-16 text-muted">No articles yet.</p>
      ) : (
        <>
          {/* Lead story + three more */}
          <section aria-labelledby="latest" className="mx-auto max-w-6xl px-4 py-12">
            <h2 id="latest" className="sr-only">Latest articles</h2>
            <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
              <FeatureCard post={lead} />
              {sideStories.length > 0 && (
                <div className="flex flex-col gap-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted">Also new</p>
                  {sideStories.map((p) => (
                    <CompactCard key={p.slug} post={p} />
                  ))}
                </div>
              )}
            </div>
          </section>

          <CurlFinder counts={counts} />

          {archive.length > 0 && <Archive posts={archive} startAt={1} />}
        </>
      )}
    </>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div>
      <dt className="sr-only">{label}</dt>
      <dd className="font-serif text-3xl leading-none sm:text-4xl">{value}</dd>
      <dd className="mt-1 text-xs uppercase tracking-wider text-muted">{label}</dd>
    </div>
  );
}

/** J, B, C, D: a visual shortcut into the curl categories. */
function CurlFinder({ counts }: { counts: Map<string, number> }) {
  return (
    <section aria-labelledby="curl-finder" className="bg-ink text-cream">
      <div className="mx-auto max-w-6xl px-4 py-14">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-gold">Find your curl</p>
            <h2 id="curl-finder" className="mt-3 font-serif text-3xl sm:text-4xl">From barely-there to doll-eye</h2>
          </div>
          <p className="max-w-sm text-sm text-cream/60">
            Lash curls go by letter. The further along the alphabet, the more lift. Tap one to read everything about it.
          </p>
        </div>
        <ul className="mt-10 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {CURLS.map((c) => (
            <li key={c.letter}>
              <Link
                href={`/category/${c.slug}/`}
                className="group flex h-full flex-col rounded-2xl bg-cream/5 p-5 ring-1 ring-cream/10 transition hover:bg-cream/10 hover:ring-gold"
              >
                <div className="flex items-start justify-between">
                  <span className="font-serif text-6xl leading-none text-gold">{c.letter}</span>
                  <CurlMark letter={c.letter} className="w-20 text-cream/70 transition group-hover:text-gold" />
                </div>
                <p className="mt-4 font-semibold">{c.letter}-curl</p>
                <p className="mt-1 text-sm text-cream/60">{c.blurb}</p>
                <p className="mt-auto pt-4 text-xs font-semibold uppercase tracking-wider text-gold">
                  {counts.get(c.slug) ?? 0} {counts.get(c.slug) === 1 ? "guide" : "guides"} →
                </p>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Archive({ posts, startAt }: { posts: PostSummary[]; startAt: number }) {
  const half = Math.ceil(posts.length / 2);
  const columns = [posts.slice(0, half), posts.slice(half)];
  return (
    <section aria-labelledby="archive" className="mx-auto max-w-6xl px-4 py-14">
      <div className="flex items-end justify-between gap-4 border-b-2 border-ink pb-4">
        <h2 id="archive" className="font-serif text-3xl sm:text-4xl">The archive</h2>
        <p className="text-sm text-muted">Older guides, newest first</p>
      </div>
      <div className="grid gap-x-12 lg:grid-cols-2">
        {columns.map((col, ci) => (
          <div key={ci}>
            {col.map((p, i) => (
              <ArchiveRow key={p.slug} post={p} index={startAt + (ci === 0 ? i : half + i)} />
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}

function BlogSkeleton() {
  return (
    <div className="mx-auto max-w-6xl animate-pulse px-4 py-20">
      <div className="h-4 w-32 rounded bg-sand" />
      <div className="mt-6 h-16 max-w-2xl rounded bg-sand" />
      <div className="mt-12 h-96 rounded-3xl bg-sand" />
    </div>
  );
}
