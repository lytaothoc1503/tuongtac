'use strict';

const express = require('express');
const bcrypt = require('bcryptjs');
const { getDb, genApiKey } = require('../db');
const { authRequired, publicUser } = require('../middleware/auth');
const { getTierInfo } = require('../services/pricing');

const router = express.Router();

router.post('/change-password', authRequired, (req, res) => {
  const oldPassword = String(req.body.old_password || req.body.current_password || '');
  const newPassword = String(req.body.new_password || '');
  if (!bcrypt.compareSync(oldPassword, req.user.password_hash)) {
    return res.status(400).json({ ok: false, error: 'Mật khẩu hiện tại không đúng' });
  }
  if (newPassword.length < 6) {
    return res.status(400).json({ ok: false, error: 'Mật khẩu mới tối thiểu 6 ký tự' });
  }
  const hash = bcrypt.hashSync(newPassword, 10);
  getDb().prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, req.user.id);
  res.json({ ok: true, message: 'Đã đổi mật khẩu' });
});

router.post('/toggle-2fa', authRequired, (req, res) => {
  const enabled = req.body.enabled == null ? (req.user.two_fa_enabled ? 0 : 1) : (req.body.enabled ? 1 : 0);
  getDb().prepare('UPDATE users SET two_fa_enabled = ? WHERE id = ?').run(enabled, req.user.id);
  res.json({ ok: true, two_fa_enabled: !!enabled });
});

router.post('/regenerate-api-key', authRequired, (req, res) => {
  const key = genApiKey();
  getDb().prepare('UPDATE users SET api_key = ? WHERE id = ?').run(key, req.user.id);
  res.json({ ok: true, api_key: key });
});

router.get('/security-logs', authRequired, (req, res) => {
  const rows = getDb().prepare(`
    SELECT id, event, ip, user_agent, created_at
    FROM security_logs WHERE user_id = ? ORDER BY id DESC LIMIT 50
  `).all(req.user.id);
  res.json({ ok: true, logs: rows });
});

router.get('/summary', authRequired, (req, res) => {
  const user = getDb().prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  const tier = getTierInfo(user.monthly_deposit);
  res.json({
    ok: true,
    user: { ...publicUser(user), role: user.is_admin ? 'Quản trị viên' : tier.name, tier }
  });
});

module.exports = router;
