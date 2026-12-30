// routes/blogPages.js — blog pages (server-rendered for SEO) + sitemap
const express = require('express');
const path    = require('path');
const fs      = require('fs');
const Blog    = require('../models/Blog');
const { escapeHtml: esc, renderMarkdown, stripMarkdown } = require('../utils/blogUtils');

const router = express.Router();
const SITE   = (process.env.SITE_URL || 'https://alvalino.com').replace(/\/+$/, '');

let template = null;
function getTemplate() {
  if (!template) {
    template = fs.readFileSync(path.join(__dirname, '..', 'views', 'blog-post.html'), 'utf8');
  }
  return template;
}

const fmtDate = (d) =>
  new Date(d).toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' });

function card(p) {
  const cover = p.coverImage
    ? `<img src="${esc(p.coverImage)}" alt="${esc(p.title)}" loading="lazy" onerror="this.style.display='none'">`
    : '';
  return `<a class="card" href="/blog/${esc(p.slug)}">
    <div class="card-cover">${cover}<span class="card-letter">${esc((p.category || 'A').charAt(0).toUpperCase())}</span></div>
    <div class="card-body">
      <span class="pill">${esc(p.category)}</span>
      <h3>${esc(p.title)}</h3>
      <p>${esc(p.excerpt)}</p>
      <div class="card-meta">${esc(fmtDate(p.createdAt))} · ${p.readTime || 1} min read</div>
    </div>
  </a>`;
}

function notFoundPage() {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="robots" content="noindex"><title>Post not found | Alvalino</title>
<style>body{font-family:Arial,sans-serif;background:#0a0a1a;color:#fff;min-height:100vh;display:flex;align-items:center;justify-content:center;text-align:center;padding:24px}
a{color:#ff6b00;font-weight:700;text-decoration:none}h1{font-size:28px;margin-bottom:10px}p{color:#aaa;margin-bottom:20px}</style></head>
<body><div><h1>Post not found</h1><p>This article may have been moved or is not published yet.</p>
<a href="/blog">← Back to the blog</a></div></body></html>`;
}

router.get('/blog', (req, res) =>
  res.sendFile(path.join(__dirname, '..', 'public', 'blog.html')));

router.get('/admin/blog', (req, res) =>
  res.sendFile(path.join(__dirname, '..', 'public', 'admin-blog.html')));

router.get('/blog/:slug', async (req, res) => {
  try {
    const post = await Blog.findOneAndUpdate(
      { slug: String(req.params.slug), published: true },
      { $inc: { views: 1 } },
      { new: true }
    );
    if (!post) return res.status(404).send(notFoundPage());

    const related = await Blog.find({
      published: true, _id: { $ne: post._id }, category: post.category
    }).sort({ createdAt: -1 }).limit(3)
      .select('title slug excerpt category coverImage createdAt readTime');

    const url         = `${SITE}/blog/${post.slug}`;
    const description = post.excerpt || stripMarkdown(post.content).slice(0, 160);
    const image       = post.coverImage
      ? (post.coverImage.startsWith('/') ? SITE + post.coverImage : post.coverImage)
      : '';

    const jsonLd = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: post.title,
      description,
      author: { '@type': 'Person', name: post.author },
      publisher: { '@type': 'Organization', name: 'Alvalino' },
      datePublished: post.createdAt,
      dateModified: post.updatedAt,
      mainEntityOfPage: url,
      ...(image ? { image } : {}),
    }).replace(/</g, '\\u003c');

    const vals = {
      TITLE:          esc(post.title),
      DESCRIPTION:    esc(description),
      CANONICAL:      esc(url),
      OG_IMAGE_TAG:   image ? `<meta property="og:image" content="${esc(image)}">` : '',
      TWITTER_CARD:   image ? 'summary_large_image' : 'summary',
      JSONLD:         jsonLd,
      CATEGORY:       esc(post.category),
      DATE:           esc(fmtDate(post.createdAt)),
      AUTHOR:         esc(post.author),
      AUTHOR_INITIAL: esc(post.author.charAt(0).toUpperCase()),
      READ_TIME:      String(post.readTime || 1),
      VIEWS:          String(post.views),
      COVER:          post.coverImage
        ? `<img class="cover" src="${esc(post.coverImage)}" alt="${esc(post.title)}" onerror="this.style.display='none'">`
        : '',
      CONTENT:        renderMarkdown(post.content),
      TAGS:           (post.tags || []).map(t => `<span class="tag">#${esc(t)}</span>`).join(''),
      RELATED:        related.length
        ? `<section class="related"><h3>Keep reading</h3><div class="grid">${related.map(card).join('')}</div></section>`
        : '',
      WA_URL: esc(`https://wa.me/?text=${encodeURIComponent(post.title + ' ' + url)}`),
      FB_URL: esc(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`),
      TW_URL: esc(`https://twitter.com/intent/tweet?text=${encodeURIComponent(post.title)}&url=${encodeURIComponent(url)}`),
    };

    const html = getTemplate().replace(/\{\{(\w+)\}\}/g, (m, k) => (vals[k] !== undefined ? vals[k] : ''));
    res.set('Cache-Control', 'public, max-age=60').send(html);
  } catch (err) {
    console.error('Blog page error:', err);
    res.status(500).send('Something went wrong. Please try again.');
  }
});

router.get('/sitemap.xml', async (req, res) => {
  try {
    const posts = await Blog.find({ published: true }).select('slug updatedAt');
    const urls = [
      `<url><loc>${SITE}/</loc></url>`,
      `<url><loc>${SITE}/blog</loc></url>`,
      ...posts.map(p =>
        `<url><loc>${esc(SITE + '/blog/' + p.slug)}</loc><lastmod>${new Date(p.updatedAt).toISOString()}</lastmod></url>`),
    ];
    res.type('application/xml').send(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>`
    );
  } catch (err) {
    res.status(500).send('error');
  }
});

module.exports = router;
