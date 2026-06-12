const getClientIp = (req) => {
  const trustProxy = process.env.TRUST_PROXY === 'true';
  const forwarded = trustProxy ? req.headers['x-forwarded-for'] : null;
  const rawIp =
    (typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : null) ||
    req.socket.remoteAddress ||
    '0.0.0.0';

  return rawIp === '::1' ? '127.0.0.1' : rawIp.replace('::ffff:', '');
};

module.exports = { getClientIp };
