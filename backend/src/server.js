require('dotenv').config();

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const helmet = require('helmet');
const cors = require('cors');
const hpp = require('hpp');
const morgan = require('morgan');

const { connectDB } = require('./config/database');
const { User } = require('./models');
const { setSocketIO } = require('./services/alertService');
const { startCameraMonitor } = require('./services/cameraMonitor');
const { portScanDetector } = require('./middleware/security');
const { apiLimiter, authLimiter, requireHttps, noStore } = require('./middleware/hardening');
const { verifyAccessToken } = require('./utils/token');

const authRoutes = require('./routes/auth');
const cameraRoutes = require('./routes/cameras');
const alertRoutes = require('./routes/alerts');
const networkRoutes = require('./routes/network');
const reportRoutes = require('./routes/reports');
const userRoutes = require('./routes/users');
const securityRoutes = require('./routes/security');

const app = express();
const server = http.createServer(app);

const normalizeOrigin = (origin) => origin.replace(/\/+$/, '');

const allowedOrigins = (process.env.FRONTEND_ORIGIN || 'http://localhost:3000')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

if (process.env.NODE_ENV !== 'production') {
  allowedOrigins.push(
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    'http://localhost:5000',
    'http://127.0.0.1:5000'
  );
}

const normalizedAllowedOrigins = new Set(allowedOrigins.map(normalizeOrigin));

const corsOptions = {
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  allowedHeaders: ['Authorization', 'Content-Type'],
  origin(origin, callback) {
    if (!origin || normalizedAllowedOrigins.has(normalizeOrigin(origin))) {
      return callback(null, true);
    }
    const error = new Error('Origin not allowed');
    error.rejectedOrigin = origin;
    return callback(error);
  }
};

const io = new Server(server, { cors: corsOptions });

io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error('Authentication required'));

    const payload = verifyAccessToken(token);
    const user = await User.findByPk(payload.id, {
      attributes: ['id', 'role', 'is_active', 'token_version']
    });

    if (!user || !user.is_active || user.token_version !== payload.tokenVersion) {
      return next(new Error('Invalid session'));
    }

    socket.user = { id: user.id, role: user.role };
    return next();
  } catch (error) {
    return next(new Error('Invalid or expired token'));
  }
});

setSocketIO(io);

io.on('connection', (socket) => {
  console.log(`Authenticated dashboard connected: user ${socket.user.id}`);
});

if (process.env.TRUST_PROXY === 'true') app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use(requireHttps);
app.use(helmet({
  hsts: process.env.NODE_ENV === 'production'
    ? { maxAge: 31536000, includeSubDomains: true, preload: true }
    : false,
  crossOriginResourcePolicy: { policy: 'same-site' }
}));
app.use(cors(corsOptions));
app.use(express.json({ limit: '50kb', strict: true }));
app.use(hpp());
app.use(noStore);
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
app.use(portScanDetector);
app.use('/api', apiLimiter);

app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/cameras', cameraRoutes);
app.use('/api/alerts', alertRoutes);
app.use('/api/network', networkRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/users', userRoutes);
app.use('/api/security', securityRoutes);

app.get('/api/health', (req, res) => res.json({ status: 'OK', time: new Date() }));

app.use((req, res) => res.status(404).json({ error: 'Route not found' }));

app.use((err, req, res, next) => {
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request payload too large' });
  }
  if (err instanceof SyntaxError && err.status === 400) {
    return res.status(400).json({ error: 'Invalid JSON payload' });
  }
  if (err.message === 'Origin not allowed') {
    return res.status(403).json({ error: 'Origin not allowed' });
  }

  console.error(err.stack);
  return res.status(500).json({ error: 'Internal server error' });
});

const PORT = process.env.PORT || 5000;

const validateSecurityConfig = () => {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error('JWT_SECRET must be at least 32 characters');
  }
};

const start = async () => {
  validateSecurityConfig();
  await connectDB();

  server.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
    console.log(`Health check: http://localhost:${PORT}/api/health`);
    startCameraMonitor();
  });
};

if (require.main === module) {
  start().catch((error) => {
    console.error('Server startup failed:', error.message);
    process.exit(1);
  });
}

module.exports = { app, server, start };
