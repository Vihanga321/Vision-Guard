const router = require('express').Router();
const { Alert, AlertConfig } = require('../models');
const { authenticate, requireRole } = require('../middleware/auth');
const { writeAudit } = require('../services/auditService');
const { parseLimit, validateSeverity } = require('../utils/validation');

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
    const { type, severity } = req.query;
    const where = {};
    if (type) where.type = type;
    if (severity) {
      if (!validateSeverity(severity)) return res.status(400).json({ error: 'Invalid severity' });
      where.severity = severity;
    }

    const alerts = await Alert.findAll({
      where,
      order: [['sent_at', 'DESC']],
      limit: parseLimit(req.query.limit, 50, 200)
    });
    res.json(alerts);
  } catch (err) { res.status(500).json({ error: 'Unable to load alerts' }); }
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
    const config = await AlertConfig.findOne({ where: { alert_type: req.params.type } });
    if (!config) return res.status(404).json({ error: 'Alert config not found' });

    const updates = {};
    for (const field of ['enabled', 'email_enabled', 'socket_enabled']) {
      if (req.body[field] !== undefined) {
        if (typeof req.body[field] !== 'boolean') {
          return res.status(400).json({ error: `${field} must be boolean` });
        }
        updates[field] = req.body[field];
      }
    }
    if (req.body.severity !== undefined) {
      if (!validateSeverity(req.body.severity)) {
        return res.status(400).json({ error: 'Invalid severity' });
      }
      updates.severity = req.body.severity;
    }

    await config.update(updates);
    await writeAudit({
      req,
      action: 'ALERT_CONFIG_UPDATE',
      resourceType: 'ALERT_CONFIG',
      resourceId: config.alert_type,
      details: { changedFields: Object.keys(updates) }
    });
    res.json(config);
  } catch (err) { res.status(500).json({ error: 'Unable to update alert config' }); }
});

// PUT /api/alerts/:id/acknowledge
router.put('/:id/acknowledge', authenticate, requireRole('operator'), async (req, res) => {
  try {
    const alert = await Alert.findByPk(req.params.id);
    if (!alert) return res.status(404).json({ error: 'Alert not found' });
    await alert.update({ acknowledged: true });
    await writeAudit({
      req,
      action: 'ALERT_ACKNOWLEDGE',
      resourceType: 'ALERT',
      resourceId: alert.id
    });
    res.json({ message: 'Alert acknowledged' });
  } catch (err) { res.status(500).json({ error: 'Unable to acknowledge alert' }); }
});

module.exports = router;
