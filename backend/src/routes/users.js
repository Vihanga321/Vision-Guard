const router = require('express').Router();
const bcrypt = require('bcryptjs');
const { User } = require('../models');
const { authenticate, requireRole } = require('../middleware/auth');
const { writeAudit } = require('../services/auditService');
const {
  cleanText,
  normalizeEmail,
  validateEmail,
  validatePassword,
  passwordRequirement,
  validateRole
} = require('../utils/validation');

router.use(authenticate, requireRole('admin'));

const isLastActiveAdmin = async (user) => {
  if (user.role !== 'admin' || !user.is_active) return false;
  return (await User.count({ where: { role: 'admin', is_active: true } })) <= 1;
};

router.get('/', async (req, res) => {
  try {
    const users = await User.findAll({
      attributes: [
        'id',
        'name',
        'email',
        'role',
        'is_active',
        'failed_login_attempts',
        'locked_until',
        'last_login_at',
        'createdAt',
        'updatedAt'
      ],
      order: [['name', 'ASC']]
    });
    res.json(users);
  } catch (err) {
    res.status(500).json({ error: 'Unable to load users' });
  }
});

router.post('/', async (req, res) => {
  const name = cleanText(req.body.name, 100);
  const email = normalizeEmail(req.body.email);
  const password = req.body.password;
  const role = req.body.role || 'viewer';
  const isActive = req.body.is_active !== false;

  try {
    if (!name || !validateEmail(email) || !validateRole(role)) {
      return res.status(400).json({ error: 'Valid name, email, and role are required' });
    }
    if (!validatePassword(password)) {
      return res.status(400).json({ error: passwordRequirement });
    }

    const password_hash = await bcrypt.hash(password, 12);
    const user = await User.create({
      name,
      email,
      password_hash,
      role,
      is_active: isActive,
      password_changed_at: new Date()
    });

    await writeAudit({
      req,
      action: 'USER_CREATE',
      resourceType: 'USER',
      resourceId: user.id,
      details: { email, role, is_active: isActive }
    });

    res.status(201).json({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      is_active: user.is_active
    });
  } catch (err) {
    if (err.name === 'SequelizeUniqueConstraintError') {
      return res.status(400).json({ error: 'Email already exists' });
    }
    res.status(500).json({ error: 'Unable to create user' });
  }
});

router.put('/:id', async (req, res) => {
  try {
    const user = await User.findByPk(req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found' });

    const updates = {};
    let invalidateTokens = false;

    if (req.body.name !== undefined) {
      const name = cleanText(req.body.name, 100);
      if (!name) return res.status(400).json({ error: 'Name cannot be empty' });
      updates.name = name;
    }

    if (req.body.email !== undefined) {
      const email = normalizeEmail(req.body.email);
      if (!validateEmail(email)) return res.status(400).json({ error: 'Invalid email' });
      updates.email = email;
    }

    if (req.body.password !== undefined) {
      if (!validatePassword(req.body.password)) {
        return res.status(400).json({ error: passwordRequirement });
      }
      updates.password_hash = await bcrypt.hash(req.body.password, 12);
      updates.password_changed_at = new Date();
      invalidateTokens = true;
    }

    if (req.body.role !== undefined) {
      if (!validateRole(req.body.role)) return res.status(400).json({ error: 'Invalid role' });
      if (user.id === req.user.id && req.body.role !== 'admin') {
        return res.status(400).json({ error: 'You cannot demote your own account' });
      }
      if (req.body.role !== 'admin' && await isLastActiveAdmin(user)) {
        return res.status(400).json({ error: 'At least one active admin is required' });
      }
      updates.role = req.body.role;
      invalidateTokens = invalidateTokens || req.body.role !== user.role;
    }

    if (req.body.is_active !== undefined) {
      if (typeof req.body.is_active !== 'boolean') {
        return res.status(400).json({ error: 'is_active must be boolean' });
      }
      if (user.id === req.user.id && !req.body.is_active) {
        return res.status(400).json({ error: 'You cannot deactivate your own account' });
      }
      if (!req.body.is_active && await isLastActiveAdmin(user)) {
        return res.status(400).json({ error: 'At least one active admin is required' });
      }
      updates.is_active = req.body.is_active;
      invalidateTokens = invalidateTokens || req.body.is_active !== user.is_active;
    }

    if (req.body.unlock === true) {
      updates.failed_login_attempts = 0;
      updates.locked_until = null;
    }

    if (invalidateTokens) updates.token_version = user.token_version + 1;

    await user.update(updates);
    await writeAudit({
      req,
      action: 'USER_UPDATE',
      resourceType: 'USER',
      resourceId: user.id,
      details: {
        changedFields: Object.keys(updates).filter((field) => !field.includes('password_hash')),
        targetEmail: user.email
      }
    });

    res.json({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      is_active: user.is_active,
      locked_until: user.locked_until
    });
  } catch (err) {
    if (err.name === 'SequelizeUniqueConstraintError') {
      return res.status(400).json({ error: 'Email already exists' });
    }
    res.status(500).json({ error: 'Unable to update user' });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    if (Number(req.params.id) === req.user.id) {
      return res.status(400).json({ error: 'You cannot delete your own account' });
    }

    const user = await User.findByPk(req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found' });
    if (await isLastActiveAdmin(user)) {
      return res.status(400).json({ error: 'At least one active admin is required' });
    }

    const targetEmail = user.email;
    const targetId = user.id;
    await user.destroy();

    await writeAudit({
      req,
      action: 'USER_DELETE',
      resourceType: 'USER',
      resourceId: targetId,
      details: { targetEmail }
    });

    res.json({ message: 'User deleted' });
  } catch (err) {
    res.status(500).json({ error: 'Unable to delete user' });
  }
});

module.exports = router;
