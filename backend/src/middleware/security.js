// src/middleware/security.js
const { AccessAttempt, NetworkActivity, Alert } = require('../models');

// ─── IP Whitelist (FR-03) ─────────────────────────────────────────────────────
// Only whitelisted IPs may access camera control endpoints
const ipWhitelist = (req, res, next) => {
  const rawList = process.env.IP_WHITELIST || '127.0.0.1';
  const allowed = rawList.split(',').map(ip => ip.trim());

  // Extract real IP (works behind proxies too)
  const clientIP =
    req.headers['x-forwarded-for']?.split(',')[0].trim() ||
    req.socket.remoteAddress ||
    '0.0.0.0';

  // Normalize IPv6 loopback
  const ip = clientIP === '::1' ? '127.0.0.1' : clientIP.replace('::ffff:', '');

  if (allowed.includes(ip)) {
    AccessAttempt.create({ ip_address: ip, endpoint: req.path, outcome: 'ALLOWED' }).catch(() => {});
    return next();
  }

  // Log blocked attempt
  AccessAttempt.create({ ip_address: ip, endpoint: req.path, outcome: 'BLOCKED' }).catch(() => {});
  Alert.create({
    type: 'UNAUTHORIZED_ACCESS',
    message: `Unauthorized access attempt from IP: ${ip} on ${req.path}`,
    severity: 'HIGH'
  }).catch(() => {});

  console.warn(`🚫 Blocked IP: ${ip} → ${req.path}`);
  return res.status(403).json({ error: 'Forbidden: Your IP is not whitelisted.' });
};

// ─── Port Scan / Rate-Limit Detection (FR-04) ─────────────────────────────────
// Track request counts per IP; flag if > threshold in time window
const requestTracker = {};
const SCAN_THRESHOLD = 20;   // requests
const SCAN_WINDOW_MS = 5000; // 5 seconds

const portScanDetector = (req, res, next) => {
  const clientIP =
    req.headers['x-forwarded-for']?.split(',')[0].trim() ||
    req.socket.remoteAddress || '0.0.0.0';
  const ip = clientIP === '::1' ? '127.0.0.1' : clientIP.replace('::ffff:', '');

  if (!requestTracker[ip]) {
    requestTracker[ip] = { count: 0, flagged: false };
    setTimeout(() => { delete requestTracker[ip]; }, SCAN_WINDOW_MS);
  }
  requestTracker[ip].count++;

  if (requestTracker[ip].count > SCAN_THRESHOLD && !requestTracker[ip].flagged) {
    requestTracker[ip].flagged = true;
    console.warn(`⚠️  Possible port scan detected from: ${ip}`);
    NetworkActivity.create({
      event_type: 'PORT_SCAN',
      severity: 'HIGH',
      source_ip: ip,
      details: `${requestTracker[ip].count} requests in ${SCAN_WINDOW_MS / 1000}s`
    }).catch(() => {});
    Alert.create({
      type: 'PORT_SCAN',
      message: `Port scan detected from IP: ${ip}`,
      severity: 'CRITICAL'
    }).catch(() => {});
  }
  next();
};

module.exports = { ipWhitelist, portScanDetector };
