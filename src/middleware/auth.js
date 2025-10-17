function authMiddleware(req, res, next) {
  const expectedToken = process.env.API_TOKEN;

  if (!expectedToken) {
    req.user = { type: 'anonymous' };
    return next();
  }

  const authHeader = req.header('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized', message: 'Missing bearer token' });
  }

  const providedToken = authHeader.slice('Bearer '.length).trim();
  if (providedToken !== expectedToken) {
    return res.status(401).json({ error: 'Unauthorized', message: 'Invalid API token' });
  }

  req.user = { type: 'api_key', token: providedToken };
  return next();
}

module.exports = {
  authMiddleware,
};
