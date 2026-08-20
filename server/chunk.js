'use strict';
// Splits one Markdown document into retrieval chunks that follow its headings, so
// every chunk maps to a section anchor (/docs/<slug>.html#<heading-id>) and the
// widget can link straight to the passage an answer came from.
//
// Sizing: sections are the unit; very short ones are merged with the next section
// (MIN_CHARS), very long ones are split on paragraph boundaries (MAX_CHARS, roughly
// 400 tokens at ~4 chars/token).
const { slugify } = require('./markdown');

const MIN_CHARS = 200;
const MAX_CHARS = 1600;

// Strip the little Markdown we use so chunk text reads as prose for BM25 and the LLM.
function plainText(md) {
  return md
    .replace(/^```.*$/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^[-*]\s+/gm, '- ')
    .replace(/[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// -> { docTitle, sections: [{ heading, anchor, text }] }; the intro under the H1 is a
// section with an empty heading.
function splitSections(md) {
  let docTitle = '';
  const sections = [];
  let current = null;
  let inFence = false;
  const open = (heading) => { current = { heading, anchor: slugify(heading), lines: [] }; sections.push(current); };

  for (const line of md.replace(/\r\n?/g, '\n').split('\n')) {
    if (line.startsWith('```')) inFence = !inFence;
    const m = !inFence && line.match(/^(#{1,6})\s+(.*)$/);
    if (m && m[1].length === 1 && !docTitle) { docTitle = m[2].trim(); open(''); continue; }
    if (m) { open(m[2].trim()); continue; }
    if (!current) open('');
    current.lines.push(line);
  }
  return {
    docTitle,
    sections: sections.map((s) => ({ heading: s.heading, anchor: s.anchor, text: plainText(s.lines.join('\n')) })).filter((s) => s.text),
  };
}

function splitLong(text, maxChars) {
  if (text.length <= maxChars) return [text];
  const parts = [];
  let buf = '';
  for (const para of text.split(/\n\n+/)) {
    if (buf && buf.length + para.length + 2 > maxChars) { parts.push(buf); buf = ''; }
    buf = buf ? `${buf}\n\n${para}` : para;
  }
  if (buf) parts.push(buf);
  return parts;
}

function chunkMarkdown(md, { slug, baseUrl = '/docs', minChars = MIN_CHARS, maxChars = MAX_CHARS } = {}) {
  const { docTitle, sections } = splitSections(md);
  const title = docTitle || slug;
  const pageUrl = `${baseUrl}/${slug}.html`;

  // 1) merge short sections forward
  const merged = [];
  for (const s of sections) {
    const body = s.heading ? `${s.heading}\n${s.text}` : s.text;
    const last = merged[merged.length - 1];
    if (last && last.text.length < minChars) { last.text += `\n\n${body}`; continue; }
    merged.push({ heading: s.heading, anchor: s.anchor, text: body });
  }

  // 2) split long ones, assign ids/urls
  const chunks = [];
  for (const m of merged) {
    const parts = splitLong(m.text, maxChars);
    parts.forEach((text, i) => {
      chunks.push({
        id: `${slug}#${m.anchor || 'intro'}${parts.length > 1 ? `-${i + 1}` : ''}`,
        doc: slug,
        docTitle: title,
        heading: m.heading,
        title: m.heading ? `${title} › ${m.heading}` : title,
        url: m.anchor ? `${pageUrl}#${m.anchor}` : pageUrl,
        text,
      });
    });
  }
  return chunks;
}

module.exports = { chunkMarkdown, splitSections, plainText };
