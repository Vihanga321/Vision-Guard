const router = require('express').Router();
const { Alert, AlertConfig } = require('../models');
const { authenticate, requireRole } = require('../middleware/auth');

const DEFAULT_ALERT_CONFIGS = [
  { alert_type: 'CAMERA_OFFLINE', severity: 'HIGH', enabled: true, email_enabled: true, socket_enabled: true },
  { alert_type: 'CAMERA_ONLINE', severity: 'LOW', enabled: true, email_enabled: false, socket_enabled: true },
  { alert_type: 'PORT_SCAN', severity: 'CRITICAL', enabled: true, email_enabled: true, socket_enabled: true },
  { alert_type: 'UNAUTHORIZED_ACCESS', severity: 'HIGH', enabled: true, email_enabled: true, socket_enabled: true },
  { alert_type: 'SYSTEM', severity: 'MEDIUM', enabled: true, email_enabled: false, socket_enabled: true }
];

const ensureDefaultConfigs = async () => {
  for (const config of DEFAULT_ALERT_CONFIGS) {
    await AlertConfig.findOrCreate({
      where: { alert_type: config.alert_type },
      defaults: config
    });
  }
};

// GET /api/alerts
router.get('/', authenticate, async (req, res) => {
  try {
    const { limit = 50, type, severity } = req.query;
    const where = {};
    if (type) where.type = type;
    if (severity) where.severity = severity;

    const alerts = await Alert.findAll({
      where,
      order: [['sent_at', 'DESC']],
      limit: parseInt(limit, 10)
    });
    res.json(alerts);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET /api/alerts/config
router.get('/config', authenticate, requireRole('operator'), async (req, res) => {
  try {
    await ensureDefaultConfigs();
    const configs = await AlertConfig.findAll({ order: [['alert_type', 'ASC']] });
    res.json(configs);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// PUT /api/alerts/config/:type
router.put('/config/:type', authenticate, requireRole('admin'), async (req, res) => {
  try {
    await ensureDefaultConfigs();
    const { enabled, severity, email_enabled, socket_enabled } = req.body;
    const config = await AlertConfig.findOne({ where: { alert_type: req.params.type } });
    if (!config) return res.status(404).json({ error: 'Alert config not found' });

    await config.update({ enabled, severity, email_enabled, socket_enabled });
    res.json(config);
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
