import { useEffect } from "react";
import pages from "./pages.json";

// Per-route head tags for the public pages.
//
// The raw HTML each crawler fetches already carries the right tags:
// scripts/prerender-meta.mjs writes one HTML file per entry in pages.json at
// build time. This hook only keeps the head in step when a visitor moves
// between public pages inside the SPA, where no new HTML is fetched.

export const SITE = "https://yam.limited";

export type PageMeta = { path: string; title: string; description: string };

/** Absolute canonical URL: the home page keeps its slash, nothing else does. */
export const canonicalFor = (path: string) => (path === "/" ? `${SITE}/` : `${SITE}${path}`);

function setAttr(selector: string, attr: string, value: string) {
  const el = document.head.querySelector(selector);
  // A missing tag means index.html was edited; log it rather than inventing one.
  if (!el) {
    console.warn(`usePageMeta: no element for ${selector}`);
    return;
  }
  el.setAttribute(attr, value);
}

export function usePageMeta(path: string) {
  useEffect(() => {
    const page = (pages as PageMeta[]).find((p) => p.path === path);
    if (!page) {
      console.warn(`usePageMeta: ${path} is not in src/seo/pages.json`);
      return;
    }
    const url = canonicalFor(page.path);
    document.title = page.title;
    setAttr('meta[name="description"]', "content", page.description);
    setAttr('link[rel="canonical"]', "href", url);
    setAttr('meta[property="og:title"]', "content", page.title);
    setAttr('meta[property="og:description"]', "content", page.description);
    setAttr('meta[property="og:url"]', "content", url);
  }, [path]);
}
