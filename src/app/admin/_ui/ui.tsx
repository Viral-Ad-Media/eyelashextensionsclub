import Link from "next/link";
import { scoreTone } from "@/lib/seo/analyze";

export function PageHeader({ title, addNew }: { title: string; addNew?: { href: string; label: string } }) {
  return (
    <div style={{ marginBottom: 6 }}>
      <h1 className="adm-title">{title}</h1>
      {addNew && <Link href={addNew.href} className="adm-add-new">{addNew.label}</Link>}
    </div>
  );
}

export function Notice({ tone = "success", children }: { tone?: "success" | "error" | "warning" | "info"; children: React.ReactNode }) {
  return (
    <div className={`adm-notice adm-notice-${tone}`} role={tone === "error" ? "alert" : "status"}>
      <p>{children}</p>
    </div>
  );
}

export function ScoreBadge({ score, title }: { score: number | null; title?: string }) {
  const tone = scoreTone(score);
  return (
    <span className={`adm-score ${tone}`} title={title}>
      {score == null ? "N/A" : `${score} / 100`}
    </span>
  );
}

export function StatusLinks({
  base,
  current,
  links,
}: {
  base: string;
  current: string;
  links: { key: string; label: string; count: number; hideEmpty?: boolean }[];
}) {
  const shown = links.filter((l) => !l.hideEmpty || l.count > 0 || l.key === current);
  return (
    <ul className="adm-subsubsub">
      {shown.map((l) => (
        <li key={l.key}>
          <Link href={l.key ? `${base}?status=${l.key}` : base} className={current === l.key ? "current" : ""}>
            {l.label} <span className="count">({l.count})</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function Postbox({ title, children, actions }: { title: string; children: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <section className="adm-postbox">
      <h2 className="hndle">
        <span>{title}</span>
        {actions}
      </h2>
      <div className="inside">{children}</div>
    </section>
  );
}

export function formatAdminDate(d: Date) {
  return new Date(d).toLocaleDateString("en-US", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: "UTC" })
    .replace(/(\d+)\/(\d+)\/(\d+)/, "$3/$1/$2");
}
