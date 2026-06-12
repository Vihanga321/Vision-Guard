const net = require('net');
const router = require('express').Router();
const { Camera, CameraLog } = require('../models');
const { authenticate, requireRole } = require('../middleware/auth');
const { ipWhitelist } = require('../middleware/security');

const validateCameraPayload = ({ name, ip_address }) => {
  if (!name || !ip_address) return 'Name and IP address are required';
  if (!net.isIP(ip_address)) return 'Invalid IP address';
  return null;
};

// GET /api/cameras
router.get('/', authenticate, async (req, res) => {
  try {
    const cameras = await Camera.findAll({ order: [['name', 'ASC']] });
    res.json(cameras);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET /api/cameras/:id/logs
router.get('/:id/logs', authenticate, async (req, res) => {
  try {
    const logs = await CameraLog.findAll({
      where: { camera_id: req.params.id },
      order: [['timestamp', 'DESC']],
      limit: 100
    });
    res.json(logs);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// POST /api/cameras
router.post('/', authenticate, requireRole('operator'), ipWhitelist, async (req, res) => {
  try {
    const error = validateCameraPayload(req.body);
    if (error) return res.status(400).json({ error });

    const { name, ip_address, location } = req.body;
    const camera = await Camera.create({ name, ip_address, location });
    res.status(201).json(camera);
  } catch (err) {
    if (err.name === 'SequelizeUniqueConstraintError') {
      return res.status(400).json({ error: 'Camera IP address already exists' });
    }
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/cameras/:id
router.put('/:id', authenticate, requireRole('operator'), ipWhitelist, async (req, res) => {
  try {
    if (req.body.ip_address && !net.isIP(req.body.ip_address)) {
      return res.status(400).json({ error: 'Invalid IP address' });
    }

    const camera = await Camera.findByPk(req.params.id);
    if (!camera) return res.status(404).json({ error: 'Camera not found' });

    await camera.update(req.body);
    res.json(camera);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// DELETE /api/cameras/:id
router.delete('/:id', authenticate, requireRole('admin'), ipWhitelist, async (req, res) => {
  try {
    const camera = await Camera.findByPk(req.params.id);
    if (!camera) return res.status(404).json({ error: 'Camera not found' });

    await camera.destroy();
    res.json({ message: 'Camera deleted' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
