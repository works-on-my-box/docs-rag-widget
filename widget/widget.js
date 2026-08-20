/* docs-rag-widget — embeddable "ask the docs" chat (vanilla JS, no dependencies).
 *
 * Embed on any page:
 *   <script src="/widget.js" data-endpoint="/api/chat"></script>
 *
 * Optional attributes:
 *   data-endpoint     URL that accepts POST {question, history} (default: /api/chat)
 *   data-title        panel title (default: "Ask the docs")
 *   data-accent       accent color (default: #2563eb)
 *   data-suggestions  starter questions separated by "|"
 *
 * The UI lives in a Shadow DOM, so the host page's CSS and the widget's never clash.
 */
(function () {
  'use strict';
  var script = document.currentScript;
  var opts = {
    endpoint: (script && script.dataset.endpoint) || '/api/chat',
    title: (script && script.dataset.title) || 'Ask the docs',
    accent: (script && script.dataset.accent) || '#2563eb',
    suggestions: ((script && script.dataset.suggestions) || 'How do refunds work?|How do I verify webhook signatures?|What is included in the Pro plan?')
      .split('|').map(function (s) { return s.trim(); }).filter(Boolean),
  };

  var CSS = [
    ':host{all:initial;--accent:' + opts.accent + ';font:14px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;color:#1f2937}',
    '*{box-sizing:border-box}',
    '.fab{position:fixed;right:20px;bottom:20px;width:56px;height:56px;border-radius:50%;border:0;background:var(--accent);color:#fff;cursor:pointer;box-shadow:0 6px 20px rgba(0,0,0,.2);display:flex;align-items:center;justify-content:center;transition:transform .15s;z-index:2147483000}',
    '.fab:hover{transform:scale(1.06)}',
    '.fab svg{width:26px;height:26px}',
    '.panel{position:fixed;right:20px;bottom:88px;width:380px;max-width:calc(100vw - 40px);height:600px;max-height:calc(100vh - 110px);background:#fff;border-radius:14px;box-shadow:0 12px 40px rgba(0,0,0,.22);display:none;flex-direction:column;overflow:hidden;z-index:2147483000}',
    '.panel.open{display:flex}',
    '.head{background:var(--accent);color:#fff;padding:14px 16px;display:flex;align-items:center;justify-content:space-between}',
    '.head b{font-size:15px;display:block}.head small{opacity:.85;font-size:12px}',
    '.close{background:transparent;border:0;color:#fff;font-size:22px;line-height:1;cursor:pointer;padding:0 2px}',
    '.msgs{flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:10px;background:#f8fafc}',
    '.msg{max-width:88%;padding:9px 12px;border-radius:12px;white-space:normal;word-wrap:break-word}',
    '.msg.user{align-self:flex-end;background:var(--accent);color:#fff;border-bottom-right-radius:4px}',
    '.msg.bot{align-self:flex-start;background:#fff;border:1px solid #e5e7eb;border-bottom-left-radius:4px}',
    '.msg p{margin:0 0 6px}.msg p:last-child{margin:0}.msg ul{margin:4px 0 4px 18px;padding:0}.msg li{margin:2px 0}',
    '.msg code{background:#f1f5f9;padding:1px 4px;border-radius:4px;font-size:12.5px}',
    '.cite{color:var(--accent);text-decoration:none;font-size:11px;vertical-align:super;margin-left:1px;font-weight:600}',
    '.src{margin-top:8px;padding-top:8px;border-top:1px dashed #e5e7eb;font-size:12.5px}',
    '.src h6{margin:0 0 4px;font-size:11px;text-transform:uppercase;letter-spacing:.04em;color:#6b7280;font-weight:600}',
    '.src a{color:var(--accent);text-decoration:none;font-weight:600}.src a:hover{text-decoration:underline}',
    '.src div{margin:3px 0}.src span{color:#6b7280;display:block}',
    '.think{display:flex;gap:4px;align-items:center;color:#6b7280}',
    '.think i{width:6px;height:6px;border-radius:50%;background:#9ca3af;animation:b 1s infinite}.think i:nth-child(2){animation-delay:.15s}.think i:nth-child(3){animation-delay:.3s}',
    '@keyframes b{0%,80%,100%{opacity:.3}40%{opacity:1}}',
    '.chips{display:flex;flex-wrap:wrap;gap:6px;padding:0 14px 10px;background:#f8fafc}',
    '.chip{border:1px solid #d1d5db;background:#fff;border-radius:999px;padding:4px 10px;font-size:12.5px;cursor:pointer;color:#374151}.chip:hover{border-color:var(--accent);color:var(--accent)}',
    '.form{display:flex;gap:8px;padding:10px;border-top:1px solid #e5e7eb;background:#fff}',
    'textarea{flex:1;resize:none;border:1px solid #d1d5db;border-radius:10px;padding:8px 10px;font:inherit;max-height:100px;outline:none}textarea:focus{border-color:var(--accent)}',
    '.send{border:0;background:var(--accent);color:#fff;border-radius:10px;padding:0 14px;font:inherit;font-weight:600;cursor:pointer}.send:disabled{opacity:.5;cursor:default}',
    '.err{color:#b91c1c}',
  ].join('\n');

  var ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a8 8 0 0 1-8 8H7l-4 3V12a8 8 0 0 1 8-8h2a8 8 0 0 1 8 8z"/><path d="M9 12h.01M12 12h.01M15 12h.01"/></svg>';

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // Answer text -> HTML: paragraphs, "- " bullets, **bold**, `code`, [n] citations linked to sources.
  function formatAnswer(text, sources) {
    var byN = {};
    (sources || []).forEach(function (s) { byN[s.n] = s; });
    function inline(s) {
      return s.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>')
        .replace(/\[(\d+)\]/g, function (m, n) {
          var src = byN[Number(n)];
          return src ? '<a class="cite" href="' + esc(src.url) + '" target="_blank" rel="noopener" title="' + esc(src.title) + '">[' + n + ']</a>' : m;
        });
    }
    var html = '', inList = false;
    esc(text).split(/\r?\n/).forEach(function (raw) {
      var line = raw.trim();
      var li = line.match(/^(?:[-*•]|\d+[.)])\s+(.*)$/);
      if (li) { if (!inList) { html += '<ul>'; inList = true; } html += '<li>' + inline(li[1]) + '</li>'; return; }
      if (inList) { html += '</ul>'; inList = false; }
      if (line) html += '<p>' + inline(line) + '</p>';
    });
    if (inList) html += '</ul>';
    return html;
  }

  function sourcesHtml(sources) {
    if (!sources || !sources.length) return '';
    return '<div class="src"><h6>Sources</h6>' + sources.map(function (s) {
      return '<div><a href="' + esc(s.url) + '" target="_blank" rel="noopener">[' + s.n + '] ' + esc(s.title) + '</a><span>' + esc(s.snippet || '') + '</span></div>';
    }).join('') + '</div>';
  }

  // --- DOM -----------------------------------------------------------------
  var host = document.createElement('div');
  host.id = 'docs-rag-widget';
  var root = host.attachShadow({ mode: 'open' });
  root.innerHTML =
    '<style>' + CSS + '</style>' +
    '<button class="fab" type="button" aria-label="Open docs chat">' + ICON + '</button>' +
    '<section class="panel" role="dialog" aria-label="' + esc(opts.title) + '">' +
      '<div class="head"><div><b>' + esc(opts.title) + '</b><small>Answers come from our documentation</small></div><button class="close" type="button" aria-label="Close">&times;</button></div>' +
      '<div class="msgs"></div>' +
      '<div class="chips">' + opts.suggestions.map(function (q) { return '<button class="chip" type="button">' + esc(q) + '</button>'; }).join('') + '</div>' +
      '<form class="form"><textarea rows="1" placeholder="Ask a question about the docs…" aria-label="Your question"></textarea><button class="send" type="submit">Send</button></form>' +
    '</section>';
  document.body.appendChild(host);

  var $ = function (sel) { return root.querySelector(sel); };
  var fab = $('.fab'), panel = $('.panel'), msgs = $('.msgs'), chips = $('.chips'), form = $('.form'), input = $('textarea'), sendBtn = $('.send');
  var history = [];
  var busy = false;

  function addMsg(cls, html) {
    var el = document.createElement('div');
    el.className = 'msg ' + cls;
    el.innerHTML = html;
    msgs.appendChild(el);
    msgs.scrollTop = msgs.scrollHeight;
    return el;
  }

  function toggle(open) {
    panel.classList.toggle('open', open);
    if (open) {
      if (!msgs.children.length) addMsg('bot', '<p>Hi! Ask me anything about ' + esc(opts.title === 'Ask the docs' ? 'the docs' : opts.title) + ' — I answer from the documentation and link the sections I used.</p>');
      input.focus();
    }
  }

  function ask(question) {
    question = (question || '').trim();
    if (!question || busy) return;
    busy = true; sendBtn.disabled = true; chips.style.display = 'none';
    addMsg('user', '<p>' + esc(question) + '</p>');
    var thinking = addMsg('bot', '<div class="think"><i></i><i></i><i></i>&nbsp;Thinking…</div>');
    input.value = '';

    fetch(opts.endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ question: question, history: history.slice(-6) }),
    })
      .then(function (r) { return r.json().then(function (data) { if (!r.ok) throw new Error(data.error || ('HTTP ' + r.status)); return data; }); })
      .then(function (data) {
        thinking.innerHTML = formatAnswer(data.answer || '', data.sources) + sourcesHtml(data.sources);
        history.push({ role: 'user', content: question }, { role: 'assistant', content: data.answer || '' });
      })
      .catch(function (err) {
        thinking.innerHTML = '<p class="err">Sorry — something went wrong (' + esc(err.message) + '). Please try again.</p>';
      })
      .then(function () {
        busy = false; sendBtn.disabled = false; msgs.scrollTop = msgs.scrollHeight; input.focus();
      });
  }

  fab.addEventListener('click', function () { toggle(!panel.classList.contains('open')); });
  $('.close').addEventListener('click', function () { toggle(false); });
  chips.addEventListener('click', function (e) { if (e.target.classList.contains('chip')) ask(e.target.textContent); });
  form.addEventListener('submit', function (e) { e.preventDefault(); ask(input.value); });
  input.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(input.value); }
    if (e.key === 'Escape') toggle(false);
  });

  // Small public API, e.g. window.DocsChat.open() from a "Need help?" link.
  window.DocsChat = { open: function () { toggle(true); }, close: function () { toggle(false); }, ask: function (q) { toggle(true); ask(q); } };
})();
