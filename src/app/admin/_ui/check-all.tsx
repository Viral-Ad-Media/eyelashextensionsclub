"use client";

import { useEffect } from "react";

/** Wires every "select all" checkbox in a list table to the row checkboxes in the same form. */
export function CheckAllScript() {
  useEffect(() => {
    const handler = (e: Event) => {
      const box = e.target as HTMLInputElement;
      if (!box.matches("[data-check-all]")) return;
      box.form?.querySelectorAll<HTMLInputElement>('input[name="ids"]').forEach((c) => (c.checked = box.checked));
    };
    document.addEventListener("change", handler);
    return () => document.removeEventListener("change", handler);
  }, []);
  return null;
}
