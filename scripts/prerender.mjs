// Runs after every build (postbuild), before verify-build.mjs.
//
// The site is a single-page app. Until Dec 2026 every route was served the
// same empty dist/index.html: crawlers saw no words, and /ontology and
// /sardinia declared the home page as their canonical, so Google folded them
// into it. For each public route in src/seo/pages.json this writes an HTML
// file with:
//   - that route's title, description, canonical and Open Graph tags;
//   - the page itself, rendered by the SSR bundle (src/entry-server.tsx), so
//     crawlers that never run JavaScript read the content. The browser
//     hydrates it (src/main.tsx).
//
// Output: / → dist/index.html, /ontology → dist/ontology.html, and
// dist/shell.html, the empty app shell that vercel.json serves for every other
// route (/app/*, /login, unknown URLs), so they do not show the home page.
//
// vercel.json must rewrite each route to its file ahead of the catch-all; the
// build fails if one is missing, so a new page cannot silently fall back.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const SITE = 'https://yam.limited'
const INDEX = 'dist/index.html'
const SSR_ENTRY = 'dist-ssr/entry-server.js'
const ROOT_EMPTY = '<div id="root"></div>'
const MIN_WORDS = 150 // a page rendering far less than this has lost its content

const fail = (message) => {
  console.error('')
  console.error('  ✗ ' + message)
  console.error('')
  process.exit(1)
}

const escapeAttr = (s) =>
  s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

const canonicalFor = (path) => (path === '/' ? `${SITE}/` : `${SITE}${path}`)

const wordCount = (html) =>
  html
    .replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ')
    .replace(/<[^>]*>/g, ' ')
    .split(/\s+/)
    .filter(Boolean).length

// Each tag is replaced exactly once. A pattern that matches nothing means
// index.html changed shape: stop rather than ship a page with the wrong tags.
function replaceOnce(html, pattern, replacement, label, path) {
  const count = html.split(pattern).length - 1
  if (count !== 1) fail(`${label}: expected one match in ${INDEX}, found ${count} (while building ${path}).`)
  return html.replace(pattern, () => replacement)
}

const withHead = (html, { path, title, description }) => {
  const url = canonicalFor(path)
  const t = escapeAttr(title)
  const d = escapeAttr(description)
  const tags = [
    [/<title>[^<]*<\/title>/, `<title>${t}</title>`, '<title>'],
    [/<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${d}" />`, 'meta description'],
    [/<link rel="canonical" href="[^"]*" \/>/, `<link rel="canonical" href="${url}" />`, 'canonical'],
    [/<meta property="og:title" content="[^"]*" \/>/, `<meta property="og:title" content="${t}" />`, 'og:title'],
    [/<meta property="og:description" content="[^"]*" \/>/, `<meta property="og:description" content="${d}" />`, 'og:description'],
    [/<meta property="og:url" content="[^"]*" \/>/, `<meta property="og:url" content="${url}" />`, 'og:url'],
  ]
  return tags.reduce((acc, [re, rep, label]) => replaceOnce(acc, re, rep, label, path), html)
}

let pages, template, vercel, render
try {
  pages = JSON.parse(readFileSync('src/seo/pages.json', 'utf8'))
  template = readFileSync(INDEX, 'utf8')
  vercel = JSON.parse(readFileSync('vercel.json', 'utf8'))
  ;({ render } = await import(pathToFileURL(resolve(SSR_ENTRY)).href))
} catch (err) {
  fail(`Could not read inputs (did the SSR build run? see "build" in package.json): ${err.message}`)
}

if (!template.includes(ROOT_EMPTY)) fail(`${INDEX} has no empty ${ROOT_EMPTY} to render into.`)

const rewrites = new Map((vercel.rewrites ?? []).map((r) => [r.source, r.destination]))
const fileFor = (path) => (path === '/' ? 'index.html' : `${path.slice(1)}.html`)

// The shell: home page head, nothing rendered. Served for every route that is
// not prerendered; the client renders it from scratch.
if (rewrites.get('/(.*)') !== '/shell.html') {
  fail('vercel.json: the catch-all rewrite must point at /shell.html, not the prerendered home page.')
}
writeFileSync('dist/shell.html', template)

const report = []
for (const page of pages) {
  const { path, title, description } = page
  if (!path?.startsWith('/') || !title || !description) {
    fail(`src/seo/pages.json: every entry needs path, title and description (got ${JSON.stringify(page)}).`)
  }

  const file = fileFor(path)
  if (path !== '/' && rewrites.get(path) !== `/${file}`) {
    fail(`vercel.json needs { "source": "${path}", "destination": "/${file}" } before the catch-all rewrite.`)
  }

  let body
  try {
    body = await render(path)
  } catch (err) {
    fail(`Rendering ${path} failed: ${err.stack ?? err}`)
  }
  const words = wordCount(body)
  if (!/<h1[\s>]/.test(body)) fail(`${path} rendered without an <h1>.`)
  if (words < MIN_WORDS) fail(`${path} rendered only ${words} words; expected at least ${MIN_WORDS}.`)

  // data-prerendered tells main.tsx which route this markup belongs to, so a
  // stale copy (the service worker's offline index.html) is never hydrated
  // as a different page.
  const html = withHead(template, page).replace(
    ROOT_EMPTY,
    () => `<div id="root" data-prerendered="${path}">${body}</div>`,
  )
  mkdirSync(dirname(`dist/${file}`), { recursive: true }) // nested routes, e.g. /work/<slug>
  writeFileSync(`dist/${file}`, html)
  report.push(`${path} (${words} words)`)
}

console.log(`  ✓ Prerendered ${report.join(', ')}; shell.html for everything else.`)
// The SSR bundle imports the Supabase client, whose timers would keep Node alive.
process.exit(0)
