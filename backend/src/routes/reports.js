// src/routes/reports.js
const router = require('express').Router();
const PDFDocument = require('pdfkit');
const { Parser } = require('json2csv');
const { Alert, CameraLog, AccessAttempt, Camera } = require('../models');
const { authenticate, requireRole } = require('../middleware/auth');
const { writeAudit } = require('../services/auditService');
const { Op } = require('sequelize');

// Helper: get date range from query params (default: last 30 days)
const getDateRange = (req) => {
  const to   = req.query.to   ? new Date(req.query.to)   : new Date();
  const from = req.query.from ? new Date(req.query.from) : new Date(Date.now() - 30 * 86400000);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to) {
    throw new Error('INVALID_DATE_RANGE');
  }
  return { from, to };
};

// GET /api/reports/export?format=csv&from=2024-01-01&to=2024-01-31
router.get('/export', authenticate, requireRole('operator'), async (req, res) => {
  try {
    const { format = 'csv' } = req.query;
    if (!['csv', 'pdf'].includes(format)) {
      return res.status(400).json({ error: 'Invalid format. Use csv or pdf' });
    }
    const { from, to } = getDateRange(req);

    const alerts = await Alert.findAll({
      where: { sent_at: { [Op.between]: [from, to] } },
      order: [['sent_at', 'DESC']]
    });

    const rows = alerts.map(a => ({
      id: a.id,
      type: a.type,
      severity: a.severity,
      message: a.message,
      camera_id: a.camera_id || 'N/A',
      acknowledged: a.acknowledged ? 'Yes' : 'No',
      timestamp: a.sent_at
    }));

    if (format === 'csv') {
      const parser = new Parser();
      const csv = parser.parse(rows);
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="alerts_report_${Date.now()}.csv"`);
      await writeAudit({
        req,
        action: 'REPORT_EXPORT',
        resourceType: 'REPORT',
        resourceId: 'alerts-csv',
        details: { from, to, rowCount: rows.length }
      });
      return res.send(csv);
    }

    if (format === 'pdf') {
      const doc = new PDFDocument({ margin: 40 });
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="alerts_report_${Date.now()}.pdf"`);
      doc.pipe(res);
      await writeAudit({
        req,
        action: 'REPORT_EXPORT',
        resourceType: 'REPORT',
        resourceId: 'alerts-pdf',
        details: { from, to, rowCount: rows.length }
      });

      // Header
      doc.fontSize(18).font('Helvetica-Bold').text('Smart CCTV Monitoring System', { align: 'center' });
      doc.fontSize(12).font('Helvetica').text('Alerts Report', { align: 'center' });
      doc.text(`Period: ${from.toDateString()} — ${to.toDateString()}`, { align: 'center' });
      doc.text(`Generated: ${new Date().toISOString()}`, { align: 'center' });
      doc.moveDown(2);

      // Summary
      doc.fontSize(13).font('Helvetica-Bold').text('Summary');
      doc.fontSize(11).font('Helvetica');
      doc.text(`Total Alerts: ${rows.length}`);
      doc.text(`Critical: ${rows.filter(r => r.severity === 'CRITICAL').length}`);
      doc.text(`High: ${rows.filter(r => r.severity === 'HIGH').length}`);
      doc.moveDown();

      // Table
      doc.fontSize(13).font('Helvetica-Bold').text('Alert Details');
      doc.moveDown(0.5);
      rows.forEach((row, i) => {
        doc.fontSize(10).font('Helvetica-Bold').text(`${i + 1}. [${row.severity}] ${row.type}`);
        doc.fontSize(9).font('Helvetica').text(`   ${row.message}`);
        doc.text(`   Time: ${row.timestamp} | Camera: ${row.camera_id}`);
        doc.moveDown(0.3);
      });

      doc.end();
      return;
    }

  } catch (err) {
    if (err.message === 'INVALID_DATE_RANGE') {
      return res.status(400).json({ error: 'Invalid date range' });
    }
    res.status(500).json({ error: 'Unable to export report' });
  }
});

// GET /api/reports/summary — dashboard stats
router.get('/summary', authenticate, async (req, res) => {
  try {
    const { from, to } = getDateRange(req);
    const dateWhere = { [Op.between]: [from, to] };

    const [totalAlerts, criticalAlerts, totalCameras, offlineCameras] = await Promise.all([
      Alert.count({ where: { sent_at: dateWhere } }),
      Alert.count({ where: { sent_at: dateWhere, severity: 'CRITICAL' } }),
      Camera.count(),
      Camera.count({ where: { status: 'OFFLINE' } })
    ]);

    res.json({ totalAlerts, criticalAlerts, totalCameras, offlineCameras, period: { from, to } });
  } catch (err) {
    if (err.message === 'INVALID_DATE_RANGE') {
      return res.status(400).json({ error: 'Invalid date range' });
    }
    res.status(500).json({ error: 'Unable to load report summary' });
  }
});

module.exports = router;
