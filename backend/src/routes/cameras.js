const net = require('net');
const router = require('express').Router();
const { Camera, CameraLog } = require('../models');
const { authenticate, requireRole } = require('../middleware/auth');
const { ipWhitelist } = require('../middleware/security');
const { writeAudit } = require('../services/auditService');
const { cleanText, parseLimit } = require('../utils/validation');

const parseCameraPayload = (body, partial = false) => {
  const payload = {};

  if (!partial || body.name !== undefined) payload.name = cleanText(body.name, 120);
  if (!partial || body.ip_address !== undefined) payload.ip_address = cleanText(body.ip_address, 45);
  if (!partial || body.location !== undefined) payload.location = cleanText(body.location, 180) || null;
  if (body.is_active !== undefined) payload.is_active = body.is_active;

  if (!partial && (!payload.name || !payload.ip_address)) {
    return { error: 'Name and IP address are required' };
  }
  if (payload.name !== undefined && !payload.name) return { error: 'Camera name cannot be empty' };
  if (payload.ip_address !== undefined && !net.isIP(payload.ip_address)) {
    return { error: 'Invalid IP address' };
  }
  if (payload.is_active !== undefined && typeof payload.is_active !== 'boolean') {
    return { error: 'is_active must be boolean' };
  }

  return { payload };
};

router.get('/', authenticate, async (req, res) => {
  try {
    const cameras = await Camera.findAll({ order: [['name', 'ASC']] });
    res.json(cameras);
  } catch (err) {
    res.status(500).json({ error: 'Unable to load cameras' });
  }
});

router.get('/:id/logs', authenticate, async (req, res) => {
  try {
    const limit = parseLimit(req.query.limit, 100, 500);
    const logs = await CameraLog.findAll({
      where: { camera_id: req.params.id },
      order: [['timestamp', 'DESC']],
      limit
    });
    res.json(logs);
  } catch (err) {
    res.status(500).json({ error: 'Unable to load camera logs' });
  }
});

router.post('/', authenticate, requireRole('operator'), ipWhitelist, async (req, res) => {
  try {
    const parsed = parseCameraPayload(req.body);
    if (parsed.error) return res.status(400).json({ error: parsed.error });

    const camera = await Camera.create(parsed.payload);
    await writeAudit({
      req,
      action: 'CAMERA_CREATE',
      resourceType: 'CAMERA',
      resourceId: camera.id,
      details: { name: camera.name, ip_address: camera.ip_address }
    });
    res.status(201).json(camera);
  } catch (err) {
    if (err.name === 'SequelizeUniqueConstraintError') {
      return res.status(409).json({ error: 'Camera IP address already exists' });
    }
    res.status(500).json({ error: 'Unable to create camera' });
  }
});

router.put('/:id', authenticate, requireRole('operator'), ipWhitelist, async (req, res) => {
  try {
    const parsed = parseCameraPayload(req.body, true);
    if (parsed.error) return res.status(400).json({ error: parsed.error });

    const camera = await Camera.findByPk(req.params.id);
    if (!camera) return res.status(404).json({ error: 'Camera not found' });

    await camera.update(parsed.payload);
    await writeAudit({
      req,
      action: 'CAMERA_UPDATE',
      resourceType: 'CAMERA',
      resourceId: camera.id,
      details: { changedFields: Object.keys(parsed.payload), name: camera.name }
    });
    res.json(camera);
  } catch (err) {
    if (err.name === 'SequelizeUniqueConstraintError') {
      return res.status(409).json({ error: 'Camera IP address already exists' });
    }
    res.status(500).json({ error: 'Unable to update camera' });
  }
});

router.delete('/:id', authenticate, requireRole('admin'), ipWhitelist, async (req, res) => {
  try {
    const camera = await Camera.findByPk(req.params.id);
    if (!camera) return res.status(404).json({ error: 'Camera not found' });

    const details = { name: camera.name, ip_address: camera.ip_address };
    const cameraId = camera.id;
    await camera.destroy();

    await writeAudit({
      req,
      action: 'CAMERA_DELETE',
      resourceType: 'CAMERA',
      resourceId: cameraId,
      details
    });
    res.json({ message: 'Camera deleted' });
  } catch (err) {
    res.status(500).json({ error: 'Unable to delete camera' });
  }
});

module.exports = router;
