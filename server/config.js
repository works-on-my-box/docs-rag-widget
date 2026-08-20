'use strict';
// Central configuration. Reads .env (never overriding variables already set in the
// environment) and exposes typed settings to the build scripts and the server.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');

const envFile = path.join(ROOT, '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}

const env = (key, fallback) => (process.env[key] === undefined || process.env[key] === '' ? fallback : process.env[key]);

module.exports = {
  ROOT,
  SITE_DIR: path.join(ROOT, 'site'),
  WIDGET_FILE: path.join(ROOT, 'widget', 'widget.js'),
  DOCS_DIR: path.resolve(ROOT, env('DOCS_DIR', path.join(ROOT, 'site', 'docs'))),
  INDEX_FILE: path.resolve(ROOT, env('INDEX_FILE', path.join(ROOT, 'index.json'))),

  PORT: Number(env('PORT', 3000)),
  ALLOWED_ORIGIN: env('ALLOWED_ORIGIN', '*'),
  TOP_K: Number(env('TOP_K', 5)),

  SITE_NAME: env('SITE_NAME', 'Acme Scheduler'),
  SUPPORT_CONTACT: env('SUPPORT_CONTACT', 'support@acmescheduler.example'),

  OPENAI_BASE_URL: env('OPENAI_BASE_URL', 'https://api.openai.com/v1').replace(/\/+$/, ''),
  OPENAI_API_KEY: env('OPENAI_API_KEY', ''),
  OPENAI_MODEL: env('OPENAI_MODEL', 'gpt-4o-mini'),

  // No key -> "demo mode": extractive answers from the retrieved sections, no LLM call.
  get llmEnabled() { return Boolean(this.OPENAI_API_KEY); },
};
