// src/server.js  ─── Entry Point
require('dotenv').config();
const express    = require('express');
const http       = require('http');
const { Server } = require('socket.io');
const helmet     = require('helmet');
const cors       = require('cors');
const morgan     = require('morgan');

const { connectDB }         = require('./config/database');
const { setSocketIO }       = require('./services/alertService');
const { startCameraMonitor }= require('./services/cameraMonitor');
const { portScanDetector }  = require('./middleware/security');

// Routes
const authRoutes    = require('./routes/auth');
const cameraRoutes  = require('./routes/cameras');
const alertRoutes   = require('./routes/alerts');
const networkRoutes = require('./routes/network');
const reportRoutes  = require('./routes/reports');

const app    = express();
const server = http.createServer(app);

// ─── Socket.io (real-time alerts) ─────────────────────────────────────────────
const io = new Server(server, {
  cors: { origin: 'http://localhost:3000', methods: ['GET', 'POST'] }
});
setSocketIO(io);
io.on('connection', (socket) => {
  console.log(`📡 Dashboard connected: ${socket.id}`);
  socket.on('disconnect', () => console.log(`📡 Dashboard disconnected: ${socket.id}`));
});

// ─── Middleware ────────────────────────────────────────────────────────────────
app.use(helmet());   // Security headers (NFR01)
app.use(cors({ origin: 'http://localhost:3000', credentials: true }));
app.use(express.json());
app.use(morgan('dev'));           // Request logging
app.use(portScanDetector);       // FR-04: Detect port scans on ALL routes

// ─── API Routes ───────────────────────────────────────────────────────────────
app.use('/api/auth',    authRoutes);
app.use('/api/cameras', cameraRoutes);
app.use('/api/alerts',  alertRoutes);
app.use('/api/network', networkRoutes);
app.use('/api/reports', reportRoutes);

// Health check
app.get('/api/health', (req, res) => res.json({ status: 'OK', time: new Date() }));

// 404 handler
app.use((req, res) => res.status(404).json({ error: 'Route not found' }));

// Global error handler
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: 'Internal server error' });
});

// ─── Start ────────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 5000;

const start = async () => {
  await connectDB();
  server.listen(PORT, () => {
    console.log(`\n🚀 Server running on http://localhost:${PORT}`);
    console.log(`📋 API docs: http://localhost:${PORT}/api/health\n`);
    startCameraMonitor();  // FR-01: Start pinging cameras
  });
};

start();
