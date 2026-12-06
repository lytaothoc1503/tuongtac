'use strict';

const express = require('express');
const { getDb } = require('../db');
const { authRequired } = require('../middleware/auth');
const { getMilestoneBonusRate } = require('../services/pricing');

const router = express.Router();

function bankConfig() {
  return {
    bank_id: process.env.BANK_ID || 'MB',
    account_no: process.env.BANK_ACCOUNT_NO || '0123456789',
    account_name: process.env.BANK_ACCOUNT_NAME || 'NHAT TINH NGAO'
  };
}

function applyDepositTx(d, { userId, gatewayTxId, method, amount }) {
  const existing = d.prepare('SELECT id FROM deposits WHERE gateway_tx_id = ?').get(gatewayTxId);
  if (existing) return { duplicate: true };

  const user = d.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  if (!user) throw Object.assign(new Error('User not found'), { status: 404 });

  const rate = getMilestoneBonusRate(amount);
  const bonus = Math.round(amount * rate);
  const received = amount + bonus;

  d.prepare(`
    INSERT INTO deposits (user_id, gateway_tx_id, method, amount, bonus, received)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(userId, gatewayTxId, method, amount, bonus, received);

  d.prepare(`
    UPDATE users SET balance = balance + ?, monthly_deposit = monthly_deposit + ? WHERE id = ?
  `).run(received, amount, userId);

  if (user.referred_by) {
    const commission = Math.round(amount * 0.10);
    if (commission > 0) {
      d.prepare('UPDATE users SET affiliate_balance = affiliate_balance + ? WHERE id = ?')
        .run(commission, user.referred_by);
    }
  }

  const fresh = d.prepare('SELECT balance, monthly_deposit FROM users WHERE id = ?').get(userId);
  return { duplicate: false, bonus, received, balance: fresh.balance, monthly_deposit: fresh.monthly_deposit };
}

router.get('/vietqr-info', authRequired, (req, res) => {
  const amount = Math.max(0, Number(req.query.amount) || 0);
  const bank = bankConfig();
  const addInfo = `TUONGTAC ${req.user.username}`;
  const qrUrl = `https://img.vietqr.io/image/${bank.bank_id}-${bank.account_no}-compact2.png?amount=${Math.round(amount)}&addInfo=${encodeURIComponent(addInfo)}&accountName=${encodeURIComponent(bank.account_name)}`;
  const rate = getMilestoneBonusRate(amount);
  const bonus = Math.round(amount * rate);
  res.json({
    ok: true,
    bank_id: bank.bank_id,
    account_no: bank.account_no,
    account_name: bank.account_name,
    transfer_content: addInfo,
    amount,
    bonus,
    received: amount + bonus,
    bonus_rate: rate,
    qr_image_url: qrUrl
  });
});

router.get('/deposits', authRequired, (req, res) => {
  const rows = getDb().prepare(`
    SELECT id, gateway_tx_id, method, amount, bonus, received, created_at
    FROM deposits WHERE user_id = ? ORDER BY id DESC LIMIT 100
  `).all(req.user.id);
  res.json({
    ok: true,
    deposits: rows.map(r => ({
      id: r.id,
      time: r.created_at,
      method: r.method,
      amount: Number(r.amount),
      bonus: Number(r.bonus),
      received: Number(r.received),
      gateway_tx_id: r.gateway_tx_id
    }))
  });
});

router.post('/demo-topup', authRequired, (req, res) => {
  const demoEnabled = String(process.env.ALLOW_DEMO_TOPUP || 'false') === 'true';
  const isProd = String(process.env.NODE_ENV || '').toLowerCase() === 'production';
  if (!demoEnabled || isProd) {
    return res.status(403).json({ ok: false, error: 'Demo topup bị tắt' });
  }
  const amount = Math.round(Number(req.body.amount) || 0);
  const method = String(req.body.method || 'Demo VietQR');
  if (amount < 10000) {
    return res.status(400).json({ ok: false, error: 'Số tiền nạp tối thiểu 10.000 ₫' });
  }
  const d = getDb();
  const gatewayTxId = 'DEMO_' + req.user.id + '_' + Date.now();
  try {
    const result = d.transaction(() => applyDepositTx(d, {
      userId: req.user.id,
      gatewayTxId,
      method,
      amount
    }))();
    res.json({ ok: true, ...result, gateway_tx_id: gatewayTxId });
  } catch (err) {
    res.status(err.status || 500).json({ ok: false, error: err.message });
  }
});

function sepayWebhookHandler(req, res) {
  const secret = process.env.SEPAY_WEBHOOK_SECRET || '';
  const auth = req.headers.authorization || '';
  const expected = `Apikey ${secret}`;
  if (!secret || auth !== expected) {
    return res.status(401).json({ ok: false, error: 'Unauthorized webhook' });
  }

  const body = req.body || {};
  const gatewayTxId = String(body.id || body.transaction_id || body.referenceCode || body.gateway_tx_id || '').trim();
  const amount = Math.round(Number(body.transferAmount || body.amount || 0));
  const content = String(body.content || body.description || body.addInfo || '');
  const method = String(body.gateway || 'SePay VietQR');

  if (!gatewayTxId) return res.status(400).json({ ok: false, error: 'Missing gateway_tx_id' });
  if (amount <= 0) return res.status(400).json({ ok: false, error: 'Invalid amount' });

  const match = content.match(/TUONGTAC\s+([A-Za-z0-9._-]+)/i);
  if (!match) {
    return res.status(400).json({ ok: false, error: 'Không tìm thấy cú pháp TUONGTAC <username>' });
  }
  const username = match[1];
  const d = getDb();
  const user = d.prepare('SELECT id FROM users WHERE username = ? COLLATE NOCASE').get(username);
  if (!user) return res.status(404).json({ ok: false, error: 'Username không tồn tại' });

  try {
    const result = d.transaction(() => applyDepositTx(d, {
      userId: user.id,
      gatewayTxId: 'SEPAY_' + gatewayTxId,
      method,
      amount
    }))();
    if (result.duplicate) return res.json({ ok: true, duplicate: true });
    res.json({ ok: true, username, ...result });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
}

router.post('/webhooks/sepay', sepayWebhookHandler);

module.exports = router;
module.exports.sepayWebhookHandler = sepayWebhookHandler;
