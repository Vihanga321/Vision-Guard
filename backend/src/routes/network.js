// src/routes/network.js
const router = require('express').Router();
const { NetworkActivity, AccessAttempt } = require('../models');
const { authenticate, requireRole } = require('../middleware/auth');

// GET /api/network/activity
router.get('/activity', authenticate, async (req, res) => {
  try {
    const { limit = 100 } = req.query;
    const activity = await NetworkActivity.findAll({
      order: [['timestamp', 'DESC']], limit: parseInt(limit)
    });
    res.json(activity);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET /api/network/access-attempts
router.get('/access-attempts', authenticate, requireRole('operator'), async (req, res) => {
  try {
    const attempts = await AccessAttempt.findAll({
      order: [['timestamp', 'DESC']], limit: 200
    });
    res.json(attempts);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET /api/network/stats — summary counts for dashboard
router.get('/stats', authenticate, async (req, res) => {
  try {
    const { NetworkActivity, AccessAttempt } = require('../models');
    const blocked = await AccessAttempt.count({ where: { outcome: 'BLOCKED' } });
    const allowed = await AccessAttempt.count({ where: { outcome: 'ALLOWED' } });
    const portScans = await NetworkActivity.count({ where: { event_type: 'PORT_SCAN' } });
    const highSeverity = await NetworkActivity.count({ where: { severity: 'HIGH' } });
    res.json({ blocked, allowed, portScans, highSeverity });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
