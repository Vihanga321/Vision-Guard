// src/services/cameraMonitor.js
const cron = require('node-cron');
const ping = require('ping');
const { Camera, CameraLog } = require('../models');
const { sendAlert } = require('./alertService');

// Track previous status to avoid duplicate alerts
const previousStatus = {};

// ─── Ping a single camera ─────────────────────────────────────────────────────
const pingCamera = async (camera) => {
  try {
    const result = await ping.promise.probe(camera.ip_address, {
      timeout: 3,
      extra: ['-n', '1']   // Windows: -n | Linux/Mac: -c
    });
    return result.alive;
  } catch {
    return false;
  }
};

// ─── Check all cameras ────────────────────────────────────────────────────────
const checkAllCameras = async () => {
  try {
    const cameras = await Camera.findAll({ where: { } });
    for (const camera of cameras) {
      const isAlive = await pingCamera(camera);
      const newStatus = isAlive ? 'ONLINE' : 'OFFLINE';
      const oldStatus = previousStatus[camera.id];

      // Update camera record
      await camera.update({ status: newStatus, last_checked: new Date() });

      // Log every check
      await CameraLog.create({ camera_id: camera.id, status: newStatus });

      // Only alert when status CHANGES to OFFLINE
      if (newStatus === 'OFFLINE' && oldStatus !== 'OFFLINE') {
        await sendAlert({
          type: 'CAMERA_OFFLINE',
          message: `Camera "${camera.name}" (${camera.ip_address}) went OFFLINE at ${new Date().toISOString()}`,
          severity: 'HIGH',
          camera_id: camera.id
        });
      }

      // Alert when camera comes back ONLINE
      if (newStatus === 'ONLINE' && oldStatus === 'OFFLINE') {
        await sendAlert({
          type: 'CAMERA_OFFLINE',  // reuse type, message clarifies recovery
          message: `Camera "${camera.name}" (${camera.ip_address}) is back ONLINE`,
          severity: 'LOW',
          camera_id: camera.id
        });
      }

      previousStatus[camera.id] = newStatus;
    }
  } catch (error) {
    console.error('❌ Camera monitor error:', error.message);
  }
};

// ─── Start the monitor (runs every 5 seconds) ─────────────────────────────────
const startCameraMonitor = () => {
  console.log('📷 Camera monitor started (checking every 5 seconds)...');
  // Run immediately on startup
  checkAllCameras();
  // Then every 5 seconds
  cron.schedule('*/5 * * * * *', checkAllCameras);
};

module.exports = { startCameraMonitor };
