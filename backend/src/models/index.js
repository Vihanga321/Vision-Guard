const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const User = sequelize.define('User', {
  id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
  name: { type: DataTypes.STRING(100), allowNull: false },
  email: { type: DataTypes.STRING(150), allowNull: false, unique: true, validate: { isEmail: true } },
  password_hash: { type: DataTypes.STRING, allowNull: false },
  role: { type: DataTypes.ENUM('admin', 'operator', 'viewer'), allowNull: false, defaultValue: 'viewer' },
  is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  failed_login_attempts: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
  locked_until: { type: DataTypes.DATE, allowNull: true },
  last_login_at: { type: DataTypes.DATE, allowNull: true },
  password_changed_at: { type: DataTypes.DATE, allowNull: true },
  token_version: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 }
}, {
  tableName: 'users',
  underscored: true
});

const Camera = sequelize.define('Camera', {
  id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
  name: { type: DataTypes.STRING(120), allowNull: false },
  ip_address: { type: DataTypes.STRING(45), allowNull: false, unique: true },
  location: { type: DataTypes.STRING(180), allowNull: true },
  status: { type: DataTypes.ENUM('ONLINE', 'OFFLINE'), allowNull: false, defaultValue: 'OFFLINE' },
  is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  last_checked: { type: DataTypes.DATE, allowNull: true }
}, {
  tableName: 'cameras',
  underscored: true
});

const CameraLog = sequelize.define('CameraLog', {
  id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
  camera_id: { type: DataTypes.INTEGER, allowNull: false },
  status: { type: DataTypes.ENUM('ONLINE', 'OFFLINE'), allowNull: false },
  timestamp: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW }
}, {
  tableName: 'camera_logs',
  timestamps: false,
  underscored: true
});

const Alert = sequelize.define('Alert', {
  id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
  camera_id: { type: DataTypes.INTEGER, allowNull: true },
  type: {
    type: DataTypes.ENUM('CAMERA_OFFLINE', 'CAMERA_ONLINE', 'PORT_SCAN', 'UNAUTHORIZED_ACCESS', 'SYSTEM'),
    allowNull: false
  },
  severity: { type: DataTypes.ENUM('LOW', 'MEDIUM', 'HIGH', 'CRITICAL'), allowNull: false, defaultValue: 'HIGH' },
  message: { type: DataTypes.TEXT, allowNull: false },
  acknowledged: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  sent_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW }
}, {
  tableName: 'alerts',
  timestamps: false,
  underscored: true
});

const NetworkActivity = sequelize.define('NetworkActivity', {
  id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
  event_type: { type: DataTypes.STRING(80), allowNull: false },
  severity: { type: DataTypes.ENUM('LOW', 'MEDIUM', 'HIGH', 'CRITICAL'), allowNull: false, defaultValue: 'MEDIUM' },
  source_ip: { type: DataTypes.STRING(45), allowNull: true },
  details: { type: DataTypes.TEXT, allowNull: true },
  timestamp: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW }
}, {
  tableName: 'network_activity',
  timestamps: false,
  underscored: true
});

const AccessAttempt = sequelize.define('AccessAttempt', {
  id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
  ip_address: { type: DataTypes.STRING(45), allowNull: false },
  endpoint: { type: DataTypes.STRING(255), allowNull: false },
  outcome: { type: DataTypes.ENUM('ALLOWED', 'BLOCKED'), allowNull: false },
  timestamp: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW }
}, {
  tableName: 'access_attempts',
  timestamps: false,
  underscored: true
});

const AlertConfig = sequelize.define('AlertConfig', {
  id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
  alert_type: {
    type: DataTypes.ENUM('CAMERA_OFFLINE', 'CAMERA_ONLINE', 'PORT_SCAN', 'UNAUTHORIZED_ACCESS', 'SYSTEM'),
    allowNull: false,
    unique: true
  },
  enabled: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  severity: { type: DataTypes.ENUM('LOW', 'MEDIUM', 'HIGH', 'CRITICAL'), allowNull: false, defaultValue: 'HIGH' },
  email_enabled: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  socket_enabled: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true }
}, {
  tableName: 'alert_configs',
  underscored: true
});

const LoginAttempt = sequelize.define('LoginAttempt', {
  id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
  user_id: { type: DataTypes.INTEGER, allowNull: true },
  email: { type: DataTypes.STRING(150), allowNull: false },
  ip_address: { type: DataTypes.STRING(45), allowNull: false },
  success: { type: DataTypes.BOOLEAN, allowNull: false },
  reason: { type: DataTypes.STRING(80), allowNull: false },
  attempted_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW }
}, {
  tableName: 'login_attempts',
  timestamps: false,
  underscored: true,
  indexes: [
    { fields: ['email', 'attempted_at'] },
    { fields: ['ip_address', 'attempted_at'] }
  ]
});

const AuditLog = sequelize.define('AuditLog', {
  id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
  user_id: { type: DataTypes.INTEGER, allowNull: true },
  action: { type: DataTypes.STRING(80), allowNull: false },
  resource_type: { type: DataTypes.STRING(80), allowNull: false },
  resource_id: { type: DataTypes.STRING(80), allowNull: true },
  outcome: { type: DataTypes.ENUM('SUCCESS', 'FAILURE'), allowNull: false },
  ip_address: { type: DataTypes.STRING(45), allowNull: false },
  details: { type: DataTypes.TEXT, allowNull: true },
  performed_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW }
}, {
  tableName: 'audit_logs',
  timestamps: false,
  underscored: true,
  indexes: [
    { fields: ['user_id', 'performed_at'] },
    { fields: ['action', 'performed_at'] }
  ]
});

Camera.hasMany(CameraLog, { foreignKey: 'camera_id', onDelete: 'CASCADE' });
CameraLog.belongsTo(Camera, { foreignKey: 'camera_id' });

Camera.hasMany(Alert, { foreignKey: 'camera_id', onDelete: 'SET NULL' });
Alert.belongsTo(Camera, { foreignKey: 'camera_id' });

User.hasMany(LoginAttempt, { foreignKey: 'user_id', onDelete: 'SET NULL' });
LoginAttempt.belongsTo(User, { foreignKey: 'user_id' });

User.hasMany(AuditLog, { foreignKey: 'user_id', onDelete: 'SET NULL' });
AuditLog.belongsTo(User, { foreignKey: 'user_id' });

module.exports = {
  sequelize,
  User,
  Camera,
  CameraLog,
  Alert,
  NetworkActivity,
  AccessAttempt,
  AlertConfig,
  LoginAttempt,
  AuditLog
};
