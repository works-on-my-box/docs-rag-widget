'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildIndex } = require('../server/build-index');
const { createRetriever, tokenize } = require('../server/retrieval');

const retriever = createRetriever(buildIndex().chunks);

test('tokenize lowercases, drops stopwords and stems simple suffixes', () => {
  assert.deepEqual(tokenize('How do Refunds work for the Webhooks?'), ['refund', 'webhook']);
  assert.deepEqual(tokenize('Verifying signatures, rotating keys'), ['verify', 'signature', 'rotat', 'key']);
});

test('index covers every doc with heading-level chunks', () => {
  const { chunks, docs } = buildIndex();
  assert.equal(docs, 8);
  assert.ok(chunks.length >= docs * 3, `expected >= ${docs * 3} chunks, got ${chunks.length}`);
  for (const c of chunks) {
    assert.match(c.url, /^\/docs\/[a-z0-9-]+\.html(#[a-z0-9-]+)?$/);
    assert.ok(c.text.length > 0 && c.text.length <= 1700, `chunk ${c.id} size ${c.text.length}`);
  }
});

test('a refund question retrieves the refund policy section first', () => {
  const hits = retriever.search('How do refunds work?', 5);
  assert.ok(hits.length > 0);
  assert.equal(hits[0].chunk.url, '/docs/billing-refunds.html#refund-policy');
});

test('a webhook signature question retrieves the verification section first', () => {
  const hits = retriever.search('How do I verify webhook signatures?', 5);
  assert.equal(hits[0].chunk.url, '/docs/webhooks.html#verifying-signatures');
});

test('unrelated queries return no hits', () => {
  assert.deepEqual(retriever.search('zxqv plorf', 5), []);
});
