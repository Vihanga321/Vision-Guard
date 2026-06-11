// src/services/alertService.js
const nodemailer = require('nodemailer');
const { Alert } = require('../models');

let io; // Socket.io instance, injected at startup

// ─── Inject socket.io instance ────────────────────────────────────────────────
const setSocketIO = (socketInstance) => {
  io = socketInstance;
};

// ─── Email transporter ────────────────────────────────────────────────────────
const transporter = nodemailer.createTransport({
  host: process.env.EMAIL_HOST,
  port: parseInt(process.env.EMAIL_PORT) || 587,
  secure: false,
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS
  }
});

// ─── Main alert function ──────────────────────────────────────────────────────
const sendAlert = async ({ type, message, severity = 'HIGH', camera_id = null }) => {
  try {
    // 1. Save to database
    const alert = await Alert.create({ type, message, severity, camera_id });

    // 2. Push real-time notification via WebSocket to dashboard
    if (io) {
      io.emit('new_alert', {
        id: alert.id,
        type,
        message,
        severity,
        camera_id,
        timestamp: new Date()
      });
    }

    // 3. Send email notification
    if (process.env.EMAIL_USER && process.env.ALERT_RECIPIENT) {
      const severityEmoji = {
        LOW: 'ℹ️', MEDIUM: '⚠️', HIGH: '🚨', CRITICAL: '🔴'
      }[severity] || '🔔';

      await transporter.sendMail({
        from: `"CCTV Monitor" <${process.env.EMAIL_USER}>`,
        to: process.env.ALERT_RECIPIENT,
        subject: `${severityEmoji} [${severity}] CCTV Alert: ${type}`,
        html: `
          <div style="font-family:sans-serif;max-width:600px">
            <h2 style="color:#dc2626">🔒 Smart CCTV Alert</h2>
            <table style="width:100%;border-collapse:collapse">
              <tr><td style="padding:8px;font-weight:bold">Type</td><td>${type}</td></tr>
              <tr><td style="padding:8px;font-weight:bold">Severity</td><td>${severity}</td></tr>
              <tr><td style="padding:8px;font-weight:bold">Message</td><td>${message}</td></tr>
              <tr><td style="padding:8px;font-weight:bold">Time</td><td>${new Date().toISOString()}</td></tr>
              ${camera_id ? `<tr><td style="padding:8px;font-weight:bold">Camera ID</td><td>${camera_id}</td></tr>` : ''}
            </table>
            <p style="color:#6b7280;font-size:12px">Sent by Smart CCTV Monitoring System</p>
          </div>
        `
      });
    }

    console.log(`🔔 Alert sent: [${severity}] ${type} - ${message}`);
    return alert;
  } catch (error) {
    console.error('❌ Alert service error:', error.message);
  }
};

module.exports = { sendAlert, setSocketIO };
