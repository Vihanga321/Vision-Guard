const nodemailer = require('nodemailer');
const { Alert, AlertConfig } = require('../models');

let io;

const escapeHtml = (value) => String(value)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#039;');

const setSocketIO = (socketInstance) => {
  io = socketInstance;
};

const transporter = nodemailer.createTransport({
  host: process.env.EMAIL_HOST,
  port: parseInt(process.env.EMAIL_PORT, 10) || 587,
  secure: false,
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS
  }
});

const sendAlert = async ({ type, message, severity = 'HIGH', camera_id = null }) => {
  try {
    const config = await AlertConfig.findOne({ where: { alert_type: type } });
    if (config && !config.enabled) return null;

    const finalSeverity = config?.severity || severity;
    const alert = await Alert.create({ type, message, severity: finalSeverity, camera_id });

    if (io && config?.socket_enabled !== false) {
      io.emit('new_alert', {
        id: alert.id,
        type,
        message,
        severity: finalSeverity,
        camera_id,
        sent_at: alert.sent_at
      });
    }

    if (config?.email_enabled !== false && process.env.EMAIL_USER && process.env.ALERT_RECIPIENT) {
      const safeType = escapeHtml(type);
      const safeSeverity = escapeHtml(finalSeverity);
      const safeMessage = escapeHtml(message);
      const safeCameraId = camera_id ? escapeHtml(camera_id) : null;

      await transporter.sendMail({
        from: `"CCTV Monitor" <${process.env.EMAIL_USER}>`,
        to: process.env.ALERT_RECIPIENT,
        subject: `[${finalSeverity}] CCTV Alert: ${type}`,
        html: `
          <div style="font-family:sans-serif;max-width:600px">
            <h2>Smart CCTV Alert</h2>
            <table style="width:100%;border-collapse:collapse">
              <tr><td style="padding:8px;font-weight:bold">Type</td><td>${safeType}</td></tr>
              <tr><td style="padding:8px;font-weight:bold">Severity</td><td>${safeSeverity}</td></tr>
              <tr><td style="padding:8px;font-weight:bold">Message</td><td>${safeMessage}</td></tr>
              <tr><td style="padding:8px;font-weight:bold">Time</td><td>${new Date().toISOString()}</td></tr>
              ${safeCameraId ? `<tr><td style="padding:8px;font-weight:bold">Camera ID</td><td>${safeCameraId}</td></tr>` : ''}
            </table>
            <p style="color:#6b7280;font-size:12px">Sent by Smart CCTV Monitoring System</p>
          </div>
        `
      });
    }

    console.log(`Alert sent: [${finalSeverity}] ${type} - ${message}`);
    return alert;
  } catch (error) {
    console.error('Alert service error:', error.message);
    return null;
  }
};

module.exports = { sendAlert, setSocketIO };
