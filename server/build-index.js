#!/usr/bin/env node
'use strict';
// Reads every Markdown file in DOCS_DIR, chunks it by heading and writes index.json,
// which the server loads at startup. Run it again whenever the docs change
// (`npm start` does this automatically via the prestart hook).
const fs = require('fs');
const path = require('path');
const cfg = require('./config');
const { chunkMarkdown } = require('./chunk');

function buildIndex(docsDir = cfg.DOCS_DIR) {
  const files = fs.readdirSync(docsDir).filter((f) => f.endsWith('.md')).sort();
  const chunks = files.flatMap((f) =>
    chunkMarkdown(fs.readFileSync(path.join(docsDir, f), 'utf8'), { slug: f.replace(/\.md$/, '') }));
  return { builtAt: new Date().toISOString(), docs: files.length, chunks };
}

if (require.main === module) {
  const index = buildIndex();
  fs.writeFileSync(cfg.INDEX_FILE, JSON.stringify(index, null, 1));
  console.log(`index.json: ${index.chunks.length} chunks from ${index.docs} docs -> ${path.relative(process.cwd(), cfg.INDEX_FILE)}`);
}

module.exports = { buildIndex };
