const cron = require('node-cron');
const ping = require('ping');
const { Camera, CameraLog } = require('../models');
const { sendAlert } = require('./alertService');

const previousStatus = {};

const pingCamera = async (camera) => {
  try {
    const result = await ping.promise.probe(camera.ip_address, {
      timeout: 3,
      extra: process.platform === 'win32' ? ['-n', '1'] : ['-c', '1']
    });
    return result.alive;
  } catch {
    return false;
  }
};

const checkAllCameras = async () => {
  try {
    const cameras = await Camera.findAll({ where: { is_active: true } });

    for (const camera of cameras) {
      const isAlive = await pingCamera(camera);
      const newStatus = isAlive ? 'ONLINE' : 'OFFLINE';
      const oldStatus = previousStatus[camera.id] || camera.status;

      await camera.update({ status: newStatus, last_checked: new Date() });
      await CameraLog.create({ camera_id: camera.id, status: newStatus });

      if (newStatus === 'OFFLINE' && oldStatus !== 'OFFLINE') {
        await sendAlert({
          type: 'CAMERA_OFFLINE',
          message: `Camera "${camera.name}" (${camera.ip_address}) went offline.`,
          severity: 'HIGH',
          camera_id: camera.id
        });
      }

      if (newStatus === 'ONLINE' && oldStatus === 'OFFLINE') {
        await sendAlert({
          type: 'CAMERA_ONLINE',
          message: `Camera "${camera.name}" (${camera.ip_address}) is back online.`,
          severity: 'LOW',
          camera_id: camera.id
        });
      }

      previousStatus[camera.id] = newStatus;
    }
  } catch (error) {
    console.error('Camera monitor error:', error.message);
  }
};

const startCameraMonitor = () => {
  console.log('Camera monitor started. Checking every 5 seconds.');
  checkAllCameras();
  cron.schedule('*/5 * * * * *', checkAllCameras);
};

module.exports = { startCameraMonitor, checkAllCameras };
