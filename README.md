# Docs RAG Chat Widget

An "ask the docs" assistant you can drop onto any website with **one script tag**. It answers only from your documentation, links every answer to the exact sections it used, and runs on a tiny Node backend with any OpenAI-compatible model (bring your own key) — or with no LLM at all in demo mode. It is built for SaaS teams who want a support chatbot that doesn't make things up, without adopting a vector database, a framework, or a monthly chatbot subscription. The demo ships with a fictional product, **Acme Scheduler**, and eight documentation pages.

![Demo: the widget answering two questions with sources](demo.gif)

## How it works

```
  site/  (plain static HTML — host anywhere)          server/  (Node 20, plain http, no framework)
 ┌────────────────────────────┐  POST /api/chat      ┌──────────────────────────────────────────────┐
 │ any page +                 │  {question, history} │ 1. BM25 retrieval over index.json → top 5     │
 │ <script src="/widget.js">  │ ───────────────────▶ │    heading-level chunks (no vector DB needed)  │
 │                            │                      │ 2. grounded prompt: "answer ONLY from the      │
 │ chat bubble → panel →      │ {answer, sources[]}  │    context, cite [n], otherwise say you don't   │
 │ answer + "Sources" links   │ ◀─────────────────── │    know and point to support"                  │
 └────────────────────────────┘                      │ 3. fetch → any OpenAI-compatible chat model    │
                                                     │    (no key? demo mode: extractive answer)      │
                                                     └──────────────────────────────────────────────┘
 build step (runs before `npm start`):  site/docs/*.md ──▶ index.json (chunks) + site/docs/*.html (pages)
```

- **Retrieval** is lexical (BM25 with light stemming, ~80 lines, zero dependencies). For docs up to a few hundred pages it is fast, predictable and free; embeddings + a vector DB are the upgrade path for very large or paraphrase-heavy corpora.
- **Chunks follow headings**, so every chunk maps to `/docs/<page>.html#<section>` and the "Sources" list links straight to the passage the answer came from (short sections are merged, long ones split, roughly 100–400 tokens each).
- **Grounding** is enforced in the prompt: answer only from the retrieved sections, cite them as `[n]`, and say "I don't know — contact support" when the docs don't cover it. The server returns as sources only the sections the model actually cited.
- **Demo mode**: without `OPENAI_API_KEY` the server returns the top matching sections verbatim, so the repo runs for anyone with no account anywhere. If the LLM call fails at runtime it falls back to the same extractive answer instead of an error.

## Quick start

```bash
git clone <this repo> && cd docs-rag-widget
cp .env.example .env     # optional: add OPENAI_API_KEY (+ OPENAI_BASE_URL / OPENAI_MODEL for other providers)
npm start                # builds the docs pages + index, serves http://localhost:3000
```

There is nothing to install — the server has zero npm dependencies and runs on Node 20+. `npm test` runs the retrieval unit tests and a server smoke test.

## Embed it on your site

```html
<script src="https://your-backend.example.com/widget.js"
        data-endpoint="https://your-backend.example.com/api/chat"></script>
```

That is the whole integration. The widget is vanilla JS (~10 KB, no dependencies) and renders inside a Shadow DOM, so it never clashes with your site's CSS.

| Attribute | Default | Purpose |
| --- | --- | --- |
| `data-endpoint` | `/api/chat` | Where questions are sent |
| `data-title` | `Ask the docs` | Panel title |
| `data-accent` | `#2563eb` | Accent color (bubble, header, buttons) |
| `data-suggestions` | three sample questions | Starter chips, separated by `\|` |

A tiny JS API is exposed too: `DocsChat.open()`, `DocsChat.close()`, `DocsChat.ask("How do refunds work?")` — handy for a "Need help?" link.

If the widget is served from a different origin than the backend, set `ALLOWED_ORIGIN` to your site's origin (the server sends the CORS headers).

## Point it at your docs

1. Put your Markdown files in `site/docs/` (or set `DOCS_DIR=/path/to/your/docs`). One `# Title` per file; every `##` section becomes a chunk with its own anchor link.
2. Run `npm run build-index` (or just restart — `npm start` rebuilds). `index.json` is a build artifact and is not committed.
3. Source links are generated as `/docs/<file>.html#<heading-id>`. If your docs live on another site (Docusaurus, MkDocs, GitBook, …), change `baseUrl` in `server/chunk.js` — one line.

Other sources — Notion, Zendesk/Intercom help centers, HTML crawls, PDFs — need a small importer that produces the same `{title, url, text}` chunks; see *What I can customize* below.

## Configuration

All settings are environment variables (see `.env.example`):

| Variable | Default | Notes |
| --- | --- | --- |
| `OPENAI_API_KEY` | — | Unset → demo mode (no LLM) |
| `OPENAI_BASE_URL` | `https://api.openai.com/v1` | Groq, Gemini (OpenAI-compatible endpoint), Ollama, Azure-style gateways… |
| `OPENAI_MODEL` | `gpt-4o-mini` | Any chat-completions model on that endpoint |
| `PORT` | `3000` | |
| `ALLOWED_ORIGIN` | `*` | CORS origin for `/api/chat`; set to your site in production |
| `TOP_K` | `5` | Sections retrieved per question |
| `SITE_NAME`, `SUPPORT_CONTACT` | Acme Scheduler, support@… | Used in the prompt and the "I don't know" answer |
| `DOCS_DIR`, `INDEX_FILE` | `site/docs`, `index.json` | Where docs are read from and the index is written |

## Deploy

- **Any Node host** (Render, Railway, Fly.io, a VPS with pm2/systemd): set the env vars and run `npm start`. The build step runs automatically, and the same process serves the static site, the widget and the API.
- **Split hosting**: keep your existing static site where it is, host only this server for `/widget.js` + `/api/chat`, and set `ALLOWED_ORIGIN`.
- **Serverless**: the API is ~300 lines of plain Node (`retrieval.js` + `llm.js`), so it ports to a Cloudflare Worker or a Vercel/Netlify function with `index.json` bundled alongside. Not included here, happy to add it for your stack.

## Cost and privacy (BYOK)

You bring your own model key, so there is no middleman fee. Each question is one chat completion with roughly 1.5–2.5k tokens of context — about a tenth of a cent with gpt-4o-mini-class models, free with Ollama on your own hardware, and zero in demo mode. Only the visitor's question and the retrieved snippets are sent to the model provider you chose; nothing else leaves your server.

## Project layout

```
site/            demo website: index.html, style.css, docs/*.md (source of truth for the docs)
widget/widget.js the embeddable chat widget (vanilla JS, Shadow DOM)
server/
  config.js      env + .env loading
  markdown.js    minimal Markdown → HTML (docs pages)
  chunk.js       Markdown → heading-level chunks
  retrieval.js   BM25 search
  llm.js         grounded prompt, OpenAI-compatible call, demo/fallback answers
  build-docs.js  site/docs/*.md → site/docs/*.html      (npm run build-docs)
  build-index.js site/docs/*.md → index.json            (npm run build-index)
  server.js      static files + POST /api/chat + /api/health
test/            node:test — retrieval unit tests + server smoke test
scripts/         record-demo.mjs (dev-only, records demo.gif; needs Playwright + ffmpeg)
```

## What I can customize for you

- **Your docs as the source**: Markdown/MDX repos, Docusaurus / MkDocs / GitBook, Notion, Zendesk or Intercom help centers, HTML crawls, PDFs — with scheduled re-indexing.
- **Better retrieval at scale**: embeddings + a vector DB (pgvector/Supabase, Pinecone, Qdrant), hybrid BM25 + vector search, reranking.
- **Product polish**: streaming answers, thumbs up/down feedback, suggested follow-ups, mobile layout, your branding, multiple languages.
- **Operations**: auth and rate limiting, per-tenant keys, logging of unanswered questions, analytics dashboard.
- **Handoff to a human**: escalate to Intercom/Crisp/email with the transcript when the bot doesn't know.
- **Your stack**: React/Vue/Webflow/WordPress embeds, Docker, Cloudflare Workers, Vercel, or your own servers.

---

Built by **Oleg Naryzhnykh** — [Upwork](https://www.upwork.com/freelancers/~01c66d93b36ab6342b) · [Fiverr](https://www.fiverr.com/sellerdesk/build-an-ai-chatbot-trained-on-your-docs-as-a-website-chat-widget-rag).
Want this on your docs? Send me the URL of your documentation; fixed price, delivered in 3–5 days, everything in writing (no calls needed).

MIT License.
