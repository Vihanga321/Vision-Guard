const { User } = require('../models');
const { verifyAccessToken } = require('../utils/token');

const authenticate = async (req, res, next) => {
  try {
    const header = req.headers.authorization || '';
    const [scheme, token] = header.split(' ');

    if (scheme !== 'Bearer' || !token) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const payload = verifyAccessToken(token);
    const user = await User.findByPk(payload.id, {
      attributes: ['id', 'name', 'email', 'role', 'is_active', 'token_version']
    });

    if (
      !user ||
      !user.is_active ||
      user.token_version !== payload.tokenVersion
    ) {
      return res.status(401).json({ error: 'Invalid or inactive session' });
    }

    req.user = user;
    req.auth = payload;
    next();
  } catch (error) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
};

const roleRank = {
  viewer: 1,
  operator: 2,
  admin: 3
};

const requireRole = (minimumRole) => (req, res, next) => {
  const userRole = req.user?.role;
  if (!userRole || roleRank[userRole] < roleRank[minimumRole]) {
    return res.status(403).json({ error: 'Insufficient permissions' });
  }
  next();
};

module.exports = { authenticate, requireRole };
