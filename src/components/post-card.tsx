import Image from "next/image";
import Link from "next/link";
import type { PostSummary } from "@/lib/posts";
import { formatDate } from "@/lib/site";

function Meta({ post, className = "" }: { post: PostSummary; className?: string }) {
  return (
    <p className={`flex flex-wrap items-center gap-x-2 text-xs ${className}`}>
      <time dateTime={post.publishedAt.toISOString()}>{formatDate(post.publishedAt)}</time>
      <span aria-hidden="true">·</span>
      <span>{post.readingMinutes} min read</span>
    </p>
  );
}

function CategoryLink({ post, className = "" }: { post: PostSummary; className?: string }) {
  const cat = post.categories[0];
  if (!cat) return null;
  return (
    <Link
      href={`/category/${cat.slug}/`}
      className={`relative z-10 text-xs font-semibold uppercase tracking-[0.16em] hover:underline ${className}`}
    >
      {cat.name}
    </Link>
  );
}

/** The standard card used in grids (home page, category pages, "keep reading"). */
export function PostCard({ post }: { post: PostSummary }) {
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-sand transition hover:-translate-y-0.5 hover:shadow-lg hover:ring-gold/60">
      <div className="relative aspect-[3/2] overflow-hidden bg-sand">
        {post.coverImage && (
          <Image
            src={post.coverImage}
            alt=""
            fill
            sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
            className="object-cover transition duration-500 group-hover:scale-105"
          />
        )}
      </div>
      <div className="flex flex-1 flex-col p-5">
        <CategoryLink post={post} className="text-gold-deep" />
        <h3 className="mt-2 font-serif text-xl leading-snug">
          {/* The title link covers the whole card, so the card is one big click target. */}
          <Link href={`/${post.slug}/`} className="after:absolute after:inset-0 group-hover:text-gold-deep">
            {post.title}
          </Link>
        </h3>
        {post.excerpt && <p className="mt-2 line-clamp-3 text-sm text-muted">{post.excerpt}</p>}
        <Meta post={post} className="mt-auto pt-4 text-muted" />
      </div>
    </article>
  );
}

export function PostGrid({ posts }: { posts: PostSummary[] }) {
  if (posts.length === 0) return <p className="text-muted">No articles yet.</p>;
  return (
    <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {posts.map((p) => (
        <PostCard key={p.slug} post={p} />
      ))}
    </div>
  );
}

/** The big lead story at the top of the blog. */
export function FeatureCard({ post }: { post: PostSummary }) {
  return (
    <article className="group relative grid overflow-hidden rounded-3xl bg-ink text-cream shadow-xl md:grid-cols-[1.15fr_1fr]">
      <div className="relative aspect-[4/3] overflow-hidden md:aspect-auto md:min-h-[26rem]">
        {post.coverImage && (
          <Image
            src={post.coverImage}
            alt=""
            fill
            priority
            sizes="(min-width: 1024px) 640px, 100vw"
            className="object-cover transition duration-700 group-hover:scale-105"
          />
        )}
        <span className="absolute left-4 top-4 rounded-full bg-gold px-3 py-1 text-xs font-bold uppercase tracking-[0.16em] text-ink">
          Latest
        </span>
      </div>
      <div className="flex flex-col justify-center gap-4 p-7 sm:p-10">
        <CategoryLink post={post} className="text-gold" />
        <h2 className="font-serif text-3xl leading-tight sm:text-4xl">
          <Link href={`/${post.slug}/`} className="after:absolute after:inset-0 group-hover:text-gold">
            {post.title}
          </Link>
        </h2>
        {post.excerpt && <p className="text-cream/75">{post.excerpt}</p>}
        <div className="mt-2 flex items-center justify-between gap-4">
          <Meta post={post} className="text-cream/60" />
          <span
            aria-hidden="true"
            className="grid size-11 shrink-0 place-items-center rounded-full bg-gold text-ink transition group-hover:translate-x-1"
          >
            →
          </span>
        </div>
      </div>
    </article>
  );
}

/** A compact horizontal card, used beside the lead story. */
export function CompactCard({ post }: { post: PostSummary }) {
  return (
    <article className="group relative flex gap-4 rounded-2xl bg-white p-3 ring-1 ring-sand transition hover:ring-gold/60">
      <div className="relative aspect-square w-28 shrink-0 overflow-hidden rounded-xl bg-sand sm:w-32">
        {post.coverImage && (
          <Image src={post.coverImage} alt="" fill sizes="128px" className="object-cover transition duration-500 group-hover:scale-105" />
        )}
      </div>
      <div className="flex min-w-0 flex-col justify-center py-1 pr-2">
        <CategoryLink post={post} className="text-gold-deep" />
        <h3 className="mt-1.5 font-serif text-lg leading-snug">
          <Link href={`/${post.slug}/`} className="after:absolute after:inset-0 group-hover:text-gold-deep">
            {post.title}
          </Link>
        </h3>
        <Meta post={post} className="mt-2 text-muted" />
      </div>
    </article>
  );
}

/** A numbered row for the archive list: "01  Title ... 6 min". */
export function ArchiveRow({ post, index }: { post: PostSummary; index: number }) {
  return (
    <article className="group relative grid grid-cols-[auto_1fr_auto] items-center gap-4 border-b border-ink/10 py-5 sm:gap-6">
      <span className="font-serif text-3xl tabular-nums text-gold-deep/50 transition group-hover:text-gold-deep sm:text-4xl">
        {String(index).padStart(2, "0")}
      </span>
      <div className="min-w-0">
        <CategoryLink post={post} className="text-gold-deep" />
        <h3 className="mt-1 font-serif text-lg leading-snug sm:text-xl">
          <Link href={`/${post.slug}/`} className="after:absolute after:inset-0 group-hover:text-gold-deep">
            {post.title}
          </Link>
        </h3>
        <Meta post={post} className="mt-1.5 text-muted" />
      </div>
      <div className="relative hidden aspect-[4/3] w-28 overflow-hidden rounded-xl bg-sand sm:block">
        {post.coverImage && (
          <Image src={post.coverImage} alt="" fill sizes="112px" className="object-cover transition duration-500 group-hover:scale-105" />
        )}
      </div>
    </article>
  );
}
