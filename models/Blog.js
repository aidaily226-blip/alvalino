// models/Blog.js
const mongoose = require('mongoose');

const blogSchema = new mongoose.Schema({
  title:      { type: String, required: true, trim: true },
  slug:       { type: String, required: true, unique: true, trim: true },
  content:    { type: String, required: true },
  excerpt:    { type: String, default: '' },
  author:     { type: String, default: 'Alvalino Team' },
  category:   { type: String, default: 'General' },
  tags:       [String],
  coverImage: { type: String, default: '' },
  published:  { type: Boolean, default: false },
  views:      { type: Number, default: 0 },
  readTime:   { type: Number, default: 1 },
}, { timestamps: true });

blogSchema.index({ published: 1, createdAt: -1 });

module.exports = mongoose.model('Blog', blogSchema);
