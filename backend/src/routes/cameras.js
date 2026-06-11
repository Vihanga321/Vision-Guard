// src/routes/cameras.js
const router = require('express').Router();
const { Camera, CameraLog } = require('../models');
const { authenticate, requireRole } = require('../middleware/auth');

// GET /api/cameras — all users can view
router.get('/', authenticate, async (req, res) => {
  try {
    const cameras = await Camera.findAll({ order: [['name', 'ASC']] });
    res.json(cameras);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET /api/cameras/:id/logs — get recent logs for one camera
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

// POST /api/cameras — admin/operator only
router.post('/', authenticate, requireRole('operator'), async (req, res) => {
  try {
    const { name, ip_address, location } = req.body;
    if (!name || !ip_address)
      return res.status(400).json({ error: 'Name and IP address are required' });
    const camera = await Camera.create({ name, ip_address, location });
    res.status(201).json(camera);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// PUT /api/cameras/:id — admin/operator only
router.put('/:id', authenticate, requireRole('operator'), async (req, res) => {
  try {
    const camera = await Camera.findByPk(req.params.id);
    if (!camera) return res.status(404).json({ error: 'Camera not found' });
    await camera.update(req.body);
    res.json(camera);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// DELETE /api/cameras/:id — admin only
router.delete('/:id', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const camera = await Camera.findByPk(req.params.id);
    if (!camera) return res.status(404).json({ error: 'Camera not found' });
    await camera.destroy();
    res.json({ message: 'Camera deleted' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
