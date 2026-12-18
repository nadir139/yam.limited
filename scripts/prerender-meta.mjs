// Runs after every build, before verify-build.mjs.
//
// The site is a single-page app: every route used to be served the same
// dist/index.html, so /ontology and /sardinia told crawlers their canonical
// was the home page and Google folded them into it. This writes one HTML file
// per public route (src/seo/pages.json) with that route's own title,
// description, canonical and Open Graph tags, in the raw HTML, where crawlers
// that never run JavaScript can read them.
//
// vercel.json rewrites /ontology → /ontology.html and so on, ahead of the SPA
// catch-all. This script fails the build if a page has no such rewrite, so a
// new entry in pages.json cannot silently fall back to the home page's tags.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

const SITE = 'https://yam.limited'
const INDEX = 'dist/index.html'

const fail = (message) => {
  console.error('')
  console.error('  ✗ ' + message)
  console.error('')
  process.exit(1)
}

const escapeAttr = (s) =>
  s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

const canonicalFor = (path) => (path === '/' ? `${SITE}/` : `${SITE}${path}`)

// Each tag is replaced exactly once. A pattern that matches nothing means
// index.html changed shape: stop rather than ship a page with the wrong tags.
function replaceOnce(html, pattern, replacement, label, path) {
  const matches = html.match(new RegExp(pattern.source, 'g')) ?? []
  if (matches.length !== 1) {
    fail(`${label}: expected one match in ${INDEX}, found ${matches.length} (while building ${path}).`)
  }
  return html.replace(pattern, replacement)
}

let pages, template, vercel
try {
  pages = JSON.parse(readFileSync('src/seo/pages.json', 'utf8'))
  template = readFileSync(INDEX, 'utf8')
  vercel = JSON.parse(readFileSync('vercel.json', 'utf8'))
} catch (err) {
  fail(`Could not read inputs: ${err.message}`)
}

const rewrites = new Map((vercel.rewrites ?? []).map((r) => [r.source, r.destination]))

for (const page of pages) {
  const { path, title, description } = page
  if (!path?.startsWith('/') || !title || !description) {
    fail(`src/seo/pages.json: every entry needs path, title and description (got ${JSON.stringify(page)}).`)
  }

  const url = canonicalFor(path)
  const t = escapeAttr(title)
  const d = escapeAttr(description)

  let html = template
  html = replaceOnce(html, /<title>[^<]*<\/title>/, `<title>${t}</title>`, '<title>', path)
  html = replaceOnce(html, /<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${d}" />`, 'meta description', path)
  html = replaceOnce(html, /<link rel="canonical" href="[^"]*" \/>/, `<link rel="canonical" href="${url}" />`, 'canonical', path)
  html = replaceOnce(html, /<meta property="og:title" content="[^"]*" \/>/, `<meta property="og:title" content="${t}" />`, 'og:title', path)
  html = replaceOnce(html, /<meta property="og:description" content="[^"]*" \/>/, `<meta property="og:description" content="${d}" />`, 'og:description', path)
  html = replaceOnce(html, /<meta property="og:url" content="[^"]*" \/>/, `<meta property="og:url" content="${url}" />`, 'og:url', path)

  if (path === '/') {
    writeFileSync(INDEX, html)
    continue
  }

  // /ontology → dist/ontology.html, served at /ontology by the rewrite.
  const file = `${path.slice(1)}.html`
  if (rewrites.get(path) !== `/${file}`) {
    fail(`vercel.json needs { "source": "${path}", "destination": "/${file}" } before the catch-all rewrite.`)
  }
  mkdirSync(dirname(`dist/${file}`), { recursive: true }) // nested routes, e.g. /work/<slug>
  writeFileSync(`dist/${file}`, html)
}

console.log(`  ✓ Per-route head tags written for ${pages.map((p) => p.path).join(', ')}.`)
