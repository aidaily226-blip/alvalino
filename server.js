// server.js — Alvalino Main Server
require('dotenv').config();

const express  = require('express');
const http     = require('http');
const socketio = require('socket.io');
const path     = require('path');
const mongoose = require('mongoose');

// ─── MONGODB CONNECTION ──────────────────────────────────────
mongoose.connect(process.env.MONGODB_URI)
  .then(() => console.log('✅ MongoDB connected successfully'))
  .catch((err) => console.log('❌ MongoDB error:', err));

// ─── SETUP ──────────────────────────────────────────────────
const app    = express();
const server = http.createServer(app);
const io     = socketio(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

// ─── MIDDLEWARE ──────────────────────────────────────────────
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ─── ROUTES ─────────────────────────────────────────────────
const authRoutes = require('./routes/auth');
app.use('/api/auth', authRoutes);

// ─── PAGES ──────────────────────────────────────────────────
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});
app.get('/login', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'login.html'));
});
app.get('/profile', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'profile.html'));
});

// ─── ACTIVE USERS IN MEMORY ─────────────────────────────────
const activeDrivers   = {};
const activeCustomers = {};

// ─── SOCKET.IO ───────────────────────────────────────────────
io.on('connection', (socket) => {
  console.log('✅ New user connected:', socket.id);

  // ── DRIVER GOES ONLINE ──
  socket.on('driver:goOnline', (driverData) => {
    activeDrivers[socket.id] = {
      id:           socket.id,
      name:         driverData.name,
      phone:        driverData.phone,
      vehicle:      driverData.vehicle,
      vehicleNo:    driverData.vehicleNo,
      vehicleType:  driverData.vehicleType,
      vehicleColor: driverData.vehicleColor,
      lat:          driverData.lat,
      lng:          driverData.lng,
      rating:       driverData.rating || 5.0,
      available:    true
    };
    console.log(`🚗 Driver online: ${driverData.name}`);

    // Send updated drivers list to ALL
    io.emit('drivers:updated', Object.values(activeDrivers));
  });

  // ── DRIVER LOCATION UPDATE ──
  socket.on('driver:locationUpdate', (locationData) => {
    if (activeDrivers[socket.id]) {
      activeDrivers[socket.id].lat = locationData.lat;
      activeDrivers[socket.id].lng = locationData.lng;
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

  // ── CUSTOMER NEEDS RIDE ──
  socket.on('customer:needRide', (customerData) => {
    activeCustomers[socket.id] = {
      id:     socket.id,
      name:   customerData.name,
      phone:  customerData.phone,
      lat:    customerData.lat,
      lng:    customerData.lng,
      pickup: customerData.pickup,
      drop:   customerData.drop
    };
    console.log(`🧍 Customer needs ride: ${customerData.name}`);

    // Send updated customers list to ALL drivers
    io.emit('customers:updated', Object.values(activeCustomers));

    // ✅ KEY FIX: Send current active drivers immediately to THIS customer
    socket.emit('drivers:updated', Object.values(activeDrivers));
    console.log(`📋 Sent ${Object.keys(activeDrivers).length} drivers to customer`);
  });

  // ── CUSTOMER CANCELS ──
  socket.on('customer:cancel', () => {
    if (activeCustomers[socket.id]) {
      console.log(`❌ Customer cancelled: ${activeCustomers[socket.id].name}`);
      delete activeCustomers[socket.id];
      io.emit('customers:updated', Object.values(activeCustomers));
    }
  });

  // ── CHAT MESSAGE ──
  socket.on('chat:message', (data) => {
    console.log(`💬 Message from ${data.senderName}: ${data.message}`);
    io.to(data.receiverId).emit('chat:newMessage', {
      senderId:   socket.id,
      senderName: data.senderName,
      message:    data.message,
      time:       new Date().toLocaleTimeString()
    });
  });

  // ── WebRTC SIGNALING ──
  socket.on('call:request', (data) => {
    console.log(`📞 Call from ${data.callerName}`);
    io.to(data.receiverId).emit('call:incoming', {
      callerId:   socket.id,
      callerName: data.callerName,
      callerRole: data.callerRole
    });
  });

  socket.on('call:accepted', (data) => {
    io.to(data.callerId).emit('call:accepted', { receiverId: socket.id });
  });

  socket.on('call:offer', (data) => {
    io.to(data.receiverId).emit('call:offer', {
      offer:    data.offer,
      callerId: socket.id
    });
  });

  socket.on('call:answer', (data) => {
    io.to(data.callerId).emit('call:answer', { answer: data.answer });
  });

  socket.on('call:ice-candidate', (data) => {
    io.to(data.receiverId).emit('call:ice-candidate', {
      candidate: data.candidate
    });
  });

  socket.on('call:end', (data) => {
    io.to(data.receiverId).emit('call:ended');
    console.log(`📵 Call ended`);
  });

  socket.on('call:reject', (data) => {
    io.to(data.callerId).emit('call:rejected');
  });

  // ── RIDE COMPLETED ──
  socket.on('ride:completed', (data) => {
    console.log(`🏁 Ride completed`);
    io.to(data.customerId).emit('ride:completed');
    if (activeDrivers[socket.id]) {
      activeDrivers[socket.id].available = true;
      io.emit('drivers:updated', Object.values(activeDrivers));
    }
    delete activeCustomers[data.customerId];
    io.emit('customers:updated', Object.values(activeCustomers));
  });

  // ── DISCONNECT ──
  socket.on('disconnect', () => {
    console.log('❌ User disconnected:', socket.id);
    if (activeDrivers[socket.id]) {
      delete activeDrivers[socket.id];
      io.emit('drivers:updated', Object.values(activeDrivers));
    }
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
