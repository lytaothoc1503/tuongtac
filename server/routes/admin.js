'use strict';

const express = require('express');
const { getDb } = require('../db');
const { adminRequired, publicUser } = require('../middleware/auth');

const router = express.Router();

router.use(adminRequired);

router.get('/stats', (_req, res) => {
  const d = getDb();
  const users = d.prepare('SELECT COUNT(*) AS c FROM users').get().c;
  const orders = d.prepare('SELECT COUNT(*) AS c FROM orders').get().c;
  const running = d.prepare("SELECT COUNT(*) AS c FROM orders WHERE status = 'Đang chạy'").get().c;
  const deposits = d.prepare('SELECT COALESCE(SUM(amount),0) AS s FROM deposits').get().s;
  res.json({ ok: true, stats: { users, orders, running, deposits: Number(deposits) } });
});

router.get('/users', (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  let rows = getDb().prepare('SELECT * FROM users ORDER BY id DESC LIMIT 200').all();
  if (q) {
    rows = rows.filter(u =>
      u.username.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)
    );
  }
  res.json({ ok: true, users: rows.map(publicUser) });
});

router.post('/users/:id/balance', (req, res) => {
  const id = Number(req.params.id);
  const delta = Number(req.body.delta || req.body.amount || 0);
  const note = String(req.body.note || 'Admin adjust');
  if (!delta) return res.status(400).json({ ok: false, error: 'delta required' });
  const d = getDb();
  const user = d.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!user) return res.status(404).json({ ok: false, error: 'User not found' });
  d.transaction(() => {
    d.prepare('UPDATE users SET balance = balance + ? WHERE id = ?').run(delta, id);
    if (delta > 0) {
      d.prepare(`
        INSERT INTO deposits (user_id, gateway_tx_id, method, amount, bonus, received)
        VALUES (?, ?, ?, ?, 0, ?)
      `).run(id, 'ADMIN_' + id + '_' + Date.now(), note, delta, delta);
    }
  })();
  const fresh = d.prepare('SELECT * FROM users WHERE id = ?').get(id);
  res.json({ ok: true, user: publicUser(fresh) });
});

router.get('/orders', (req, res) => {
  const status = String(req.query.status || '').trim();
  let rows = getDb().prepare(`
    SELECT o.*, u.username FROM orders o JOIN users u ON u.id = o.user_id
    ORDER BY o.id DESC LIMIT 300
  `).all();
  if (status && status !== 'all') rows = rows.filter(r => r.status === status);
  res.json({ ok: true, orders: rows });
});

router.post('/orders/:code/status', (req, res) => {
  const status = String(req.body.status || '').trim();
  const allowed = ['Đang chạy', 'Hoàn thành', 'Đang bảo hành', 'Đã hủy'];
  if (!allowed.includes(status)) return res.status(400).json({ ok: false, error: 'Invalid status' });
  const d = getDb();
  const order = d.prepare('SELECT * FROM orders WHERE code = ?').get(req.params.code);
  if (!order) return res.status(404).json({ ok: false, error: 'Order not found' });

  d.transaction(() => {
    if (status === 'Đã hủy' && order.status === 'Đang chạy') {
      d.prepare('UPDATE users SET balance = balance + ? WHERE id = ?').run(order.total_cost, order.user_id);
    }
    d.prepare('UPDATE orders SET status = ? WHERE id = ?').run(status, order.id);
  })();
  res.json({ ok: true });
});

router.post('/services', (req, res) => {
  const b = req.body || {};
  if (!b.code || !b.name || !b.platform) {
    return res.status(400).json({ ok: false, error: 'code, name, platform required' });
  }
  const d = getDb();
  d.prepare(`
    INSERT INTO services (
      code, platform, name, mode, provider_id, provider_service_id,
      cost_price, sell_price, min_qty, max_qty, speed, warranty_text,
      has_warranty, allowed_rxs, status, service_group, region, rate, label
    ) VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?)
  `).run(
    b.code, b.platform, b.name, b.mode || 'direct_metric',
    b.provider_service_id || b.code,
    Number(b.cost_price || 0), Number(b.sell_price || b.price || 0),
    Number(b.min_qty || 20), Number(b.max_qty || 100000),
    b.speed || '~30 phút', b.warranty_text || 'Không BH',
    b.has_warranty ? 1 : 0, JSON.stringify(b.allowed_rxs || []),
    b.service_group || '', b.region || '🌍 Quốc tế', b.rate || '98%', b.label || ''
  );
  res.json({ ok: true });
});

router.put('/services/:code', (req, res) => {
  const b = req.body || {};
  const d = getDb();
  const row = d.prepare('SELECT * FROM services WHERE code = ?').get(req.params.code);
  if (!row) return res.status(404).json({ ok: false, error: 'Not found' });
  d.prepare(`
    UPDATE services SET
      name = COALESCE(?, name),
      sell_price = COALESCE(?, sell_price),
      cost_price = COALESCE(?, cost_price),
      min_qty = COALESCE(?, min_qty),
      max_qty = COALESCE(?, max_qty),
      status = COALESCE(?, status),
      warranty_text = COALESCE(?, warranty_text),
      has_warranty = COALESCE(?, has_warranty),
      allowed_rxs = COALESCE(?, allowed_rxs),
      label = COALESCE(?, label)
    WHERE code = ?
  `).run(
    b.name ?? null,
    b.sell_price != null ? Number(b.sell_price) : (b.price != null ? Number(b.price) : null),
    b.cost_price != null ? Number(b.cost_price) : null,
    b.min_qty != null ? Number(b.min_qty) : null,
    b.max_qty != null ? Number(b.max_qty) : null,
    b.status ?? null,
    b.warranty_text ?? null,
    b.has_warranty == null ? null : (b.has_warranty ? 1 : 0),
    b.allowed_rxs ? JSON.stringify(b.allowed_rxs) : null,
    b.label ?? null,
    req.params.code
  );
  res.json({ ok: true });
});

router.post('/activities', (req, res) => {
  const content = String(req.body.content || '').trim();
  if (!content) return res.status(400).json({ ok: false, error: 'content required' });
  const important = req.body.important ? 1 : 0;
  const info = getDb().prepare('INSERT INTO activities (content, important) VALUES (?, ?)').run(content, important);
  res.json({ ok: true, id: info.lastInsertRowid });
});

module.exports = router;
