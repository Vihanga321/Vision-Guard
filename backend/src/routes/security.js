const router = require('express').Router();
const { Op } = require('sequelize');
const { AuditLog, LoginAttempt, User, AccessAttempt } = require('../models');
const { authenticate, requireRole } = require('../middleware/auth');
const { parseLimit } = require('../utils/validation');

router.use(authenticate);

// GET /api/security/summary
router.get('/summary', requireRole('operator'), async (req, res) => {
  try {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const [failedLogins, lockedAccounts, blockedRequests, auditEvents] = await Promise.all([
      LoginAttempt.count({ where: { success: false, attempted_at: { [Op.gte]: since } } }),
      User.count({ where: { locked_until: { [Op.gt]: new Date() } } }),
      AccessAttempt.count({ where: { outcome: 'BLOCKED', timestamp: { [Op.gte]: since } } }),
      AuditLog.count({ where: { performed_at: { [Op.gte]: since } } })
    ]);

    res.json({ failedLogins, lockedAccounts, blockedRequests, auditEvents, periodHours: 24 });
  } catch (err) {
    res.status(500).json({ error: 'Unable to load security summary' });
  }
});

// GET /api/security/audit-logs
router.get('/audit-logs', requireRole('admin'), async (req, res) => {
  try {
    const limit = parseLimit(req.query.limit, 50, 200);
    const logs = await AuditLog.findAll({
      order: [['performed_at', 'DESC']],
      limit
    });
    res.json(logs);
  } catch (err) {
    res.status(500).json({ error: 'Unable to load audit logs' });
  }
});

// GET /api/security/login-attempts
router.get('/login-attempts', requireRole('admin'), async (req, res) => {
  try {
    const limit = parseLimit(req.query.limit, 50, 200);
    const attempts = await LoginAttempt.findAll({
      attributes: ['id', 'email', 'ip_address', 'success', 'reason', 'attempted_at'],
      order: [['attempted_at', 'DESC']],
      limit
    });
    res.json(attempts);
  } catch (err) {
    res.status(500).json({ error: 'Unable to load login attempts' });
  }
});

module.exports = router;
