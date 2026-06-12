const { AccessAttempt, NetworkActivity } = require('../models');
const { sendAlert } = require('../services/alertService');

const getClientIp = (req) => {
  const clientIp =
    req.headers['x-forwarded-for']?.split(',')[0].trim() ||
    req.socket.remoteAddress ||
    '0.0.0.0';

  return clientIp === '::1' ? '127.0.0.1' : clientIp.replace('::ffff:', '');
};

const ipWhitelist = (req, res, next) => {
  const rawList = process.env.IP_WHITELIST || '127.0.0.1';
  const allowed = rawList.split(',').map((ip) => ip.trim()).filter(Boolean);
  const ip = getClientIp(req);

  if (allowed.includes(ip)) {
    AccessAttempt.create({ ip_address: ip, endpoint: req.originalUrl, outcome: 'ALLOWED' }).catch(() => {});
    return next();
  }

  AccessAttempt.create({ ip_address: ip, endpoint: req.originalUrl, outcome: 'BLOCKED' }).catch(() => {});
  sendAlert({
    type: 'UNAUTHORIZED_ACCESS',
    message: `Unauthorized access attempt from ${ip} on ${req.originalUrl}`,
    severity: 'HIGH'
  }).catch(() => {});

  return res.status(403).json({ error: 'Forbidden: your IP is not whitelisted.' });
};

const requestTracker = {};
const SCAN_THRESHOLD = parseInt(process.env.SCAN_THRESHOLD || '20', 10);
const SCAN_WINDOW_MS = parseInt(process.env.SCAN_WINDOW_MS || '5000', 10);

const portScanDetector = (req, res, next) => {
  const ip = getClientIp(req);

  if (!requestTracker[ip]) {
    requestTracker[ip] = { count: 0, flagged: false };
    setTimeout(() => { delete requestTracker[ip]; }, SCAN_WINDOW_MS);
  }

  requestTracker[ip].count += 1;

  if (requestTracker[ip].count > SCAN_THRESHOLD && !requestTracker[ip].flagged) {
    requestTracker[ip].flagged = true;

    NetworkActivity.create({
      event_type: 'PORT_SCAN',
      severity: 'HIGH',
      source_ip: ip,
      details: `${requestTracker[ip].count} requests in ${SCAN_WINDOW_MS / 1000}s`
    }).catch(() => {});

    sendAlert({
      type: 'PORT_SCAN',
      message: `Port scan-like request burst detected from ${ip}`,
      severity: 'CRITICAL'
    }).catch(() => {});
  }

  next();
};

module.exports = { ipWhitelist, portScanDetector };
