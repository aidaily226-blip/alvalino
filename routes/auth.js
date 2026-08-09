const express = require('express');
const router  = express.Router();
const User    = require('../models/User');

// ─── REGISTER ──────────────────────────────────────────
router.post('/register', async (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password) {
      return res.json({ success: false, message: 'Please fill all fields' });
    }
    let user = await User.findOne({ email });
    if (user) {
      return res.json({ success: false, message: 'Email already registered. Please login.' });
    }
    user = new User({
      firebaseUid: `email_${Date.now()}`,
      name, email, phone: '', role: 'customer',
    });
    await user.save();
    res.json({ success: true, message: 'Account created', user });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ─── LOGIN ─────────────────────────────────────────────
router.post('/login', async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) {
      return res.json({ success: false, message: 'Please enter email' });
    }
    const user = await User.findOne({ email });
    if (!user) {
      return res.json({ success: false, message: 'No account found with this email' });
    }
    res.json({ success: true, message: 'Login successful', user });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ─── SAVE USER ─────────────────────────────────────────
router.post('/save-user', async (req, res) => {
  try {
    const { firebaseUid, name, email, phone, role, vehicle } = req.body;
    let user = await User.findOne({ firebaseUid });
    if (user) {
      user.name    = name    || user.name;
      user.email   = email   || user.email;
      user.phone   = phone   || user.phone;
      user.role    = role    || user.role;
      user.vehicle = vehicle || user.vehicle;
      await user.save();
      return res.json({ success: true, message: 'User updated', user });
    }
    user = new User({
      firebaseUid, name, email,
      phone: phone || '', role: role || 'customer',
      vehicle: vehicle || {},
    });
    await user.save();
    res.json({ success: true, message: 'User created', user });
  } catch (err) {
    console.error('Save user error:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ─── GET USER ──────────────────────────────────────────
router.get('/get-user/:firebaseUid', async (req, res) => {
  try {
    const user = await User.findOne({ firebaseUid: req.params.firebaseUid });
    if (!user) {
      return res.json({ success: false, message: 'User not found' });
    }
    res.json({ success: true, user });
  } catch (err) {
    console.error('Get user error:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

module.exports = router;