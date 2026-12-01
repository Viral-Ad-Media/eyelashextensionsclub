"use client";

import Link from "next/link";
import { useState } from "react";
import { parseWxr, type WxrCategory, type WxrItem } from "@/lib/wxr";
import { importBatch } from "../../actions";

const BATCH = 10;

export function Importer() {
  const [parsed, setParsed] = useState<{ name: string; categories: WxrCategory[]; items: WxrItem[]; skipped: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [existing, setExisting] = useState<"skip" | "overwrite">("skip");
  const [drafts, setDrafts] = useState(false);
  const [progress, setProgress] = useState<{ done: number; created: number; updated: number; skipped: string[] } | null>(null);
  const [running, setRunning] = useState(false);

  async function pick(file: File | undefined) {
    setError(null);
    setParsed(null);
    setProgress(null);
    if (!file) return;
    try {
      const r = parseWxr(await file.text());
      if (!r.items.length) throw new Error("No posts or pages were found in this file.");
      setParsed({ name: file.name, ...r });
    } catch (e) {
      setError((e as Error).message || "This file could not be read.");
    }
  }

  async function run() {
    if (!parsed) return;
    setRunning(true);
    const acc = { done: 0, created: 0, updated: 0, skipped: [] as string[] };
    setProgress({ ...acc });
    try {
      for (let i = 0; i < parsed.items.length; i += BATCH) {
        const batch = parsed.items.slice(i, i + BATCH);
        const r = await importBatch(batch, i === 0 ? parsed.categories : [], { existing, drafts });
        acc.done += batch.length;
        acc.created += r.created;
        acc.updated += r.updated;
        acc.skipped.push(...r.skipped);
        setProgress({ ...acc, skipped: [...acc.skipped] });
      }
    } catch (e) {
      setError(`The import stopped: ${(e as Error).message}`);
    }
    setRunning(false);
  }

  const posts = parsed?.items.filter((i) => i.type === "post").length ?? 0;
  const pages = parsed?.items.filter((i) => i.type === "page").length ?? 0;
  const finished = progress && parsed && progress.done === parsed.items.length && !running;

  return (
    <div className="adm-postbox" style={{ padding: 16, maxWidth: 720 }}>
      <label style={{ display: "block" }}>
        <strong>Choose a file from your computer</strong> (.xml)
        <input type="file" accept=".xml,application/xml,text/xml" onChange={(e) => pick(e.target.files?.[0])} style={{ display: "block", marginTop: 6 }} disabled={running} />
      </label>
      {error && <div className="adm-notice adm-notice-error" role="alert" style={{ marginTop: 12 }}><p>{error}</p></div>}
      {parsed && !finished && (
        <>
          <p style={{ marginTop: 14 }}>
            <strong>{parsed.name}</strong> contains {posts} post{posts === 1 ? "" : "s"}, {pages} page{pages === 1 ? "" : "s"} and{" "}
            {parsed.categories.length} categor{parsed.categories.length === 1 ? "y" : "ies"}
            {parsed.skipped > 0 && <> ({parsed.skipped} other items such as menus and revisions will be skipped)</>}.
          </p>
          <fieldset style={{ border: 0, padding: 0, margin: "10px 0" }}>
            <legend style={{ fontWeight: 600, marginBottom: 4 }}>When a post or page with the same URL already exists</legend>
            <label style={{ display: "block", margin: "4px 0" }}><input type="radio" checked={existing === "skip"} onChange={() => setExisting("skip")} /> Skip it (keep what is on this site)</label>
            <label style={{ display: "block", margin: "4px 0" }}><input type="radio" checked={existing === "overwrite"} onChange={() => setExisting("overwrite")} /> Replace it with the imported version</label>
          </fieldset>
          <label style={{ display: "block", margin: "10px 0" }}>
            <input type="checkbox" checked={drafts} onChange={(e) => setDrafts(e.target.checked)} /> Import everything as drafts, so nothing goes live until I review it
          </label>
          <button type="button" className="adm-btn adm-btn-primary" onClick={run} disabled={running}>
            {running ? `Importing… ${progress?.done ?? 0} of ${parsed.items.length}` : "Run Importer"}
          </button>
        </>
      )}
      {finished && (
        <div className="adm-notice adm-notice-success" role="status" style={{ marginTop: 14 }}>
          <p>
            All done. {progress.created} created, {progress.updated} replaced, {progress.skipped.length} skipped.{" "}
            <Link href="/admin/posts/">Go to Posts</Link> · <Link href="/admin/seo/">Check SEO scores</Link>
          </p>
          {progress.skipped.length > 0 && (
            <ul style={{ margin: "0 0 8px 18px", listStyle: "disc" }}>
              {progress.skipped.slice(0, 30).map((s, i) => <li key={i}>{s}</li>)}
              {progress.skipped.length > 30 && <li>…and {progress.skipped.length - 30} more</li>}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
