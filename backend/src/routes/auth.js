const router = require('express').Router();
const bcrypt = require('bcryptjs');
const { User, LoginAttempt } = require('../models');
const { authenticate } = require('../middleware/auth');
const { sendAlert } = require('../services/alertService');
const { writeAudit } = require('../services/auditService');
const { getClientIp } = require('../utils/request');
const { signAccessToken } = require('../utils/token');
const {
  cleanText,
  normalizeEmail,
  validateEmail,
  validatePassword,
  passwordRequirement
} = require('../utils/validation');

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000;
const DUMMY_PASSWORD_HASH = bcrypt.hashSync('VisionGuard-Invalid-Password-1!', 12);

const recordLoginAttempt = ({ req, user, email, success, reason }) =>
  LoginAttempt.create({
    user_id: user?.id || null,
    email,
    ip_address: getClientIp(req),
    success,
    reason
  }).catch(() => {});

// POST /api/auth/register - public registration creates viewer accounts only.
router.post('/register', async (req, res) => {
  const name = cleanText(req.body.name, 100);
  const email = normalizeEmail(req.body.email);
  const password = req.body.password;

  try {
    if (!name || !validateEmail(email)) {
      return res.status(400).json({ error: 'Valid name and email are required' });
    }
    if (!validatePassword(password)) {
      return res.status(400).json({ error: passwordRequirement });
    }

    const exists = await User.findOne({ where: { email } });
    if (exists) return res.status(400).json({ error: 'Email already registered' });

    const password_hash = await bcrypt.hash(password, 12);
    const user = await User.create({
      name,
      email,
      password_hash,
      role: 'viewer',
      password_changed_at: new Date()
    });

    await writeAudit({
      req,
      userId: user.id,
      action: 'USER_REGISTER',
      resourceType: 'USER',
      resourceId: user.id,
      details: { email }
    });

    return res.status(201).json({ userId: user.id, email: user.email });
  } catch (err) {
    await writeAudit({
      req,
      action: 'USER_REGISTER',
      resourceType: 'USER',
      outcome: 'FAILURE',
      details: { email }
    });
    return res.status(500).json({ error: 'Unable to create account' });
  }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  const email = normalizeEmail(req.body.email);
  const password = typeof req.body.password === 'string' ? req.body.password : '';

  try {
    if (!validateEmail(email) || !password) {
      await recordLoginAttempt({ req, email, success: false, reason: 'INVALID_INPUT' });
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const user = await User.findOne({ where: { email } });

    if (user?.locked_until && user.locked_until > new Date()) {
      await recordLoginAttempt({ req, user, email, success: false, reason: 'ACCOUNT_LOCKED' });
      return res.status(423).json({
        error: 'Account locked. Try again in 15 minutes.',
        lockedUntil: user.locked_until
      });
    }

    const valid = await bcrypt.compare(password, user?.password_hash || DUMMY_PASSWORD_HASH);

    if (!user || !user.is_active || !valid) {
      if (user && user.is_active) {
        const failedAttempts = user.failed_login_attempts + 1;
        const shouldLock = failedAttempts >= MAX_FAILED_ATTEMPTS;

        await user.update({
          failed_login_attempts: failedAttempts,
          locked_until: shouldLock ? new Date(Date.now() + LOCK_DURATION_MS) : null
        });

        if (shouldLock) {
          await sendAlert({
            type: 'UNAUTHORIZED_ACCESS',
            message: `Account locked after repeated failed logins: ${email}`,
            severity: 'HIGH'
          });
        }
      }

      await recordLoginAttempt({
        req,
        user,
        email,
        success: false,
        reason: user?.is_active === false ? 'INACTIVE_ACCOUNT' : 'INVALID_CREDENTIALS'
      });

      await writeAudit({
        req,
        userId: user?.id || null,
        action: 'LOGIN',
        resourceType: 'SESSION',
        outcome: 'FAILURE',
        details: { email }
      });

      return res.status(401).json({ error: 'Invalid credentials' });
    }

    await user.update({
      failed_login_attempts: 0,
      locked_until: null,
      last_login_at: new Date()
    });

    const token = signAccessToken(user);

    await recordLoginAttempt({ req, user, email, success: true, reason: 'SUCCESS' });
    await writeAudit({
      req,
      userId: user.id,
      action: 'LOGIN',
      resourceType: 'SESSION',
      details: { email }
    });

    return res.json({
      token,
      expiresIn: process.env.JWT_EXPIRES_IN || '8h',
      user: { id: user.id, name: user.name, email: user.email, role: user.role }
    });
  } catch (err) {
    return res.status(500).json({ error: 'Login service unavailable' });
  }
});

// GET /api/auth/me
router.get('/me', authenticate, async (req, res) => {
  res.json({
    user: {
      id: req.user.id,
      name: req.user.name,
      email: req.user.email,
      role: req.user.role
    }
  });
});

// POST /api/auth/logout
router.post('/logout', authenticate, async (req, res) => {
  await writeAudit({
    req,
    action: 'LOGOUT',
    resourceType: 'SESSION'
  });
  res.json({ message: 'Logged out' });
});

module.exports = router;
