'use strict';
// Smoke test: the server serves the site and answers /api/chat (demo mode, no LLM).
process.env.OPENAI_API_KEY = ''; // force demo mode even if .env has a key
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildIndex } = require('../server/build-index');
const { createServer } = require('../server/server');

test('server smoke', async (t) => {
  const server = createServer({ index: buildIndex() });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  t.after(() => server.close());

  const home = await fetch(`${base}/`);
  assert.equal(home.status, 200);
  assert.match(await home.text(), /<script src="\/widget\.js" data-endpoint="\/api\/chat"><\/script>/);

  const widget = await fetch(`${base}/widget.js`);
  assert.equal(widget.status, 200);
  assert.match(widget.headers.get('content-type'), /javascript/);

  const health = await (await fetch(`${base}/api/health`)).json();
  assert.equal(health.ok, true);
  assert.equal(health.mode, 'demo');

  const chat = await fetch(`${base}/api/chat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ question: 'How many times are failed webhook deliveries retried?', history: [] }),
  });
  assert.equal(chat.status, 200);
  const data = await chat.json();
  assert.equal(data.mode, 'demo');
  assert.match(data.answer, /five times/);
  assert.ok(data.sources.some((s) => s.url === '/docs/webhooks.html#retries-and-timeouts'), JSON.stringify(data.sources));

  const bad = await fetch(`${base}/api/chat`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
  assert.equal(bad.status, 400);

  const traversal = await fetch(`${base}/../package.json`);
  assert.notEqual(traversal.status, 200);
});
