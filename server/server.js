#!/usr/bin/env node
'use strict';
// HTTP server (plain node:http, no framework):
//   GET  /            static files from site/ (the demo docs site)
//   GET  /widget.js   the embeddable chat widget
//   POST /api/chat    { question, history } -> { answer, sources, mode }
//   GET  /api/health  { ok, mode, chunks }
const http = require('http');
const fs = require('fs');
const path = require('path');
const cfg = require('./config');
const { createRetriever } = require('./retrieval');
const { answerQuestion } = require('./llm');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.md': 'text/markdown; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.gif': 'image/gif', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8',
};
const MAX_BODY = 32 * 1024;

function loadIndex() {
  if (!fs.existsSync(cfg.INDEX_FILE)) throw new Error(`${cfg.INDEX_FILE} not found — run "npm run build-index" first`);
  return JSON.parse(fs.readFileSync(cfg.INDEX_FILE, 'utf8'));
}

function send(res, status, body, headers = {}) {
  res.writeHead(status, headers);
  res.end(body);
}

function sendJson(res, status, obj) {
  send(res, status, JSON.stringify(obj), { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': cfg.ALLOWED_ORIGIN });
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > MAX_BODY) { reject(new Error('body too large')); req.destroy(); }
    });
    req.on('end', () => {
      try { resolve(body ? JSON.parse(body) : {}); } catch { reject(new Error('invalid JSON')); }
    });
    req.on('error', reject);
  });
}

function serveFile(res, filePath) {
  fs.readFile(filePath, (err, data) => {
    if (err) return send(res, 404, 'Not found', { 'content-type': 'text/plain' });
    send(res, 200, data, { 'content-type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream' });
  });
}

function serveStatic(res, pathname) {
  const rel = path.normalize(decodeURIComponent(pathname)).replace(/^(\.\.[/\\])+/, '');
  let filePath = path.join(cfg.SITE_DIR, rel);
  if (!filePath.startsWith(cfg.SITE_DIR)) return send(res, 403, 'Forbidden', { 'content-type': 'text/plain' });
  if (pathname.endsWith('/')) filePath = path.join(filePath, 'index.html');
  serveFile(res, filePath);
}

function createServer({ index = loadIndex() } = {}) {
  const retriever = createRetriever(index.chunks);

  return http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');

    if (url.pathname === '/api/chat') {
      if (req.method === 'OPTIONS') {
        return send(res, 204, '', {
          'access-control-allow-origin': cfg.ALLOWED_ORIGIN,
          'access-control-allow-methods': 'POST, OPTIONS',
          'access-control-allow-headers': 'content-type',
          'access-control-max-age': '86400',
        });
      }
      if (req.method !== 'POST') return sendJson(res, 405, { error: 'Use POST' });
      const started = Date.now();
      try {
        const body = await readJsonBody(req);
        const question = typeof body.question === 'string' ? body.question.trim().slice(0, 1000) : '';
        if (!question) return sendJson(res, 400, { error: '"question" (string) is required' });
        const hits = retriever.search(question, cfg.TOP_K);
        const result = await answerQuestion({ question, history: body.history, chunks: hits.map((h) => h.chunk) });
        console.log(`POST /api/chat ${result.mode} ${hits.length} hits ${Date.now() - started}ms "${question.slice(0, 60)}"`);
        return sendJson(res, 200, result);
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    if (url.pathname === '/api/health') {
      return sendJson(res, 200, { ok: true, mode: cfg.llmEnabled ? 'llm' : 'demo', model: cfg.llmEnabled ? cfg.OPENAI_MODEL : null, chunks: retriever.size });
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed', { 'content-type': 'text/plain' });
    if (url.pathname === '/widget.js') return serveFile(res, cfg.WIDGET_FILE);
    return serveStatic(res, url.pathname);
  });
}

if (require.main === module) {
  const server = createServer();
  server.listen(cfg.PORT, () => {
    const mode = cfg.llmEnabled ? `LLM mode (${cfg.OPENAI_MODEL} @ ${cfg.OPENAI_BASE_URL})` : 'demo mode (no OPENAI_API_KEY — extractive answers)';
    console.log(`docs-rag-widget listening on http://localhost:${server.address().port} — ${mode}`);
  });
}

module.exports = { createServer };
