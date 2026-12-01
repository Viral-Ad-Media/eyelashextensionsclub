/** Lash curl letters, from straightest to most curled. */
export const CURLS = [
  { letter: "J", slug: "j-curls", blurb: "Barely-there lift. Reads as your own lashes." },
  { letter: "B", slug: "b-curls", blurb: "A soft sweep for subtle definition." },
  { letter: "C", slug: "c-curls", blurb: "The crowd favourite: lifted but natural." },
  { letter: "D", slug: "d-curls", blurb: "Dramatic, wide-open, doll-eye curl." },
] as const;

export type CurlLetter = (typeof CURLS)[number]["letter"];

// One lash stroke per curl: same root, increasingly curled tip.
const STROKE: Record<CurlLetter, string> = {
  J: "M0 0 C 0 -34, 3 -62, 14 -84",
  B: "M0 0 C -1 -34, 6 -64, 26 -80",
  C: "M0 0 C -3 -38, 14 -72, 40 -70",
  D: "M0 0 C -5 -48, 26 -88, 48 -56",
};

/**
 * A small drawing of a lash at a given curl, used as the blog's visual signature.
 * Purely decorative: always pair it with the curl's name in text.
 */
export function CurlMark({ letter, className }: { letter: CurlLetter; className?: string }) {
  const d = STROKE[letter];
  return (
    <svg viewBox="0 0 120 110" aria-hidden="true" className={className} fill="none">
      <path d="M8 98 Q 60 80 112 98" stroke="currentColor" strokeWidth="3" strokeLinecap="round" opacity="0.35" />
      {[28, 46, 64, 82].map((x, i) => (
        <path
          key={x}
          d={d}
          transform={`translate(${x} ${93 - Math.abs(i - 1.5) * 2}) scale(${0.82 + (i === 1 || i === 2 ? 0.12 : 0)})`}
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
        />
      ))}
    </svg>
  );
}
