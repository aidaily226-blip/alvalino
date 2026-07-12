// routes/auth.js
const express = require('express');
const router  = express.Router();
const User    = require('../models/User');

// ─── SAVE USER AFTER FIREBASE LOGIN ─────────────────────────
router.post('/save-user', async (req, res) => {
  try {
    const { 
      firebaseUid, 
      name, 
      email, 
      phone, 
      role, 
      vehicle, 
      profileComplete 
    } = req.body;

    // Check if user already exists
    let user = await User.findOne({ firebaseUid });

    if (user) {
      // User exists → update all fields
      user.name    = name    || user.name;
      user.email   = email   || user.email;
      user.phone   = phone   || user.phone;
      user.role    = role    || user.role;
      user.vehicle = vehicle || user.vehicle;
      await user.save();

      return res.json({
        success: true,
        message: 'User updated',
        user
      });
    }

    // New user → create in database
    user = new User({
      firebaseUid,
      name,
      email,
      phone:          phone   || '',
      role:           role    || 'customer',
      vehicle:        vehicle || {},
      profileComplete: profileComplete || false
    });

    await user.save();

    res.json({
      success: true,
      message: 'User created',
      user
    });

  } catch (err) {
    console.error('Save user error:', err);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
});

// ─── GET USER BY FIREBASE UID ────────────────────────────────
router.get('/get-user/:firebaseUid', async (req, res) => {
  try {
    const user = await User.findOne({ 
      firebaseUid: req.params.firebaseUid 
    });

    if (!user) {
      return res.json({ 
        success: false, 
        message: 'User not found' 
      });
    }

    res.json({ success: true, user });

  } catch (err) {
    console.error('Get user error:', err);
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
});

module.exports = router;
