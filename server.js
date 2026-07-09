// server.js — Alvalino Main Server
require('dotenv').config(); // MUST BE FIRST LINE

const express = require('express');
const http = require('http');
const socketio = require('socket.io');
const path = require('path');
const mongoose = require('mongoose');


// ─── MONGODB CONNECTION ──────────────────────────────────────
mongoose.connect(process.env.MONGODB_URI)
  .then(() => console.log('✅ MongoDB connected successfully'))
  .catch((err) => console.log('❌ MongoDB error:', err));

// ─── SETUP ──────────────────────────────────────────────────
const app    = express();
const server = http.createServer(app);
const io     = socketio(server);

// ─── MIDDLEWARE ──────────────────────────────────────────────
app.use(express.json());
// Routes
const authRoutes = require('./routes/auth');
app.use('/api/auth', authRoutes);
app.use(express.static(path.join(__dirname, 'public')));

// ─── ACTIVE USERS IN MEMORY ─────────────────────────────────
const activeDrivers   = {}; // drivers who are online
const activeCustomers = {}; // customers who need a ride


// ─── HTTP ROUTES ─────────────────────────────────────────────

// Home page
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/login', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'login.html'));
});
// Login page
app.get('/login', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'login.html'));
});

// ─── SOCKET.IO — REAL TIME ENGINE ───────────────────────────

io.on('connection', (socket) => {
  console.log('✅ New user connected:', socket.id);

  // ── DRIVER GOES ONLINE ──
  socket.on('driver:goOnline', (driverData) => {
    activeDrivers[socket.id] = {
      id: socket.id,
      name: driverData.name,
      vehicle: driverData.vehicle,
      lat: driverData.lat,
      lng: driverData.lng,
      rating: driverData.rating || 4.5,
      available: true
    };
    console.log(`🚗 Driver online: ${driverData.name}`);

    // Send updated drivers list to ALL customers
    io.emit('drivers:updated', Object.values(activeDrivers));
  });

  // ── DRIVER UPDATES LOCATION ──
  socket.on('driver:locationUpdate', (locationData) => {
    if (activeDrivers[socket.id]) {
      activeDrivers[socket.id].lat = locationData.lat;
      activeDrivers[socket.id].lng = locationData.lng;

      // Broadcast updated location to everyone
      io.emit('drivers:updated', Object.values(activeDrivers));
    }
  });

  // ── DRIVER GOES OFFLINE ──
  socket.on('driver:goOffline', () => {
    if (activeDrivers[socket.id]) {
      console.log(`🔴 Driver offline: ${activeDrivers[socket.id].name}`);
      delete activeDrivers[socket.id];
      io.emit('drivers:updated', Object.values(activeDrivers));
    }
  });

  // ── CUSTOMER NEEDS A RIDE ──
  socket.on('customer:needRide', (customerData) => {
    activeCustomers[socket.id] = {
      id: socket.id,
      name: customerData.name,
      lat: customerData.lat,
      lng: customerData.lng,
      pickup: customerData.pickup,
      drop: customerData.drop
    };
    console.log(`🧍 Customer needs ride: ${customerData.name}`);

    // Send updated customers list to ALL drivers
    io.emit('customers:updated', Object.values(activeCustomers));
  });

  // ── CUSTOMER CANCELS ──
  socket.on('customer:cancel', () => {
    if (activeCustomers[socket.id]) {
      console.log(`❌ Customer cancelled: ${activeCustomers[socket.id].name}`);
      delete activeCustomers[socket.id];
      io.emit('customers:updated', Object.values(activeCustomers));
    }
  });

  // ── DRIVER ACCEPTS RIDE ──
  socket.on('ride:accept', (data) => {
    console.log(`✅ Ride accepted by driver: ${data.driverId}`);

    // Notify the specific customer their ride is accepted
    io.to(data.customerId).emit('ride:accepted', {
      driverName: activeDrivers[socket.id]?.name,
      vehicle:    activeDrivers[socket.id]?.vehicle,
      eta:        data.eta
    });

    // Mark driver as unavailable
    if (activeDrivers[socket.id]) {
      activeDrivers[socket.id].available = false;
      io.emit('drivers:updated', Object.values(activeDrivers));
    }
  });

  // ── CHAT MESSAGE ──
  socket.on('chat:message', (data) => {
    console.log(`💬 Message from ${data.senderName}: ${data.message}`);

    // Send message to the other person only
    io.to(data.receiverId).emit('chat:newMessage', {
      senderId:   socket.id,
      senderName: data.senderName,
      message:    data.message,
      time:       new Date().toLocaleTimeString()
    });
  });

  // ── RIDE COMPLETED ──
  socket.on('ride:completed', (data) => {
    console.log(`🏁 Ride completed`);

    // Notify customer
    io.to(data.customerId).emit('ride:completed');

    // Mark driver available again
    if (activeDrivers[socket.id]) {
      activeDrivers[socket.id].available = true;
      io.emit('drivers:updated', Object.values(activeDrivers));
    }

    // Remove customer from active list
    delete activeCustomers[data.customerId];
    io.emit('customers:updated', Object.values(activeCustomers));
  });

  // ── USER DISCONNECTS ──
  socket.on('disconnect', () => {
    console.log('❌ User disconnected:', socket.id);

    // Clean up if driver
    if (activeDrivers[socket.id]) {
      delete activeDrivers[socket.id];
      io.emit('drivers:updated', Object.values(activeDrivers));
    }

    // Clean up if customer
    if (activeCustomers[socket.id]) {
      delete activeCustomers[socket.id];
      io.emit('customers:updated', Object.values(activeCustomers));
    }
  });

});

// ─── START SERVER ────────────────────────────────────────────
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`🚀 Alvalino server running at http://localhost:${PORT}`);
});