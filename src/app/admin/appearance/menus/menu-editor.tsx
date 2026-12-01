"use client";

import { useState } from "react";
import type { FooterColumn, MenuLink } from "@/lib/menus";
import { saveMenusAction } from "../../actions";

type Option = { label: string; href: string; group: string };

function LinkList({ links, onChange, options }: { links: MenuLink[]; onChange: (l: MenuLink[]) => void; options: Option[] }) {
  const [pick, setPick] = useState("");
  const [custom, setCustom] = useState({ label: "", href: "" });
  const move = (i: number, d: -1 | 1) => {
    const next = [...links];
    const j = i + d;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  const groups = [...new Set(options.map((o) => o.group))];
  return (
    <div>
      <ul style={{ listStyle: "none", padding: 0, margin: "0 0 10px", display: "grid", gap: 6 }}>
        {links.map((l, i) => (
          <li key={i} style={{ display: "flex", gap: 6, alignItems: "center", background: "#f6f7f7", border: "1px solid #dcdcde", padding: 6, flexWrap: "wrap" }}>
            <input type="text" aria-label="Navigation label" value={l.label} onChange={(e) => onChange(links.map((x, k) => (k === i ? { ...x, label: e.target.value } : x)))} style={{ width: 160 }} />
            <input type="text" aria-label="URL" value={l.href} onChange={(e) => onChange(links.map((x, k) => (k === i ? { ...x, href: e.target.value } : x)))} style={{ flex: 1, minWidth: 160 }} />
            <button type="button" className="adm-btn adm-btn-small" aria-label="Move up" onClick={() => move(i, -1)} disabled={i === 0}>↑</button>
            <button type="button" className="adm-btn adm-btn-small" aria-label="Move down" onClick={() => move(i, 1)} disabled={i === links.length - 1}>↓</button>
            <button type="button" className="adm-link-danger" onClick={() => onChange(links.filter((_, k) => k !== i))}>Remove</button>
          </li>
        ))}
        {!links.length && <li style={{ color: "#646970" }}>No links yet.</li>}
      </ul>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
        <select value={pick} onChange={(e) => setPick(e.target.value)} aria-label="Add a page, post or category" style={{ maxWidth: 280 }}>
          <option value="">Add a page, post or category…</option>
          {groups.map((g) => (
            <optgroup key={g} label={g}>
              {options.filter((o) => o.group === g).map((o) => <option key={o.href} value={o.href}>{o.label}</option>)}
            </optgroup>
          ))}
        </select>
        <button
          type="button"
          className="adm-btn"
          disabled={!pick}
          onClick={() => {
            const o = options.find((x) => x.href === pick);
            if (o) onChange([...links, { label: o.label, href: o.href }]);
            setPick("");
          }}
        >Add to Menu</button>
        <span style={{ color: "#646970" }}>or</span>
        <input type="text" placeholder="Label" value={custom.label} onChange={(e) => setCustom({ ...custom, label: e.target.value })} style={{ width: 120 }} />
        <input type="text" placeholder="/path/ or https://…" value={custom.href} onChange={(e) => setCustom({ ...custom, href: e.target.value })} style={{ width: 180 }} />
        <button
          type="button"
          className="adm-btn"
          disabled={!custom.label.trim() || !/^(\/|https:\/\/)/.test(custom.href.trim())}
          onClick={() => {
            onChange([...links, { label: custom.label.trim(), href: custom.href.trim() }]);
            setCustom({ label: "", href: "" });
          }}
        >Add Custom Link</button>
      </div>
    </div>
  );
}

export function MenuEditor({ header: h0, footerColumns: f0, options }: { header: MenuLink[]; footerColumns: FooterColumn[]; options: Option[] }) {
  const [header, setHeader] = useState(h0);
  const [cols, setCols] = useState<FooterColumn[]>(f0.length ? f0 : [{ title: "", links: [] }]);
  return (
    <form action={saveMenusAction.bind(null, "menus")}>
      <input type="hidden" name="menus" value={JSON.stringify({ header, footerColumns: cols })} />
      <section className="adm-postbox">
        <h2 className="hndle">Header menu</h2>
        <div className="inside">
          <p style={{ marginTop: 0, color: "#646970" }}>Shown in the top bar on every page (and in the mobile menu).</p>
          <LinkList links={header} onChange={setHeader} options={options} />
        </div>
      </section>
      {cols.map((c, i) => (
        <section key={i} className="adm-postbox">
          <h2 className="hndle">
            <span>Footer column {i + 1}</span>
            <button type="button" className="adm-link-danger" style={{ fontWeight: 400 }} onClick={() => setCols(cols.filter((_, k) => k !== i))}>Remove column</button>
          </h2>
          <div className="inside">
            <label style={{ display: "block", marginBottom: 10 }}>
              Column title{" "}
              <input type="text" value={c.title} onChange={(e) => setCols(cols.map((x, k) => (k === i ? { ...x, title: e.target.value } : x)))} style={{ width: 220 }} />
            </label>
            <LinkList links={c.links} onChange={(links) => setCols(cols.map((x, k) => (k === i ? { ...x, links } : x)))} options={options} />
          </div>
        </section>
      ))}
      <p style={{ display: "flex", gap: 8 }}>
        {cols.length < 3 && <button type="button" className="adm-btn" onClick={() => setCols([...cols, { title: "", links: [] }])}>+ Add footer column</button>}
        <button className="adm-btn adm-btn-primary adm-btn-large">Save Menus</button>
      </p>
    </form>
  );
}
