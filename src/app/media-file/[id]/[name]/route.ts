import { eq } from "drizzle-orm";
import { db, schema } from "@/db";

const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"]);

/** Serves an image uploaded in /admin. Files are immutable (a new upload gets a new id). */
export async function GET(_req: Request, ctx: RouteContext<"/media-file/[id]/[name]">) {
  const { id } = await ctx.params;
  const n = Number(id);
  if (!Number.isInteger(n)) return new Response("Not found", { status: 404 });
  const [row] = await db.select().from(schema.media).where(eq(schema.media.id, n));
  if (!row || !ALLOWED.has(row.mimeType)) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(row.data), {
    headers: {
      "Content-Type": row.mimeType,
      "Content-Length": String(row.data.length),
      "Cache-Control": "public, max-age=31536000, immutable",
      "Content-Disposition": "inline",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
