import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { CONTENT_TAG, isMissingTable } from "@/lib/posts";

/** Normalizes "old-post", "/old-post" or a full URL on this site to "/old-post/". */
export function normalizePath(input: string): string | null {
  let v = input.trim();
  if (!v) return null;
  v = v.replace(/^https?:\/\/[^/]+/i, "");
  if (!v.startsWith("/")) v = `/${v}`;
  v = v.split("#")[0].split("?")[0];
  if (!/^\/[A-Za-z0-9\-._~%/]*$/.test(v) || v.includes("//")) return null;
  if (!/\.[a-z0-9]+$/i.test(v) && !v.endsWith("/")) v += "/";
  return v.toLowerCase();
}

/** The redirect for a path, if one exists. Cached until a redirect or post changes. */
export async function findRedirect(path: string) {
  "use cache";
  cacheTag(CONTENT_TAG);
  cacheLife("days");
  try {
    const [row] = await db.select().from(schema.redirect).where(eq(schema.redirect.source, path.toLowerCase()));
    return row ? { destination: row.destination, permanent: row.permanent } : null;
  } catch (e) {
    if (isMissingTable(e)) return null;
    throw e;
  }
}
