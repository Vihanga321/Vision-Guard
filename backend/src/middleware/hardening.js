const { rateLimit } = require('express-rate-limit');

const rateLimitResponse = {
  error: 'Too many requests. Please try again later.'
};

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 500,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: rateLimitResponse
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: {
    error: 'Too many authentication attempts. Please try again in 15 minutes.'
  }
});

const requireHttps = (req, res, next) => {
  if (process.env.NODE_ENV !== 'production') return next();
  if (req.secure) return next();

  return res.status(426).json({ error: 'HTTPS is required' });
};

const noStore = (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Pragma', 'no-cache');
  next();
};

module.exports = { apiLimiter, authLimiter, requireHttps, noStore };
