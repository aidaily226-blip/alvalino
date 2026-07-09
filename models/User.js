// models/User.js
const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  // Firebase ID (unique across all platforms)
  firebaseUid: {
    type: String,
    required: true,
    unique: true
  },

  // Basic Info
  name: {
    type: String,
    required: true,
    trim: true
  },
  email: {
    type: String,
    trim: true,
    lowercase: true
  },

  // Role
  role: {
    type: String,
    enum: ['customer', 'driver'],
    required: true
  },

  // Profile Photo (Cloudinary later)
  photo: {
    url: { type: String, default: '' },
    publicId: { type: String, default: '' }
  },

  // Driver specific details
  vehicle: {
    name:   { type: String, default: '' },
    number: { type: String, default: '' },
    type:   { type: String, default: 'car' },
    color:  { type: String, default: '' }
  },

  // Stats
  rating: {
    type: Number,
    default: 5.0,
    min: 1,
    max: 5
  },
  totalRides: {
    type: Number,
    default: 0
  },

  // Status
  isOnline: {
    type: Boolean,
    default: false
  },
  isVerified: {
    type: Boolean,
    default: false
  },
  isActive: {
    type: Boolean,
    default: true
  },

  // Last known location
  lastLocation: {
    lat: { type: Number, default: null },
    lng: { type: Number, default: null },
    updatedAt: { type: Date, default: null }
  },

}, { timestamps: true }); // adds createdAt and updatedAt automatically

module.exports = mongoose.model('User', userSchema);