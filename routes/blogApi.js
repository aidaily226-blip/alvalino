// routes/blogApi.js — Blog API (public list + password-protected admin)
const express = require('express');
const crypto  = require('crypto');
const Blog    = require('../models/Blog');
const {
  cleanUrl, renderMarkdown, stripMarkdown, makeSlug, readTime
} = require('../utils/blogUtils');

const router = express.Router();
const WINDOW = 15 * 60 * 1000;

// ─── ADMIN PASSWORD CHECK ───────────────────────────────────
// Password comes from the ADMIN_PASSWORD environment variable.
// If it is not set, admin routes stay switched off.
const attempts = new Map();                 // per-visitor failed tries
let globalFails = { count: 0, start: Date.now(), until: 0 };

function clientKey(req) {
  return req.headers['cf-connecting-ip'] ||
    String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
    req.ip;
}

function adminAuth(req, res, next) {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) {
    return res.status(503).json({
      success: false,
      message: 'Admin is not set up. Add ADMIN_PASSWORD on the server.'
    });
  }

  const now = Date.now();
  const key = clientKey(req);
  const rec = attempts.get(key) || { count: 0, until: 0 };

  if (rec.until > now || globalFails.until > now) {
    return res.status(429).json({
      success: false,
      message: 'Too many wrong attempts. Try again in 15 minutes.'
    });
  }

  const given = String(req.headers['x-admin-password'] || '');
  const a = crypto.createHash('sha256').update(given).digest();
  const b = crypto.createHash('sha256').update(expected).digest();

  if (crypto.timingSafeEqual(a, b)) {
    attempts.delete(key);
    return next();
  }

  rec.count++;
  if (rec.count >= 5) { rec.until = now + WINDOW; rec.count = 0; }
  attempts.set(key, rec);

  if (now - globalFails.start > WINDOW) globalFails = { count: 0, start: now, until: 0 };
  globalFails.count++;
  if (globalFails.count >= 30) globalFails.until = now + WINDOW;

  return res.status(401).json({ success: false, message: 'Wrong admin password' });
}

// ─── HELPERS ────────────────────────────────────────────────
const isId = (id) => /^[a-f0-9]{24}$/i.test(String(id));

function clean(body) {
  const title   = String(body.title || '').trim().slice(0, 150);
  const content = String(body.content || '').slice(0, 100000);

  let excerpt = String(body.excerpt || '').trim().slice(0, 300);
  if (!excerpt) excerpt = stripMarkdown(content).slice(0, 160).trim();

  let tags = Array.isArray(body.tags) ? body.tags : String(body.tags || '').split(',');
  tags = tags.map(t => String(t).trim().slice(0, 30)).filter(Boolean).slice(0, 8);

  return {
    title,
    content,
    excerpt,
    tags,
    category:   String(body.category || 'General').trim().slice(0, 40) || 'General',
    author:     String(body.author || 'Alvalino Team').trim().slice(0, 60) || 'Alvalino Team',
    coverImage: cleanUrl(body.coverImage),
    published:  body.published === true || body.published === 'true',
  };
}

async function uniqueSlug(base, excludeId) {
  let slug = base, n = 2;
  while (await Blog.exists(excludeId ? { slug, _id: { $ne: excludeId } } : { slug })) {
    slug = `${base}-${n++}`;
    if (n > 50) break;
  }
  return slug;
}

function fail(res, err) {
  if (err && err.code === 11000) {
    return res.status(409).json({ success: false, message: 'A post with this slug already exists' });
  }
  console.error('Blog API error:', err);
  return res.status(500).json({ success: false, message: 'Server error' });
}

// ─── PUBLIC: LIST POSTS ─────────────────────────────────────
router.get('/', async (req, res) => {
  try {
    const page  = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(24, Math.max(1, parseInt(req.query.limit) || 9));
    const filter = { published: true };

    const category = String(req.query.category || '');
    if (category && category !== 'All') filter.category = category;

    const q = String(req.query.q || '').trim().slice(0, 60);
    if (q) {
      const safe = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [{ title: new RegExp(safe, 'i') }, { excerpt: new RegExp(safe, 'i') }];
    }

    const [posts, total, categories] = await Promise.all([
      Blog.find(filter).sort({ createdAt: -1 })
        .skip((page - 1) * limit).limit(limit)
        .select('title slug excerpt author category coverImage createdAt readTime'),
      Blog.countDocuments(filter),
      Blog.distinct('category', { published: true }),
    ]);

    res.json({
      success: true, posts, total, page,
      pages: Math.ceil(total / limit),
      categories: categories.sort(),
    });
  } catch (err) { fail(res, err); }
});

// ─── ADMIN ROUTES (all need the password) ───────────────────
router.post('/admin/verify', adminAuth, (req, res) => res.json({ success: true }));

router.get('/admin/all', adminAuth, async (req, res) => {
  try {
    const posts = await Blog.find().sort({ createdAt: -1 })
      .select('title slug category published views createdAt updatedAt');
    res.json({ success: true, posts });
  } catch (err) { fail(res, err); }
});

router.get('/admin/post/:id', adminAuth, async (req, res) => {
  try {
    if (!isId(req.params.id)) return res.status(400).json({ success: false, message: 'Bad id' });
    const post = await Blog.findById(req.params.id);
    if (!post) return res.status(404).json({ success: false, message: 'Post not found' });
    res.json({ success: true, post });
  } catch (err) { fail(res, err); }
});

router.post('/admin/preview', adminAuth, (req, res) => {
  res.json({ success: true, html: renderMarkdown(String(req.body.content || '').slice(0, 100000)) });
});

router.post('/admin/create', adminAuth, async (req, res) => {
  try {
    const data = clean(req.body);
    if (!data.title || !data.content.trim()) {
      return res.status(400).json({ success: false, message: 'Title and content are required' });
    }
    const base = makeSlug(req.body.slug || data.title) || `post-${Date.now().toString(36)}`;
    data.slug     = await uniqueSlug(base);
    data.readTime = readTime(data.content);
    const post = await Blog.create(data);
    res.json({ success: true, post });
  } catch (err) { fail(res, err); }
});

router.put('/admin/:id', adminAuth, async (req, res) => {
  try {
    if (!isId(req.params.id)) return res.status(400).json({ success: false, message: 'Bad id' });
    const post = await Blog.findById(req.params.id);
    if (!post) return res.status(404).json({ success: false, message: 'Post not found' });

    const data = clean(req.body);
    if (!data.title || !data.content.trim()) {
      return res.status(400).json({ success: false, message: 'Title and content are required' });
    }
    const base = makeSlug(req.body.slug || data.title) || post.slug;
    if (base !== post.slug) data.slug = await uniqueSlug(base, post._id);
    data.readTime = readTime(data.content);

    Object.assign(post, data);
    await post.save();
    res.json({ success: true, post });
  } catch (err) { fail(res, err); }
});

router.patch('/admin/:id/publish', adminAuth, async (req, res) => {
  try {
    if (!isId(req.params.id)) return res.status(400).json({ success: false, message: 'Bad id' });
    const post = await Blog.findByIdAndUpdate(
      req.params.id,
      { published: req.body.published === true },
      { new: true }
    );
    if (!post) return res.status(404).json({ success: false, message: 'Post not found' });
    res.json({ success: true, post });
  } catch (err) { fail(res, err); }
});

router.delete('/admin/:id', adminAuth, async (req, res) => {
  try {
    if (!isId(req.params.id)) return res.status(400).json({ success: false, message: 'Bad id' });
    await Blog.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (err) { fail(res, err); }
});

module.exports = router;
