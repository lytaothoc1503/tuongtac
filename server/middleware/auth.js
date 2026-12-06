'use strict';

const jwt = require('jsonwebtoken');
const { getDb } = require('../db');

function getJwtSecret() {
  return process.env.JWT_SECRET || 'dev_secret_change_me';
}

function signToken(user) {
  return jwt.sign(
    { uid: user.id, username: user.username, is_admin: !!user.is_admin },
    getJwtSecret(),
    { expiresIn: '7d' }
  );
}

function authRequired(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : (req.cookies && req.cookies.token) || '';
  if (!token) {
    return res.status(401).json({ ok: false, error: 'Unauthorized' });
  }
  try {
    const payload = jwt.verify(token, getJwtSecret());
    const user = getDb().prepare('SELECT * FROM users WHERE id = ?').get(payload.uid);
    if (!user) return res.status(401).json({ ok: false, error: 'User not found' });
    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ ok: false, error: 'Invalid token' });
  }
}

function adminRequired(req, res, next) {
  authRequired(req, res, () => {
    if (!req.user || !req.user.is_admin) {
      return res.status(403).json({ ok: false, error: 'Admin only' });
    }
    next();
  });
}

function optionalAuth(req, _res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) return next();
  try {
    const payload = jwt.verify(token, getJwtSecret());
    req.user = getDb().prepare('SELECT * FROM users WHERE id = ?').get(payload.uid) || null;
  } catch (_) {
    req.user = null;
  }
  next();
}

function publicUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    balance: Number(user.balance) || 0,
    monthly_deposit: Number(user.monthly_deposit) || 0,
    api_key: user.api_key,
    affiliate_balance: Number(user.affiliate_balance) || 0,
    two_fa_enabled: !!user.two_fa_enabled,
    is_admin: !!user.is_admin,
    referred_by: user.referred_by,
    created_at: user.created_at
  };
}

module.exports = {
  signToken,
  authRequired,
  adminRequired,
  optionalAuth,
  publicUser,
  getJwtSecret
};
