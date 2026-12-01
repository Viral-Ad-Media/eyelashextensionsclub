"use client";

import { useEffect, useState } from "react";
import type { TocHeading } from "@/lib/toc";

/**
 * "In this article" list. Highlights the section you're reading.
 * `variant="rail"` is the sticky desktop sidebar; `variant="inline"` is the collapsible
 * box shown above the article on smaller screens.
 */
export function TableOfContents({
  headings,
  variant,
}: {
  headings: TocHeading[];
  variant: "rail" | "inline";
}) {
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    if (variant !== "rail") return;
    const els = headings
      .map((h) => document.getElementById(h.id))
      .filter((el): el is HTMLElement => Boolean(el));
    if (els.length === 0) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive(visible[0].target.id);
      },
      { rootMargin: "-80px 0px -65% 0px", threshold: 0 },
    );
    els.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [headings, variant]);

  let n = 0;
  const list = (
    <ol className="space-y-1 text-sm">
      {headings.map((h) => {
        const isActive = active === h.id;
        if (h.level === 2) n++;
        return (
          <li key={h.id} className={h.level === 3 ? "pl-7" : undefined}>
            <a
              href={`#${h.id}`}
              className={`group flex gap-3 rounded-lg px-2 py-1.5 leading-snug transition ${
                isActive ? "bg-sand text-ink" : "text-muted hover:text-ink"
              }`}
            >
              {h.level === 2 && (
                <span className={`font-serif tabular-nums ${isActive ? "text-gold-deep" : "text-gold-deep/60"}`}>
                  {String(n).padStart(2, "0")}
                </span>
              )}
              <span>{h.text}</span>
            </a>
          </li>
        );
      })}
    </ol>
  );

  if (variant === "inline") {
    return (
      <details className="group rounded-2xl bg-white p-4 ring-1 ring-sand open:pb-5">
        <summary className="flex cursor-pointer list-none items-center justify-between font-semibold">
          In this article
          <span aria-hidden="true" className="text-gold-deep transition group-open:rotate-45">+</span>
        </summary>
        <nav aria-label="Table of contents" className="mt-3">
          {list}
        </nav>
      </details>
    );
  }

  return (
    <nav aria-label="Table of contents">
      <p className="px-2 text-xs font-semibold uppercase tracking-[0.18em] text-gold-deep">In this article</p>
      <div className="mt-3">{list}</div>
    </nav>
  );
}
