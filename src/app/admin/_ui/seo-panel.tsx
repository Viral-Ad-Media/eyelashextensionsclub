"use client";

import { useState } from "react";
import { GROUP_LABELS, LIMITS, parseKeywords, type CheckGroup, type SeoResult } from "@/lib/seo/analyze";

type Field = "seoTitle" | "seoDescription" | "focusKeyword" | "slug";

function Meter({ n, min, max }: { n: number; min: number; max: number }) {
  const pct = Math.min(100, (n / max) * 100);
  const color = n === 0 ? "#dcdcde" : n < min ? "#ff9f43" : n <= max ? "#10ac84" : "#ee5253";
  return (
    <div className="adm-meter" aria-hidden>
      <i style={{ width: `${pct}%`, background: color }} />
    </div>
  );
}

function highlight(text: string, kw: string) {
  if (!kw) return text;
  const i = text.toLowerCase().indexOf(kw.toLowerCase());
  if (i < 0) return text;
  return (
    <>
      {text.slice(0, i)}
      <mark>{text.slice(i, i + kw.length)}</mark>
      {text.slice(i + kw.length)}
    </>
  );
}

export function SeoPanel(props: {
  seo: SeoResult;
  siteUrl: string;
  title: string;
  slug: string;
  seoTitle: string;
  seoDescription: string;
  excerpt: string;
  focusKeyword: string;
  minScore: number;
  enforce: boolean;
  onChange: (field: Field, value: string) => void;
}) {
  const { seo } = props;
  const [tab, setTab] = useState<"general" | "snippet">("general");
  const [kwDraft, setKwDraft] = useState("");
  const keywords = parseKeywords(props.focusKeyword);
  const effectiveTitle = props.seoTitle || props.title;
  const effectiveDesc = props.seoDescription || props.excerpt;
  const host = props.siteUrl.replace(/^https?:\/\//, "").replace(/\/$/, "");
  const tone = seo.score >= 80 ? "good" : seo.score >= 50 ? "ok" : "bad";
  const toneColor = { good: "#10ac84", ok: "#ff9f43", bad: "#ee5253" }[tone];

  function addKeyword(raw: string) {
    const next = parseKeywords([...keywords, ...raw.split(",")].join(",")).slice(0, 5);
    props.onChange("focusKeyword", next.join(", "));
    setKwDraft("");
  }
  function removeKeyword(k: string) {
    props.onChange("focusKeyword", keywords.filter((x) => x !== k).join(", "));
  }

  const groups: CheckGroup[] = ["basic", "additional", "title", "readability"];

  return (
    <section className="adm-postbox" aria-label="SEO">
      <h2 className="hndle">
        <span>SEO</span>
        <span className={`adm-score ${tone}`}>{seo.score} / 100</span>
      </h2>
      <div className="adm-seo-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === "general"} className={tab === "general" ? "on" : ""} onClick={() => setTab("general")}>General</button>
        <button type="button" role="tab" aria-selected={tab === "snippet"} className={tab === "snippet" ? "on" : ""} onClick={() => setTab("snippet")}>Edit Snippet</button>
      </div>
      <div className="inside">
        {/* Search preview, always visible like the plugin it is modeled on */}
        <div className="adm-serp" aria-label="Search result preview">
          <div className="url">{host} <span>› {props.slug || "…"}</span></div>
          <div className="t">{highlight(effectiveTitle.length > 60 ? `${effectiveTitle.slice(0, 57)}…` : effectiveTitle || "Add a title", keywords[0] ?? "")}</div>
          <div className="d">
            {effectiveDesc
              ? highlight(effectiveDesc.length > 160 ? `${effectiveDesc.slice(0, 157)}…` : effectiveDesc, keywords[0] ?? "")
              : <span style={{ color: "#999" }}>Write a meta description in Edit Snippet. Search engines may otherwise pick random text from the post.</span>}
          </div>
        </div>

        {tab === "snippet" && (
          <div style={{ display: "grid", gap: 14, marginTop: 16 }}>
            <label>
              <span style={{ display: "flex", justifyContent: "space-between" }}>
                <strong>SEO title</strong>
                <span style={{ color: "#646970" }}>{effectiveTitle.length} / {LIMITS.titleMax}</span>
              </span>
              <input type="text" value={props.seoTitle} placeholder={props.title} onChange={(e) => props.onChange("seoTitle", e.target.value)} style={{ width: "100%", marginTop: 4 }} />
              <Meter n={effectiveTitle.length} min={LIMITS.titleMin} max={LIMITS.titleMax} />
              <span style={{ color: "#646970", fontSize: 12 }}>Leave empty to use the post title.</span>
            </label>
            <label>
              <span style={{ display: "flex", justifyContent: "space-between" }}>
                <strong>Permalink</strong>
                <span style={{ color: "#646970" }}>{props.slug.length} / {LIMITS.urlMax}</span>
              </span>
              <input type="text" value={props.slug} onChange={(e) => props.onChange("slug", e.target.value)} style={{ width: "100%", marginTop: 4 }} />
              <Meter n={props.slug.length} min={1} max={LIMITS.urlMax} />
            </label>
            <label>
              <span style={{ display: "flex", justifyContent: "space-between" }}>
                <strong>Meta description</strong>
                <span style={{ color: "#646970" }}>{effectiveDesc.length} / {LIMITS.descriptionMax}</span>
              </span>
              <textarea rows={3} value={props.seoDescription} placeholder={props.excerpt} onChange={(e) => props.onChange("seoDescription", e.target.value)} style={{ width: "100%", marginTop: 4 }} />
              <Meter n={effectiveDesc.length} min={LIMITS.descriptionMin} max={LIMITS.descriptionMax} />
              <span style={{ color: "#646970", fontSize: 12 }}>Leave empty to use the excerpt.</span>
            </label>
          </div>
        )}

        {tab === "general" && (
          <>
            <div style={{ marginTop: 16 }}>
              <label htmlFor="focus-kw" style={{ fontWeight: 600, display: "block", marginBottom: 4 }}>
                Focus keyword <span style={{ fontWeight: 400, color: "#646970" }}>(first is primary, up to 5, separated by commas)</span>
              </label>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center", border: "1px solid #8c8f94", borderRadius: 4, padding: 4, background: "#fff" }}>
                {keywords.map((k, i) => (
                  <span key={k} className={`adm-chip ${i === 0 ? "primary" : ""}`}>
                    {i === 0 && <span aria-label="Primary">★</span>}
                    {k}
                    <button type="button" aria-label={`Remove ${k}`} onClick={() => removeKeyword(k)}>×</button>
                  </span>
                ))}
                <input
                  id="focus-kw"
                  type="text"
                  value={kwDraft}
                  placeholder={keywords.length ? "Add secondary keyword" : "e.g. lash extension aftercare"}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (v.includes(",")) addKeyword(v);
                    else setKwDraft(v);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      if (kwDraft.trim()) addKeyword(kwDraft);
                    } else if (e.key === "Backspace" && !kwDraft && keywords.length) {
                      removeKeyword(keywords[keywords.length - 1]);
                    }
                  }}
                  onBlur={() => kwDraft.trim() && addKeyword(kwDraft)}
                  style={{ flex: 1, minWidth: 160, border: 0, boxShadow: "none" }}
                />
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 16, margin: "16px 0 8px" }}>
              <div
                aria-hidden
                style={{
                  width: 64, height: 64, borderRadius: "50%", flex: "none",
                  background: `conic-gradient(${toneColor} ${seo.score * 3.6}deg, #e2e4e7 0)`,
                  display: "grid", placeItems: "center",
                }}
              >
                <div style={{ width: 50, height: 50, borderRadius: "50%", background: "#fff", display: "grid", placeItems: "center", fontWeight: 700, fontSize: 16 }}>{seo.score}</div>
              </div>
              <div style={{ color: "#50575e" }}>
                <div><strong>{seo.stats.words.toLocaleString("en-US")}</strong> words · keyword density <strong>{seo.stats.density}%</strong> · {seo.stats.internalLinks} internal / {seo.stats.externalLinks} external links</div>
                {props.enforce && (
                  <div style={{ marginTop: 4, color: seo.score >= props.minScore ? "#008a20" : "#b32d2e" }}>
                    {seo.score >= props.minScore ? "Ready to publish." : `Needs ${props.minScore - seo.score} more point${props.minScore - seo.score === 1 ? "" : "s"} to publish.`}
                  </div>
                )}
              </div>
            </div>

            {groups.map((g) => {
              const items = seo.checks.filter((c) => c.group === g);
              const bad = items.filter((c) => c.status !== "pass").length;
              return (
                <details key={g} className="adm-checkgroup" open={g === "basic" || bad > 0}>
                  <summary>
                    <span>{GROUP_LABELS[g]}</span>
                    <span style={{ fontWeight: 400, color: bad ? "#b32d2e" : "#008a20" }}>
                      {bad ? `${bad} ${bad === 1 ? "issue" : "issues"}` : "All good"}
                    </span>
                  </summary>
                  <ul>
                    {items.map((c) => (
                      <li key={c.id}>
                        <span className={`adm-dot ${c.status}`} aria-label={c.status}>{c.status === "pass" ? "✓" : c.status === "warn" ? "!" : "×"}</span>
                        <span><strong style={{ fontWeight: 600 }}>{c.label}.</strong> {c.message}</span>
                      </li>
                    ))}
                  </ul>
                </details>
              );
            })}
          </>
        )}
      </div>
    </section>
  );
}
