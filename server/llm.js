'use strict';
// Turns retrieved chunks + the question into an answer.
//   - LLM mode (OPENAI_API_KEY set): grounded prompt -> any OpenAI-compatible
//     chat-completions endpoint via fetch. The model must answer only from the context
//     and cite sources as [n].
//   - Demo mode (no key): extractive answer — the top matching sections, verbatim.
//   - If the LLM call fails, we fall back to the extractive answer instead of erroring.
const cfg = require('./config');

const MAX_HISTORY = 6;

function systemPrompt() {
  return [
    `You are the documentation assistant for ${cfg.SITE_NAME}, embedded on its website.`,
    'Answer the user\'s question using ONLY the documentation excerpts provided in the context.',
    'Rules:',
    `- If the context does not contain the answer, say you don't know and suggest contacting ${cfg.SUPPORT_CONTACT}. Never guess or use outside knowledge.`,
    '- Cite the excerpts you used inline as [1], [2], ... using the numbers from the context, right after the sentence or bullet they support. Do not cite anything when you don\'t know.',
    '- Be concise: 1-4 sentences or a short bullet list. Plain text; **bold** and "- " bullets are fine, no headings or tables.',
    '- Refer to the documentation as "the docs", never as "the context" or "excerpts".',
    '- Numbers in earlier turns of the conversation refer to earlier contexts; only the current context numbering applies now.',
  ].join('\n');
}

function formatContext(chunks) {
  return chunks.map((c, i) => `[${i + 1}] ${c.title} (${c.url})\n${c.text}`).join('\n\n');
}

function buildMessages({ question, history, chunks }) {
  const past = (Array.isArray(history) ? history : [])
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .slice(-MAX_HISTORY)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 2000) }));
  return [
    { role: 'system', content: systemPrompt() },
    ...past,
    { role: 'user', content: `Context:\n\n${formatContext(chunks)}\n\nQuestion: ${question}` },
  ];
}

async function chatCompletion(messages) {
  const res = await fetch(`${cfg.OPENAI_BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${cfg.OPENAI_API_KEY}` },
    body: JSON.stringify({ model: cfg.OPENAI_MODEL, messages, temperature: 0.2 }),
    signal: AbortSignal.timeout(90_000),
  });
  if (!res.ok) throw new Error(`LLM HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  const text = data.choices?.[0]?.message?.content;
  if (typeof text !== 'string') throw new Error('LLM returned no message content');
  return text.trim();
}

function snippet(chunk, max = 180) {
  const body = chunk.text.split('\n').slice(1).join(' ').trim() || chunk.text; // drop the heading line
  return body.length > max ? `${body.slice(0, max).replace(/\s+\S*$/, '')}…` : body;
}

function toSource(chunk, n) {
  return { n, title: chunk.title, url: chunk.url, snippet: snippet(chunk) };
}

// Sources = the chunks the answer actually cites, in context order.
function citedSources(answer, chunks) {
  const cited = new Set([...answer.matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1])));
  return chunks.map((c, i) => (cited.has(i + 1) ? toSource(c, i + 1) : null)).filter(Boolean);
}

function extractiveAnswer(chunks, intro) {
  const top = chunks.slice(0, 3);
  const lines = top.map((c, i) => {
    const [heading, ...rest] = c.text.split('\n');
    const body = rest.join(' ').trim();
    return `- **${heading.trim()}**: ${body.length > 320 ? `${body.slice(0, 320).replace(/\s+\S*$/, '')}…` : body} [${i + 1}]`;
  });
  return { answer: `${intro}\n\n${lines.join('\n')}`, sources: top.map((c, i) => toSource(c, i + 1)) };
}

async function answerQuestion({ question, history = [], chunks }) {
  if (!chunks.length) {
    return {
      answer: `I couldn't find anything about that in the docs. Please contact ${cfg.SUPPORT_CONTACT} and we'll help.`,
      sources: [],
      mode: cfg.llmEnabled ? 'llm' : 'demo',
    };
  }
  if (!cfg.llmEnabled) {
    return {
      ...extractiveAnswer(chunks, 'Demo mode (no LLM configured — set OPENAI_API_KEY for generated answers). The most relevant sections of the docs:'),
      mode: 'demo',
    };
  }
  try {
    const answer = await chatCompletion(buildMessages({ question, history, chunks }));
    return { answer, sources: citedSources(answer, chunks), mode: 'llm' };
  } catch (err) {
    console.error(`[llm] ${err.message}`);
    return {
      ...extractiveAnswer(chunks, 'The assistant is temporarily unavailable, so here are the most relevant sections of the docs:'),
      mode: 'fallback',
    };
  }
}

module.exports = { answerQuestion, buildMessages, citedSources, systemPrompt };
