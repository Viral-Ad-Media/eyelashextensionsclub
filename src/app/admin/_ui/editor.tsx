"use client";

import Link from "next/link";
import { useActionState, useEffect, useMemo, useRef, useState, startTransition } from "react";
import { analyzeSeo, countWords, htmlToText, parseKeywords } from "@/lib/seo/analyze";
import { autosavePost, savePost, trashPost, type SaveState } from "../actions";
import { SeoPanel } from "./seo-panel";
import { MediaPicker, type MediaItem } from "./media-picker";
import { AffiliateBuilder, ButtonBuilder } from "./block-builder";
import { parseAffiliate, renderColumns, renderGallery, type AffiliateProduct } from "@/lib/blocks";

export type EditorPost = {
  id: number | null;
  type: "post" | "page";
  status: "draft" | "published" | "trash";
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  coverImage: string;
  coverImageAlt: string;
  seoTitle: string;
  seoDescription: string;
  focusKeyword: string;
  publishedAt: string;
  categories: string[];
  showToc: boolean;
};

type Props = {
  post: EditorPost;
  categories: { slug: string; name: string }[];
  otherKeywords: string[];
  siteUrl: string;
  minScore: number;
  enforce: boolean;
  media: MediaItem[];
  saved?: string;
  revisionCount?: number;
  /** An autosave newer than the saved post, offered for restoring. */
  autosave?: AutosaveData | null;
  /** Set when a revision was loaded into the editor from the Revisions screen. */
  restoredFrom?: string | null;
};

export type AutosaveData = {
  savedAt: string;
  title: string;
  excerpt: string;
  content: string;
  seoTitle: string;
  seoDescription: string;
  focusKeyword: string;
};

const NEW_DRAFT_KEY = "adm-autosave-new";

function slugify(s: string) {
  return s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 120);
}

export function Editor(props: Props) {
  const { post: initial, siteUrl } = props;
  const [p, setP] = useState(initial);
  const [slugTouched, setSlugTouched] = useState(!!initial.slug);
  const [mode, setMode] = useState<"visual" | "text">("visual");
  const [picker, setPicker] = useState<null | "content" | "cover" | "gallery">(null);
  const [builder, setBuilder] = useState<null | { kind: "affiliate"; initial: AffiliateProduct | null } | { kind: "button" }>(null);
  const savedRange = useRef<Range | null>(null);
  const editingBlock = useRef<HTMLElement | null>(null);
  const [dirty, setDirty] = useState(!!props.restoredFrom);
  const [autosavedAt, setAutosavedAt] = useState<string | null>(null);
  const [offer, setOffer] = useState<AutosaveData | null>(props.autosave ?? null);
  const visualRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const save = useMemo(() => savePost.bind(null, initial.id), [initial.id]);
  const [state, dispatch, pending] = useActionState<SaveState, FormData>(save, null);

  const set = <K extends keyof EditorPost>(k: K, v: EditorPost[K]) => {
    setP((cur) => ({ ...cur, [k]: v }));
    setDirty(true);
  };

  // Fill the visual editor when it is shown; after that it is the source of truth while typing.
  useEffect(() => {
    if (mode === "visual" && visualRef.current && visualRef.current.innerHTML !== p.content) {
      visualRef.current.innerHTML = p.content;
    }
    lockBlocks();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  // Autosave every minute while there are unsaved changes: to the server for saved posts
  // (never touching the live version), to this browser for a post that has no id yet.
  const latest = useRef(p);
  latest.current = p;
  useEffect(() => {
    if (!dirty) return;
    const t = setInterval(async () => {
      const cur = latest.current;
      const content = mode === "visual" && visualRef.current ? visualRef.current.innerHTML.replace(/ contenteditable="false"/g, "") : cur.content;
      const data = {
        title: cur.title,
        excerpt: cur.excerpt,
        content,
        seoTitle: cur.seoTitle,
        seoDescription: cur.seoDescription,
        focusKeyword: cur.focusKeyword,
      };
      if (initial.id) {
        const res = await autosavePost(initial.id, data);
        if ("savedAt" in res) setAutosavedAt(res.savedAt);
      } else {
        try {
          localStorage.setItem(NEW_DRAFT_KEY, JSON.stringify({ ...data, savedAt: new Date().toISOString() }));
          setAutosavedAt(new Date().toISOString());
        } catch {}
      }
    }, 60_000);
    return () => clearInterval(t);
  }, [dirty, initial.id, mode]);

  // A new post: offer back whatever was autosaved in this browser.
  useEffect(() => {
    if (initial.id) return;
    try {
      const raw = localStorage.getItem(NEW_DRAFT_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (raw) setOffer(JSON.parse(raw));
    } catch {}
  }, [initial.id]);

  function restoreAutosave(a: AutosaveData) {
    setP((cur) => ({ ...cur, title: a.title, excerpt: a.excerpt, content: a.content, seoTitle: a.seoTitle, seoDescription: a.seoDescription, focusKeyword: a.focusKeyword }));
    if (visualRef.current) visualRef.current.innerHTML = a.content;
    lockBlocks();
    setDirty(true);
    setOffer(null);
  }

  // Warn before leaving with unsaved changes.
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => {
      if (dirty && !pending) e.preventDefault();
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty, pending]);

  const host = useMemo(() => new URL(siteUrl).host, [siteUrl]);
  const seo = useMemo(
    () =>
      analyzeSeo({
        title: p.title,
        seoTitle: p.seoTitle,
        seoDescription: p.seoDescription,
        excerpt: p.excerpt,
        slug: p.slug || slugify(p.title),
        content: p.content,
        focusKeyword: p.focusKeyword,
        coverImage: p.coverImage,
        coverImageAlt: p.coverImageAlt,
        siteHost: host,
        otherKeywords: props.otherKeywords,
      }),
    [p, host, props.otherKeywords],
  );

  const isPost = p.type === "post";
  const gated = isPost && props.enforce && seo.score < props.minScore;
  const live = initial.status === "published";

  function submit(status: "draft" | "published") {
    const fd = new FormData();
    const content = mode === "visual" && visualRef.current ? visualRef.current.innerHTML : p.content;
    const entries: Record<string, string> = {
      title: p.title,
      slug: p.slug,
      type: p.type,
      status,
      excerpt: p.excerpt,
      content,
      coverImage: p.coverImage,
      coverImageAlt: p.coverImageAlt,
      seoTitle: p.seoTitle,
      seoDescription: p.seoDescription,
      focusKeyword: p.focusKeyword,
      publishedAt: p.publishedAt,
      showToc: p.showToc ? "1" : "0",
    };
    for (const [k, v] of Object.entries(entries)) fd.set(k, v);
    for (const c of p.categories) fd.append("categories", c);
    setDirty(false);
    if (!initial.id) {
      try {
        localStorage.removeItem(NEW_DRAFT_KEY);
      } catch {}
    }
    startTransition(() => dispatch(fd));
  }

  /* ---------- editing commands ---------- */

  function exec(cmd: string, value?: string) {
    visualRef.current?.focus();
    document.execCommand(cmd, false, value);
    syncVisual();
  }
  function syncVisual() {
    if (visualRef.current) set("content", visualRef.current.innerHTML.replace(/ contenteditable="false"/g, ""));
  }
  /** Blocks are edited through their builder, not by typing inside them. */
  function lockBlocks() {
    visualRef.current?.querySelectorAll<HTMLElement>(".aff-box, .blk-gallery").forEach((el) => {
      el.contentEditable = "false";
    });
  }
  /** Remember where the cursor was before a dialog takes focus, so blocks land there. */
  function rememberSelection() {
    const sel = window.getSelection();
    const root = visualRef.current;
    savedRange.current =
      sel && sel.rangeCount && root && root.contains(sel.getRangeAt(0).commonAncestorContainer) ? sel.getRangeAt(0).cloneRange() : null;
  }
  function openBlock(kind: "affiliate" | "button" | "gallery" | "columns2" | "columns3") {
    rememberSelection();
    editingBlock.current = null;
    if (kind === "affiliate") setBuilder({ kind: "affiliate", initial: null });
    else if (kind === "button") setBuilder({ kind: "button" });
    else if (kind === "gallery") setPicker("gallery");
    else insertHtml(renderColumns(kind === "columns2" ? 2 : 3));
  }
  function wrapText(before: string, after = "") {
    const ta = textRef.current;
    if (!ta) return;
    const { selectionStart: a, selectionEnd: b, value } = ta;
    const next = value.slice(0, a) + before + value.slice(a, b) + after + value.slice(b);
    set("content", next);
    requestAnimationFrame(() => {
      ta.focus();
      ta.selectionStart = a + before.length;
      ta.selectionEnd = b + before.length;
    });
  }
  function insertHtml(html: string) {
    if (mode === "visual") {
      const root = visualRef.current;
      if (!root) return;
      // Editing an existing block: swap it in place.
      if (editingBlock.current && root.contains(editingBlock.current)) {
        editingBlock.current.outerHTML = html;
        editingBlock.current = null;
        lockBlocks();
        syncVisual();
        return;
      }
      // Insert as whole blocks after the paragraph/heading holding the cursor. (The browser's
      // insertHTML command would flatten a block that lands inside a heading into inline text.)
      const tpl = document.createElement("template");
      tpl.innerHTML = html;
      let anchor: Node | null = savedRange.current?.startContainer ?? null;
      while (anchor && anchor.parentNode !== root) anchor = anchor.parentNode;
      const last = tpl.content.lastChild;
      if (anchor) root.insertBefore(tpl.content, anchor.nextSibling);
      else root.appendChild(tpl.content);
      savedRange.current = null;
      if (last) {
        const sel = window.getSelection();
        const r = document.createRange();
        r.selectNodeContents(last);
        r.collapse(false);
        sel?.removeAllRanges();
        sel?.addRange(r);
      }
      lockBlocks();
      syncVisual();
    } else {
      wrapText(html);
    }
  }
  function addLink() {
    const url = window.prompt("Link URL (https://… or /a-post-on-this-site/)");
    if (!url) return;
    if (mode === "visual") exec("createLink", url);
    else wrapText(`<a href="${url.replace(/"/g, "&quot;")}">`, "</a>");
  }

  const visualTools: [string, string, () => void][] = [
    ["B", "Bold", () => exec("bold")],
    ["I", "Italic", () => exec("italic")],
    ["H2", "Heading 2", () => exec("formatBlock", "<h2>")],
    ["H3", "Heading 3", () => exec("formatBlock", "<h3>")],
    ["¶", "Paragraph", () => exec("formatBlock", "<p>")],
    ["• List", "Bulleted list", () => exec("insertUnorderedList")],
    ["1. List", "Numbered list", () => exec("insertOrderedList")],
    ["“ ”", "Quote", () => exec("formatBlock", "<blockquote>")],
    ["Link", "Insert link", addLink],
    ["Unlink", "Remove link", () => exec("unlink")],
    ["—", "Horizontal line", () => exec("insertHorizontalRule")],
    ["↶", "Undo", () => exec("undo")],
    ["↷", "Redo", () => exec("redo")],
  ];
  const textTools: [string, string, () => void][] = [
    ["b", "Bold", () => wrapText("<strong>", "</strong>")],
    ["i", "Italic", () => wrapText("<em>", "</em>")],
    ["h2", "Heading 2", () => wrapText("<h2>", "</h2>")],
    ["h3", "Heading 3", () => wrapText("<h3>", "</h3>")],
    ["p", "Paragraph", () => wrapText("<p>", "</p>")],
    ["ul", "Bulleted list", () => wrapText("<ul>\n<li>", "</li>\n</ul>")],
    ["ol", "Numbered list", () => wrapText("<ol>\n<li>", "</li>\n</ol>")],
    ["li", "List item", () => wrapText("<li>", "</li>")],
    ["b-quote", "Quote", () => wrapText("<blockquote>", "</blockquote>")],
    ["link", "Insert link", addLink],
    ["code", "Code", () => wrapText("<code>", "</code>")],
  ];

  const words = countWords(htmlToText(p.content));
  const kwList = parseKeywords(p.focusKeyword);

  return (
    <>
      {props.restoredFrom && !state && (
        <div className="adm-notice adm-notice-info" role="status">
          <p>Loaded the revision from {props.restoredFrom}. Review it, then click {initial.status === "published" ? "Update" : "Save Draft"} to restore it.</p>
        </div>
      )}
      {offer && (
        <div className="adm-notice adm-notice-warning" role="status">
          <p>
            There is an autosave of this {p.type} from {new Date(offer.savedAt).toLocaleString()} that is more recent than the version below.{" "}
            <button type="button" className="adm-link" onClick={() => restoreAutosave(offer)}>Restore the autosave</button>{" · "}
            <button
              type="button"
              className="adm-link"
              onClick={() => {
                setOffer(null);
                if (!initial.id) {
                  try {
                    localStorage.removeItem(NEW_DRAFT_KEY);
                  } catch {}
                }
              }}
            >Dismiss</button>
          </p>
        </div>
      )}
      {props.saved && !state && (
        <div className="adm-notice adm-notice-success" role="status">
          <p>
            {props.saved === "published" ? `${isPost ? "Post" : "Page"} published.` : `${isPost ? "Post" : "Page"} draft saved.`}{" "}
            {props.saved === "published" && <Link href={`/${initial.slug}/`} target="_blank">View {p.type}</Link>}
          </p>
        </div>
      )}
      {state?.error && (
        <div className="adm-notice adm-notice-error" role="alert">
          <p><strong>{state.error}</strong></p>
          {state.failing && (
            <ul style={{ margin: "0 0 8px 18px", listStyle: "disc" }}>
              {state.failing.slice(0, 12).map((f) => <li key={f}>{f}</li>)}
            </ul>
          )}
        </div>
      )}

      <form
        className="adm-edit"
        onSubmit={(e) => {
          e.preventDefault();
          const intent = ((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null)?.value;
          submit(intent === "publish" ? "published" : "draft");
        }}
      >
        <div>
          <div className="adm-titlewrap">
            <label className="sr-only" htmlFor="title">Title</label>
            <input
              id="title"
              type="text"
              placeholder="Add title"
              value={p.title}
              required
              onChange={(e) => {
                const title = e.target.value;
                setP((cur) => ({ ...cur, title, slug: slugTouched ? cur.slug : slugify(title) }));
                setDirty(true);
              }}
            />
          </div>
          <div className="adm-permalink">
            <strong>Permalink:</strong>
            <span>{siteUrl.replace(/\/$/, "")}/</span>
            <input
              aria-label="URL slug"
              type="text"
              value={p.slug}
              onChange={(e) => {
                setSlugTouched(true);
                set("slug", e.target.value.toLowerCase().replace(/\s+/g, "-"));
              }}
              onBlur={(e) => set("slug", slugify(e.target.value) || slugify(p.title))}
              style={{ minHeight: 24, fontSize: 13, padding: "0 6px", width: Math.max(160, p.slug.length * 7.5) }}
            />
            <span>/</span>
            {live && <Link href={`/${initial.slug}/`} target="_blank" className="adm-btn adm-btn-small">View</Link>}
          </div>

          <div style={{ display: "flex", gap: 6, marginBottom: 6, flexWrap: "wrap" }}>
            <button type="button" className="adm-btn" onMouseDown={(e) => e.preventDefault()} onClick={() => { rememberSelection(); setPicker("content"); }}>🖼 Add Media</button>
            <details className="adm-blockmenu">
              <summary className="adm-btn" onMouseDown={rememberSelection}>＋ Add Block ▾</summary>
              <ul>
                {([
                  ["affiliate", "🛍 Affiliate product", "Image, link, price, rating, pros and cons"],
                  ["button", "🔘 Button", "A call-to-action link styled as a button"],
                  ["gallery", "🖼 Gallery", "Several images in a grid"],
                  ["columns2", "▥ 2 columns", "Side-by-side text"],
                  ["columns3", "▥ 3 columns", "Three columns of text"],
                ] as const).map(([k, label, desc]) => (
                  <li key={k}>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={(e) => {
                        (e.currentTarget.closest("details") as HTMLDetailsElement).open = false;
                        openBlock(k);
                      }}
                    >
                      <strong>{label}</strong>
                      <span>{desc}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </details>
            {mode === "visual" && <span style={{ color: "#646970", alignSelf: "center", fontSize: 12 }}>Double-click a product box to edit it.</span>}
          </div>

          <div className="adm-editor">
            <div className="adm-editor-tabs">
              <span style={{ color: "#646970", paddingBottom: 6 }}>{isPost ? "Post" : "Page"} content</span>
              <div className="tabs">
                <button
                  type="button"
                  className={mode === "visual" ? "on" : ""}
                  onClick={() => setMode("visual")}
                >Visual</button>
                <button
                  type="button"
                  className={mode === "text" ? "on" : ""}
                  onClick={() => {
                    syncVisual();
                    setMode("text");
                  }}
                >Text</button>
              </div>
            </div>
            <div className="adm-toolbar" role="toolbar" aria-label="Formatting">
              {(mode === "visual" ? visualTools : textTools).map(([label, title, fn]) => (
                <button key={title} type="button" title={title} aria-label={title} onMouseDown={(e) => e.preventDefault()} onClick={fn}>
                  {label === "B" || label === "b" ? <strong>{label}</strong> : label === "I" || label === "i" ? <em>{label}</em> : label}
                </button>
              ))}
            </div>
            {mode === "visual" ? (
              <div
                ref={visualRef}
                className="adm-visual"
                contentEditable
                suppressContentEditableWarning
                role="textbox"
                aria-multiline
                aria-label="Content"
                onInput={syncVisual}
                onBlur={syncVisual}
                onDoubleClick={(e) => {
                  const box = (e.target as HTMLElement).closest<HTMLElement>(".aff-box");
                  if (box) {
                    editingBlock.current = box;
                    setBuilder({ kind: "affiliate", initial: parseAffiliate(box.getAttribute("data-aff")) });
                  }
                }}
              />
            ) : (
              <textarea
                ref={textRef}
                className="adm-text"
                aria-label="Content (HTML)"
                value={p.content}
                onChange={(e) => set("content", e.target.value)}
              />
            )}
            <div className="adm-statusbar">
              <span>Word count: {words.toLocaleString("en-US")}</span>
              <span>
                {dirty ? "Unsaved changes" : "All changes saved"}
                {autosavedAt && dirty ? ` · Draft autosaved at ${new Date(autosavedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : ""}
              </span>
            </div>
          </div>

          <section className="adm-postbox" style={{ marginTop: 20 }}>
            <h2 className="hndle">Excerpt</h2>
            <div className="inside">
              <label className="sr-only" htmlFor="excerpt">Excerpt</label>
              <textarea id="excerpt" rows={3} style={{ width: "100%" }} value={p.excerpt} onChange={(e) => set("excerpt", e.target.value)} />
              <p style={{ color: "#646970", margin: "4px 0 0" }}>A short summary shown on the blog and category pages.</p>
            </div>
          </section>

          <SeoPanel
            seo={seo}
            siteUrl={siteUrl}
            title={p.title}
            slug={p.slug || slugify(p.title)}
            seoTitle={p.seoTitle}
            seoDescription={p.seoDescription}
            excerpt={p.excerpt}
            focusKeyword={p.focusKeyword}
            onChange={(k, v) => set(k, v)}
            minScore={props.minScore}
            enforce={props.enforce && isPost}
          />
        </div>

        <aside>
          <section className="adm-postbox">
            <h2 className="hndle">Publish</h2>
            <div className="adm-misc">
              <div>
                Status: <strong>{initial.status === "published" ? "Published" : initial.status === "trash" ? "Trash" : "Draft"}</strong>
              </div>
              {initial.id && (props.revisionCount ?? 0) > 0 && (
                <div>
                  Revisions: <strong>{props.revisionCount}</strong>{" "}
                  <Link href={`/admin/posts/${initial.id}/revisions/`}>Browse</Link>
                </div>
              )}
              <div>
                <label htmlFor="publishedAt">{live ? "Published on:" : "Publish date:"}</label>
                <input id="publishedAt" type="date" value={p.publishedAt} onChange={(e) => set("publishedAt", e.target.value)} />
              </div>
              <div>
                SEO: <span className={`adm-score ${seo.score >= 80 ? "good" : seo.score >= 50 ? "ok" : "bad"}`}>{seo.score} / 100</span>
                {kwList[0] ? null : <span style={{ color: "#646970" }}>no focus keyword</span>}
              </div>
              {gated && (
                <div style={{ color: "#b32d2e" }}>
                  Needs {props.minScore}+ to {live ? "update while published" : "publish"}. You can still save a draft.
                </div>
              )}
            </div>
            <div className="adm-major">
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {!live && (
                  <button type="submit" value="draft" className="adm-btn" disabled={pending}>Save Draft</button>
                )}
                {live && (
                  <button type="submit" value="draft" className="adm-btn" disabled={pending} title="Takes the post off the site">Unpublish</button>
                )}
              </div>
              <button
                type="submit"
                value="publish"
                className="adm-btn adm-btn-primary adm-btn-large"
                disabled={pending || gated}
                title={gated ? `SEO score must be at least ${props.minScore}` : undefined}
              >
                {pending ? "Saving…" : live ? "Update" : "Publish"}
              </button>
            </div>
            {initial.id && (
              <div style={{ padding: "0 12px 10px", background: "#f6f7f7" }}>
                <button type="button" className="adm-link-danger" onClick={() => startTransition(() => trashPost(initial.id!))}>
                  Move to Trash
                </button>
              </div>
            )}
          </section>

          {isPost && (
            <section className="adm-postbox">
              <h2 className="hndle">Categories</h2>
              <div className="inside" style={{ maxHeight: 220, overflowY: "auto" }}>
                {props.categories.map((c) => (
                  <label key={c.slug} style={{ display: "flex", alignItems: "center", gap: 6, padding: "3px 0" }}>
                    <input
                      type="checkbox"
                      checked={p.categories.includes(c.slug)}
                      onChange={(e) =>
                        set("categories", e.target.checked ? [...p.categories, c.slug] : p.categories.filter((s) => s !== c.slug))
                      }
                    />
                    {c.name}
                  </label>
                ))}
                <p style={{ margin: "8px 0 0" }}><Link href="/admin/categories/">+ Add New Category</Link></p>
              </div>
            </section>
          )}

          <section className="adm-postbox">
            <h2 className="hndle">Table of Contents</h2>
            <div className="inside">
              <label style={{ display: "flex", gap: 6, alignItems: "flex-start" }}>
                <input type="checkbox" checked={p.showToc} onChange={(e) => set("showToc", e.target.checked)} style={{ marginTop: 1 }} />
                <span>Show a table of contents on this {isPost ? "post" : "page"}</span>
              </label>
              <p style={{ color: "#646970", margin: "6px 0 0" }}>Built from the H2 and H3 headings. It appears when there are at least 3 H2s.</p>
            </div>
          </section>

          <section className="adm-postbox">
            <h2 className="hndle">Featured image</h2>
            <div className="inside">
              {p.coverImage ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.coverImage} alt={p.coverImageAlt} style={{ width: "100%", height: "auto", display: "block", marginBottom: 8 }} />
                  <label style={{ display: "block" }}>
                    Alt text
                    <input type="text" value={p.coverImageAlt} onChange={(e) => set("coverImageAlt", e.target.value)} style={{ width: "100%", marginTop: 2 }} />
                  </label>
                  <p style={{ margin: "8px 0 0", display: "flex", gap: 12 }}>
                    <button type="button" className="adm-link" onClick={() => setPicker("cover")}>Replace image</button>
                    <button type="button" className="adm-link-danger" onClick={() => { set("coverImage", ""); set("coverImageAlt", ""); }}>Remove featured image</button>
                  </p>
                </>
              ) : (
                <button type="button" className="adm-link" onClick={() => setPicker("cover")}>Set featured image</button>
              )}
            </div>
          </section>
        </aside>
      </form>

      {builder?.kind === "affiliate" && (
        <AffiliateBuilder
          initial={builder.initial}
          media={props.media}
          onClose={() => {
            editingBlock.current = null;
            setBuilder(null);
          }}
          onInsert={(html) => {
            insertHtml(html + (editingBlock.current ? "" : "<p></p>"));
            setBuilder(null);
          }}
        />
      )}
      {builder?.kind === "button" && (
        <ButtonBuilder
          onClose={() => setBuilder(null)}
          onInsert={(html) => {
            insertHtml(html);
            setBuilder(null);
          }}
        />
      )}
      {picker === "gallery" && (
        <MediaPicker
          items={props.media}
          title="Create gallery"
          button="Insert gallery"
          onClose={() => setPicker(null)}
          onPickMany={(ms) => {
            insertHtml(renderGallery(ms, ms.length === 2 || ms.length === 4 ? 2 : ms.length >= 6 ? 3 : (Math.min(3, ms.length) as 2 | 3)));
            setPicker(null);
          }}
        />
      )}
      {picker && picker !== "gallery" && (
        <MediaPicker
          items={props.media}
          title={picker === "cover" ? "Featured image" : "Add media"}
          button={picker === "cover" ? "Set featured image" : "Insert into post"}
          onClose={() => setPicker(null)}
          onPick={(m) => {
            if (picker === "cover") {
              setP((cur) => ({ ...cur, coverImage: m.url, coverImageAlt: m.alt || cur.coverImageAlt }));
              setDirty(true);
            } else {
              const alt = (m.alt || "").replace(/"/g, "&quot;");
              insertHtml(`<figure><img src="${m.url.replace(/"/g, "%22")}" alt="${alt.replace(/</g, "&lt;")}"></figure><p></p>`);
            }
            setPicker(null);
          }}
        />
      )}
    </>
  );
}
