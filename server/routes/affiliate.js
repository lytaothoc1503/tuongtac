'use strict';

const express = require('express');
const { getDb } = require('../db');
const { authRequired } = require('../middleware/auth');

const router = express.Router();

router.get('/me', authRequired, (req, res) => {
  const d = getDb();
  const refs = d.prepare('SELECT id, username, created_at, monthly_deposit FROM users WHERE referred_by = ? ORDER BY id DESC').all(req.user.id);
  const withdrawals = d.prepare('SELECT * FROM affiliate_withdrawals WHERE user_id = ? ORDER BY id DESC LIMIT 50').all(req.user.id);
  res.json({
    ok: true,
    affiliate_balance: Number(req.user.affiliate_balance) || 0,
    referral_code: req.user.username,
    referrals: refs,
    withdrawals
  });
});

router.post('/withdraw', authRequired, (req, res) => {
  const amount = Math.round(Number(req.body.amount) || 0);
  const method = String(req.body.method || 'wallet'); // wallet | bank
  const bankInfo = String(req.body.bank_info || '');
  if (amount < 50000) return res.status(400).json({ ok: false, error: 'Rút tối thiểu 50.000 ₫' });

  const d = getDb();
  try {
    const result = d.transaction(() => {
      const user = d.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
      if (user.affiliate_balance < amount) throw Object.assign(new Error('Số dư affiliate không đủ'), { status: 400 });
      d.prepare('UPDATE users SET affiliate_balance = affiliate_balance - ? WHERE id = ?').run(amount, user.id);
      if (method === 'wallet') {
        // Cộng ví chính +2% thưởng quy đổi
        const bonus = Math.round(amount * 0.02);
        d.prepare('UPDATE users SET balance = balance + ? WHERE id = ?').run(amount + bonus, user.id);
        d.prepare(`
          INSERT INTO affiliate_withdrawals (user_id, amount, method, bank_info, status)
          VALUES (?, ?, 'wallet', '', 'completed')
        `).run(user.id, amount);
        return { credited: amount + bonus, bonus };
      }
      d.prepare(`
        INSERT INTO affiliate_withdrawals (user_id, amount, method, bank_info, status)
        VALUES (?, ?, 'bank', ?, 'pending')
      `).run(user.id, amount, bankInfo);
      return { pending: true };
    })();
    const fresh = d.prepare('SELECT balance, affiliate_balance FROM users WHERE id = ?').get(req.user.id);
    res.json({ ok: true, ...result, balance: fresh.balance, affiliate_balance: fresh.affiliate_balance });
  } catch (err) {
    res.status(err.status || 500).json({ ok: false, error: err.message });
  }
});

module.exports = router;
