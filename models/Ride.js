// models/Ride.js
const mongoose = require('mongoose');

const rideSchema = new mongoose.Schema({

  // People involved
  customerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  driverId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },

  // Locations
  pickup: {
    address: { type: String, default: '' },
    lat:     { type: Number, required: true },
    lng:     { type: Number, required: true }
  },
  drop: {
    address: { type: String, default: '' },
    lat:     { type: Number, default: null },
    lng:     { type: Number, default: null }
  },

  // Ride details
  status: {
    type: String,
    enum: [
      'requested',   // customer sent request
      'accepted',    // driver accepted
      'arriving',    // driver coming to pickup
      'ongoing',     // ride in progress
      'completed',   // ride finished
      'cancelled'    // cancelled by either
    ],
    default: 'requested'
  },

  // Fare
  fare: {
    type: Number,
    default: 0
  },
  distance: {
    type: Number,
    default: 0
  },

  // Ratings
  customerRating: {
    type: Number,
    default: null
  },
  driverRating: {
    type: Number,
    default: null
  },

  // Timestamps
  acceptedAt:  { type: Date, default: null },
  startedAt:   { type: Date, default: null },
  completedAt: { type: Date, default: null },
  cancelledAt: { type: Date, default: null },

}, { timestamps: true });

module.exports = mongoose.model('Ride', rideSchema);