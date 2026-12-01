/* Simple original line icons for the admin menu (24x24, currentColor). */
const s = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" } as const;

export const Icons = {
  dashboard: (
    <svg viewBox="0 0 24 24" aria-hidden {...s}><path d="M3 15a9 9 0 0 1 18 0" /><path d="M12 15l4-5" /><circle cx="12" cy="15" r="1.4" /><path d="M3 19h18" /></svg>
  ),
  posts: (
    <svg viewBox="0 0 24 24" aria-hidden {...s}><path d="M15 3l6 6-9.5 9.5-6 1.5 1.5-6z" /><path d="M13 5l6 6" /></svg>
  ),
  media: (
    <svg viewBox="0 0 24 24" aria-hidden {...s}><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="9" cy="10" r="1.8" /><path d="M21 16l-5-5-8 8" /></svg>
  ),
  pages: (
    <svg viewBox="0 0 24 24" aria-hidden {...s}><path d="M7 3h7l5 5v13H7z" /><path d="M14 3v5h5" /><path d="M10 13h6M10 17h6" /></svg>
  ),
  comments: (
    <svg viewBox="0 0 24 24" aria-hidden {...s}><path d="M4 5h16v11H9l-5 4z" /></svg>
  ),
  users: (
    <svg viewBox="0 0 24 24" aria-hidden {...s}><circle cx="12" cy="8" r="4" /><path d="M4 21c1-4.5 4.5-6 8-6s7 1.5 8 6" /></svg>
  ),
  settings: (
    <svg viewBox="0 0 24 24" aria-hidden {...s}><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" /><circle cx="16" cy="6" r="2" /><circle cx="10" cy="12" r="2" /><circle cx="18" cy="18" r="2" /></svg>
  ),
  seo: (
    <svg viewBox="0 0 24 24" aria-hidden {...s}><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg>
  ),
  appearance: (
    <svg viewBox="0 0 24 24" aria-hidden {...s}><path d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 2-2s-1-1.5-1-2.5 1-1.5 2-1.5h2a4 4 0 0 0 4-4c0-4.4-4-8-9-8z" /><circle cx="7.5" cy="11" r="1" /><circle cx="10" cy="7" r="1" /><circle cx="15" cy="7" r="1" /></svg>
  ),
  tools: (
    <svg viewBox="0 0 24 24" aria-hidden {...s}><path d="M14.5 6.5a4 4 0 0 0 5 5L21 13l-1.5 1.5-1.5-1.5-7.5 7.5a2.1 2.1 0 0 1-3-3L15 10l-1.5-1.5L15 7z" /></svg>
  ),
  home: (
    <svg viewBox="0 0 24 24" aria-hidden {...s}><path d="M3 11l9-7 9 7" /><path d="M5 10v10h14V10" /></svg>
  ),
  plus: (
    <svg viewBox="0 0 24 24" aria-hidden {...s}><path d="M12 5v14M5 12h14" /></svg>
  ),
  menu: (
    <svg viewBox="0 0 24 24" aria-hidden {...s}><path d="M4 6h16M4 12h16M4 18h16" /></svg>
  ),
};
