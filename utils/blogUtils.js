// utils/blogUtils.js
// Small, dependency-free helpers for the blog:
// markdown -> safe HTML, slugs, excerpts, read time, URL checks.

function escapeHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Only allow http(s) links, mailto, or site-relative paths
function safeUrl(u) {
  return /^(https?:\/\/|\/(?!\/)|mailto:)/i.test(u) ? u : null;
}

// For URLs stored in the database (cover images): http(s) or relative only
function cleanUrl(u) {
  const s = String(u || '').trim().slice(0, 500);
  return /^(https?:\/\/|\/(?!\/))/i.test(s) ? s : '';
}

// Inline formatting. Input text is ALREADY html-escaped.
function inline(t) {
  const codes = [];
  t = t.replace(/`([^`]+)`/g, (m, c) => {
    codes.push(c);
    return '\u0000' + (codes.length - 1) + '\u0000';
  });
  t = t.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (m, alt, url) => {
    const u = safeUrl(url);
    return u ? `<img src="${u}" alt="${alt}" loading="lazy">` : m;
  });
  t = t.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, text, url) => {
    const u = safeUrl(url);
    if (!u) return text;
    const external = /^https?:/i.test(u);
    return `<a href="${u}"${external ? ' target="_blank" rel="noopener noreferrer"' : ''}>${text}</a>`;
  });
  t = t.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  t = t.replace(/(^|[^*])\*([^*]+)\*/g, '$1<em>$2</em>');
  t = t.replace(/\u0000(\d+)\u0000/g, (m, i) => `<code>${codes[i]}</code>`);
  return t;
}

// Markdown -> HTML. Everything is escaped first, so no raw HTML can get through.
// # Heading -> h2, ## -> h3, ### -> h4 (the post title is the page h1)
function renderMarkdown(src) {
  src = String(src || '').replace(/\u0000/g, '').replace(/\r\n?/g, '\n');
  const lines = escapeHtml(src).split('\n');
  const out = [];
  let i = 0;

  const isBlockStart = (l) =>
    /^(```|#{1,3}\s|&gt;|[-*]\s|\d+\.\s|(-{3,}|\*{3,})\s*$)/.test(l);

  while (i < lines.length) {
    const line = lines[i];
    let m;

    if (/^```/.test(line)) {
      const code = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i])) { code.push(lines[i]); i++; }
      i++;
      out.push('<pre><code>' + code.join('\n') + '</code></pre>');
      continue;
    }
    if (!line.trim()) { i++; continue; }

    if ((m = line.match(/^(#{1,3})\s+(.*)$/))) {
      const lvl = m[1].length + 1;
      out.push(`<h${lvl}>${inline(m[2])}</h${lvl}>`);
      i++; continue;
    }
    if (/^(-{3,}|\*{3,})\s*$/.test(line)) { out.push('<hr>'); i++; continue; }

    if (/^&gt;\s?/.test(line)) {
      const q = [];
      while (i < lines.length && /^&gt;\s?/.test(lines[i])) {
        q.push(lines[i].replace(/^&gt;\s?/, '')); i++;
      }
      out.push('<blockquote>' + inline(q.join(' ')) + '</blockquote>');
      continue;
    }
    if (/^[-*]\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i])) {
        items.push('<li>' + inline(lines[i].replace(/^[-*]\s+/, '')) + '</li>'); i++;
      }
      out.push('<ul>' + items.join('') + '</ul>');
      continue;
    }
    if (/^\d+\.\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i])) {
        items.push('<li>' + inline(lines[i].replace(/^\d+\.\s+/, '')) + '</li>'); i++;
      }
      out.push('<ol>' + items.join('') + '</ol>');
      continue;
    }
    if ((m = line.match(/^!\[([^\]]*)\]\(([^)\s]+)\)\s*$/))) {
      const u = safeUrl(m[2]);
      if (u) {
        out.push(`<figure><img src="${u}" alt="${m[1]}" loading="lazy">` +
          (m[1] ? `<figcaption>${m[1]}</figcaption>` : '') + '</figure>');
        i++; continue;
      }
    }

    const p = [];
    while (i < lines.length && lines[i].trim() && !isBlockStart(lines[i])) { p.push(lines[i]); i++; }
    if (!p.length) { p.push(lines[i]); i++; }
    out.push('<p>' + inline(p.join(' ')) + '</p>');
  }
  return out.join('\n');
}

function stripMarkdown(src) {
  return String(src || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^>\s?/gm, '')
    .replace(/^[-*]\s+/gm, '')
    .replace(/^\d+\.\s+/gm, '')
    .replace(/[*_`~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function makeSlug(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/g, '');
}

function readTime(content) {
  const words = stripMarkdown(content).split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 200));
}

module.exports = { escapeHtml, cleanUrl, renderMarkdown, stripMarkdown, makeSlug, readTime };
