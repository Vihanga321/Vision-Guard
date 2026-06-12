const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PASSWORD_PATTERN = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,72}$/;
const ROLES = new Set(['admin', 'operator', 'viewer']);
const SEVERITIES = new Set(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']);

const cleanText = (value, maxLength) => {
  if (typeof value !== 'string') return '';
  return value.trim().replace(/[\u0000-\u001f\u007f]/g, '').slice(0, maxLength);
};

const normalizeEmail = (value) => cleanText(value, 150).toLowerCase();

const validateEmail = (email) => EMAIL_PATTERN.test(email);

const validatePassword = (password) => PASSWORD_PATTERN.test(password || '');

const passwordRequirement =
  'Password must be 8-72 characters and include uppercase, lowercase, number, and symbol';

const validateRole = (role) => ROLES.has(role);

const validateSeverity = (severity) => SEVERITIES.has(severity);

const parseLimit = (value, defaultValue, maxValue) => {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isInteger(parsed) || parsed < 1) return defaultValue;
  return Math.min(parsed, maxValue);
};

module.exports = {
  cleanText,
  normalizeEmail,
  validateEmail,
  validatePassword,
  passwordRequirement,
  validateRole,
  validateSeverity,
  parseLimit
};
