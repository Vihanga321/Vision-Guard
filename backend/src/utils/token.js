const jwt = require('jsonwebtoken');

const tokenOptions = {
  expiresIn: process.env.JWT_EXPIRES_IN || '8h',
  issuer: process.env.JWT_ISSUER || 'vision-guard-api',
  audience: process.env.JWT_AUDIENCE || 'vision-guard-dashboard'
};

const signAccessToken = (user) => jwt.sign(
  {
    id: user.id,
    email: user.email,
    role: user.role,
    tokenVersion: user.token_version
  },
  process.env.JWT_SECRET,
  tokenOptions
);

const verifyAccessToken = (token) => jwt.verify(token, process.env.JWT_SECRET, {
  issuer: tokenOptions.issuer,
  audience: tokenOptions.audience
});

module.exports = { signAccessToken, verifyAccessToken };
