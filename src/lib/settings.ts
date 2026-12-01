import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { db, schema } from "@/db";
import { CONTENT_TAG, isMissingTable } from "@/lib/posts";

export type Settings = {
  /** A post can't be published (or updated while published) below this SEO score. */
  seoMinScore: number;
  /** Turn the publish gate off without changing the score. */
  seoEnforce: boolean;
  /** Show the comment form and approved comments under blog posts. */
  commentsOpen: boolean;
};

export const DEFAULT_SETTINGS: Settings = {
  seoMinScore: 80,
  seoEnforce: true,
  commentsOpen: false,
};

function parse(rows: { key: string; value: string }[]): Settings {
  const map = new Map(rows.map((r) => [r.key, r.value]));
  const num = Number(map.get("seoMinScore"));
  return {
    seoMinScore: Number.isFinite(num) && num >= 0 && num <= 100 ? num : DEFAULT_SETTINGS.seoMinScore,
    seoEnforce: map.has("seoEnforce") ? map.get("seoEnforce") === "1" : DEFAULT_SETTINGS.seoEnforce,
    commentsOpen: map.has("commentsOpen") ? map.get("commentsOpen") === "1" : DEFAULT_SETTINGS.commentsOpen,
  };
}

/** Fresh read for the admin and for server actions. */
export async function getSettings(): Promise<Settings> {
  try {
    return parse(await db.select().from(schema.setting));
  } catch (e) {
    if (isMissingTable(e)) return DEFAULT_SETTINGS;
    throw e;
  }
}

/** Cached read for public pages; saving settings calls updateTag(CONTENT_TAG). */
export async function getPublicSettings(): Promise<Settings> {
  "use cache";
  cacheTag(CONTENT_TAG);
  cacheLife("days");
  return getSettings();
}

export async function saveSettings(values: Partial<Settings>) {
  const rows = Object.entries(values).map(([key, v]) => ({
    key,
    value: typeof v === "boolean" ? (v ? "1" : "0") : String(v),
  }));
  for (const row of rows) {
    await db
      .insert(schema.setting)
      .values(row)
      .onConflictDoUpdate({ target: schema.setting.key, set: { value: row.value } });
  }
}
