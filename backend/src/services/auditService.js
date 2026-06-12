const { AuditLog } = require('../models');
const { getClientIp } = require('../utils/request');

const safeDetails = (details) => {
  if (!details) return null;

  const sanitized = { ...details };
  delete sanitized.password;
  delete sanitized.password_hash;
  delete sanitized.token;

  return JSON.stringify(sanitized).slice(0, 4000);
};

const writeAudit = async ({
  req,
  userId = req?.user?.id || null,
  action,
  resourceType,
  resourceId = null,
  outcome = 'SUCCESS',
  details = null
}) => {
  try {
    return await AuditLog.create({
      user_id: userId,
      action,
      resource_type: resourceType,
      resource_id: resourceId === null ? null : String(resourceId),
      outcome,
      ip_address: req ? getClientIp(req) : 'SYSTEM',
      details: safeDetails(details)
    });
  } catch (error) {
    console.error('Audit log error:', error.message);
    return null;
  }
};

module.exports = { writeAudit };
