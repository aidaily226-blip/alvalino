// models/Message.js
const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema({

  // Which ride this chat belongs to
  rideId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Ride',
    required: true
  },

  // Who sent it
  senderId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },

  // Message content
  message: {
    type: String,
    required: true,
    trim: true
  },

  // Type
  type: {
    type: String,
    enum: ['text', 'call'],
    default: 'text'
  },

  // Read status
  seen: {
    type: Boolean,
    default: false
  }

}, { timestamps: true });

module.exports = mongoose.model('Message', messageSchema);