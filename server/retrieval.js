'use strict';
// Dependency-free BM25 retrieval over the chunks in index.json.
// Small docs sets (hundreds of chunks) are scored in well under a millisecond, so the
// index is rebuilt in memory on every server start — no vector DB required.

// Articles/pronouns plus the filler words of typical questions ("how does X work?") —
// they carry no signal about which doc section is relevant.
const STOPWORDS = new Set((
  'a about an and any are as at be but by can could did do does for from get has have how i if in ' +
  'into is it its me my need of on or our please should some that the their them then there these ' +
  'they this to us use want was way we were what when where which who why will with work works would you your'
).split(' '));

// Crude English suffix stripping so "refunds" matches "refund", "verifying" matches "verify".
function stem(t) {
  if (t.length > 4 && t.endsWith('ies')) return `${t.slice(0, -3)}y`;
  if (t.length > 3 && t.endsWith('s') && !t.endsWith('ss')) t = t.slice(0, -1);
  if (t.length > 5 && t.endsWith('ing')) t = t.slice(0, -3).replace(/([^aeiou])\1$/, '$1');
  else if (t.length > 4 && t.endsWith('ed')) t = t.slice(0, -2);
  else if (t.length > 5 && t.endsWith('tion')) t = t.slice(0, -3);
  return t;
}

function tokenize(text) {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(' ').filter((t) => t && !STOPWORDS.has(t)).map(stem);
}

function createRetriever(chunks, { k1 = 1.5, b = 0.75 } = {}) {
  // Field boost: the section heading is indexed three times (once as the first line of
  // the text, twice more here) and the page title once, so heading matches rank first.
  const docs = chunks.map((c) => tokenize(`${c.docTitle || ''} ${c.heading || ''} ${c.heading || ''} ${c.text}`));
  const N = docs.length;
  const avgdl = docs.reduce((s, d) => s + d.length, 0) / Math.max(N, 1);
  const postings = new Map(); // term -> Map(docIndex -> tf)
  docs.forEach((tokens, i) => {
    for (const t of tokens) {
      if (!postings.has(t)) postings.set(t, new Map());
      const p = postings.get(t);
      p.set(i, (p.get(i) || 0) + 1);
    }
  });

  function search(query, k = 5) {
    const scores = new Map();
    for (const term of new Set(tokenize(query))) {
      const p = postings.get(term);
      if (!p) continue;
      const idf = Math.log(1 + (N - p.size + 0.5) / (p.size + 0.5));
      for (const [i, tf] of p) {
        const norm = k1 * (1 - b + (b * docs[i].length) / avgdl);
        scores.set(i, (scores.get(i) || 0) + idf * ((tf * (k1 + 1)) / (tf + norm)));
      }
    }
    return [...scores.entries()]
      .filter(([, score]) => score > 0)
      .sort((x, y) => y[1] - x[1])
      .slice(0, k)
      .map(([i, score]) => ({ chunk: chunks[i], score: Number(score.toFixed(4)) }));
  }

  return { search, size: N };
}

module.exports = { createRetriever, tokenize, stem };
