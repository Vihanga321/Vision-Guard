// src/routes/alerts.js
const router = require('express').Router();
const { Alert } = require('../models');
const { authenticate } = require('../middleware/auth');
const { Op } = require('sequelize');

// GET /api/alerts
router.get('/', authenticate, async (req, res) => {
  try {
    const { limit = 50, type, severity } = req.query;
    const where = {};
    if (type) where.type = type;
    if (severity) where.severity = severity;
    const alerts = await Alert.findAll({
      where, order: [['sent_at', 'DESC']], limit: parseInt(limit)
    });
    res.json(alerts);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// PUT /api/alerts/:id/acknowledge
router.put('/:id/acknowledge', authenticate, async (req, res) => {
  try {
    const alert = await Alert.findByPk(req.params.id);
    if (!alert) return res.status(404).json({ error: 'Alert not found' });
    await alert.update({ acknowledged: true });
    res.json({ message: 'Alert acknowledged' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;


// src/routes/network.js  — add as a separate file below
