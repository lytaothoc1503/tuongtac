'use strict';

const express = require('express');
const bcrypt = require('bcryptjs');
const { getDb, genApiKey } = require('../db');
const { signToken, authRequired, publicUser } = require('../middleware/auth');
const { getTierInfo } = require('../services/pricing');

const router = express.Router();

function clientMeta(req) {
  return {
    ip: req.headers['x-forwarded-for']?.toString().split(',')[0]?.trim() || req.socket.remoteAddress || '',
    ua: req.headers['user-agent'] || ''
  };
}

function logSecurity(userId, event, req, meta = {}) {
  const { ip, ua } = clientMeta(req);
  getDb().prepare(`
    INSERT INTO security_logs (user_id, event, ip, user_agent, meta_json)
    VALUES (?, ?, ?, ?, ?)
  `).run(userId || null, event, ip, ua, JSON.stringify(meta));
}

router.post('/register', (req, res) => {
  try {
    const username = String(req.body.username || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    const ref = String(req.body.ref || req.body.referred_by || '').trim();

    if (!username || username.length < 3) {
      return res.status(400).json({ ok: false, error: 'Tên tài khoản tối thiểu 3 ký tự' });
    }
    if (!email || !email.includes('@')) {
      return res.status(400).json({ ok: false, error: 'Email không hợp lệ' });
    }
    if (!password || password.length < 6) {
      return res.status(400).json({ ok: false, error: 'Mật khẩu tối thiểu 6 ký tự' });
    }

    const d = getDb();
    const exists = d.prepare('SELECT id FROM users WHERE username = ? OR email = ?').get(username, email);
    if (exists) {
      return res.status(409).json({ ok: false, error: 'Username hoặc email đã tồn tại' });
    }

    let referredBy = null;
    if (ref) {
      const refUser = d.prepare('SELECT id FROM users WHERE username = ? COLLATE NOCASE').get(ref);
      if (refUser) referredBy = refUser.id;
    }

    const bonus = Number(process.env.SIGNUP_TRIAL_BONUS || 50000);
    const hash = bcrypt.hashSync(password, 10);
    const apiKey = genApiKey();
    const info = d.prepare(`
      INSERT INTO users (username, email, password_hash, balance, monthly_deposit, api_key, referred_by, is_admin)
      VALUES (?, ?, ?, ?, 0, ?, ?, 0)
    `).run(username, email, hash, bonus, apiKey, referredBy);

    if (bonus > 0) {
      d.prepare(`
        INSERT INTO deposits (user_id, gateway_tx_id, method, amount, bonus, received)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(info.lastInsertRowid, 'SIGNUP_' + info.lastInsertRowid + '_' + Date.now(), 'Thưởng đăng ký', 0, bonus, bonus);
    }

    const user = d.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
    logSecurity(user.id, 'register', req);
    const token = signToken(user);
    const tier = getTierInfo(user.monthly_deposit);
    return res.json({
      ok: true,
      token,
      user: { ...publicUser(user), role: user.is_admin ? 'Quản trị viên' : tier.name }
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ ok: false, error: err.message || 'Register failed' });
  }
});

router.post('/login', (req, res) => {
  try {
    const login = String(req.body.username || req.body.email || '').trim();
    const password = String(req.body.password || '');
    if (!login || !password) {
      return res.status(400).json({ ok: false, error: 'Thiếu tài khoản hoặc mật khẩu' });
    }
    const d = getDb();
    const user = d.prepare(`
      SELECT * FROM users
      WHERE username = ? COLLATE NOCASE OR email = ? COLLATE NOCASE
      LIMIT 1
    `).get(login, login.toLowerCase());

    if (!user || !bcrypt.compareSync(password, user.password_hash)) {
      logSecurity(user ? user.id : null, 'login_failed', req, { login });
      return res.status(401).json({ ok: false, error: 'Sai tài khoản hoặc mật khẩu' });
    }

    logSecurity(user.id, 'login', req);
    const token = signToken(user);
    const tier = getTierInfo(user.monthly_deposit);
    return res.json({
      ok: true,
      token,
      user: { ...publicUser(user), role: user.is_admin ? 'Quản trị viên' : tier.name }
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ ok: false, error: err.message || 'Login failed' });
  }
});

router.get('/me', authRequired, (req, res) => {
  const tier = getTierInfo(req.user.monthly_deposit);
  res.json({
    ok: true,
    user: {
      ...publicUser(req.user),
      role: req.user.is_admin ? 'Quản trị viên' : tier.name,
      tier
    }
  });
});

module.exports = router;
