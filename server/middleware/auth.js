'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { getDb } = require('../db');

const WEAK_JWT_SECRETS = new Set([
  '',
  'dev_secret_change_me',
  'doi_thanh_chuoi_bi_mat_dai_toi_thieu_32_ky_tu',
  'change_me',
  'secret',
  'jwt_secret'
]);

const ROOT = path.join(__dirname, '..', '..');
const PRIVATE_DIR = path.join(ROOT, 'var');
const JWT_FILE = path.join(PRIVATE_DIR, 'jwt.secret');

let cachedSecret = null;

function isStrongSecret(secret) {
  const s = String(secret || '').trim();
  return !!(s && s.length >= 32 && !WEAK_JWT_SECRETS.has(s));
}

/**
 * Prefer JWT_SECRET from env. If unset/declined, use a random secret
 * persisted under var/ (not web-served). Never falls back to a public constant.
 */
function ensureJwtSecret() {
  if (cachedSecret) return cachedSecret;

  const fromEnv = String(process.env.JWT_SECRET || '').trim();
  if (isStrongSecret(fromEnv)) {
    cachedSecret = fromEnv;
    return cachedSecret;
  }

  fs.mkdirSync(PRIVATE_DIR, { recursive: true });
  if (fs.existsSync(JWT_FILE)) {
    const fromFile = fs.readFileSync(JWT_FILE, 'utf8').trim();
    if (isStrongSecret(fromFile)) {
      cachedSecret = fromFile;
      return cachedSecret;
    }
  }

  const generated = crypto.randomBytes(48).toString('base64url');
  fs.writeFileSync(JWT_FILE, generated, { encoding: 'utf8', mode: 0o600 });
  cachedSecret = generated;
  return cachedSecret;
}

function getJwtSecret() {
  return ensureJwtSecret();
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
  ensureJwtSecret,
  assertJwtSecret: ensureJwtSecret,
  signToken,
  authRequired,
  adminRequired,
  optionalAuth,
  publicUser,
  getJwtSecret
};
