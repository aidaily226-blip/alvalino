const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  firebaseUid:  { type: String, required: true, unique: true },
  name:         { type: String, required: true, trim: true },
  email:        { type: String, trim: true, lowercase: true },
  phone:        { type: String, default: '' },
  role:         { type: String, enum: ['customer', 'driver'], required: true },

  // Profile photo (Cloudinary later)
  photo:        { url: { type: String, default: '' } },

  // Driver details
  vehicle: {
    type:   { type: String, default: '' }, // Car/Auto/Bike
    name:   { type: String, default: '' }, // Swift Dzire
    number: { type: String, default: '' }, // DL01AB1234
    color:  { type: String, default: '' }, // White
  },

  // Stats
  rating:     { type: Number, default: 5.0 },
  totalRides: { type: Number, default: 0 },

  // Status
  isOnline:   { type: Boolean, default: false },
  isVerified: { type: Boolean, default: false },

  // Last location
  lastLocation: {
    lat: { type: Number, default: null },
    lng: { type: Number, default: null },
  },

}, { timestamps: true });

module.exports = mongoose.model('User', userSchema);