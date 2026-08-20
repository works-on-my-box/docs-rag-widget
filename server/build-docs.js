#!/usr/bin/env node
'use strict';
// Renders site/docs/*.md into static HTML pages (site/docs/*.html) with a shared layout
// and the one-line widget embed. The output is plain static files — host them anywhere.
const fs = require('fs');
const path = require('path');
const cfg = require('./config');
const { renderMarkdown, escapeHtml } = require('./markdown');

function docTitle(md, fallback) {
  const m = md.match(/^#\s+(.*)$/m);
  return m ? m[1].trim() : fallback;
}

function layout({ title, nav, content }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)} · ${escapeHtml(cfg.SITE_NAME)} Docs</title>
<link rel="stylesheet" href="/style.css">
</head>
<body>
<header class="top">
  <a class="brand" href="/">${escapeHtml(cfg.SITE_NAME)}</a>
  <nav><a href="/docs/getting-started.html">Docs</a><a href="/docs/pricing.html">Pricing</a><a class="btn" href="#">Sign in</a></nav>
</header>
<div class="docs">
  <aside>
    <h4>Documentation</h4>
    <ul>${nav}</ul>
  </aside>
  <main class="doc">
${content}
  </main>
</div>
<footer class="foot">© ${escapeHtml(cfg.SITE_NAME)} — a fictional product used to demo the docs chat widget.</footer>

<!-- The whole integration: one script tag. -->
<script src="/widget.js" data-endpoint="/api/chat"></script>
</body>
</html>
`;
}

function buildDocs(docsDir = cfg.DOCS_DIR, outDir = path.join(cfg.SITE_DIR, 'docs')) {
  const files = fs.readdirSync(docsDir).filter((f) => f.endsWith('.md')).sort();
  const pages = files.map((f) => {
    const md = fs.readFileSync(path.join(docsDir, f), 'utf8');
    const slug = f.replace(/\.md$/, '');
    return { slug, md, title: docTitle(md, slug) };
  });
  fs.mkdirSync(outDir, { recursive: true });
  for (const page of pages) {
    const nav = pages.map((p) =>
      `<li><a href="/docs/${p.slug}.html"${p.slug === page.slug ? ' class="active"' : ''}>${escapeHtml(p.title)}</a></li>`).join('');
    fs.writeFileSync(path.join(outDir, `${page.slug}.html`), layout({ title: page.title, nav, content: renderMarkdown(page.md) }));
  }
  return pages.map((p) => p.slug);
}

if (require.main === module) {
  const slugs = buildDocs();
  console.log(`docs: rendered ${slugs.length} pages -> site/docs/*.html`);
}

module.exports = { buildDocs };
