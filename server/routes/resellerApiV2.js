'use strict';

const express = require('express');
const { getDb } = require('../db');
const { getTierInfo, findForbiddenKeyword, calcOrderCost } = require('../services/pricing');
const smm = require('../services/smmProvider');

const router = express.Router();

function getUserByKey(key) {
  if (!key) return null;
  return getDb().prepare('SELECT * FROM users WHERE api_key = ?').get(String(key));
}

function genOrderCode() {
  return '#HL' + Math.floor(100000 + Math.random() * 900000);
}

router.post('/', async (req, res) => {
  const body = { ...(req.body || {}), ...(req.query || {}) };
  const key = body.key;
  const action = String(body.action || '').toLowerCase();
  const user = getUserByKey(key);
  if (!user) return res.status(401).json({ error: 'Invalid API key' });

  const d = getDb();

  try {
    if (action === 'balance') {
      return res.json({ balance: Number(user.balance).toFixed(2), currency: 'VND' });
    }

    if (action === 'services') {
      const rows = d.prepare("SELECT * FROM services WHERE status = 'active'").all();
      return res.json(rows.map(s => ({
        service: s.code,
        name: s.name,
        type: s.mode,
        category: s.platform,
        rate: String(s.sell_price),
        min: String(s.min_qty),
        max: String(s.max_qty),
        refill: !!s.has_warranty,
        cancel: true
      })));
    }

    if (action === 'add') {
      const serviceCode = String(body.service || '');
      const link = String(body.link || '');
      const quantity = Number(body.quantity || 0);
      const reaction = body.reaction ? String(body.reaction) : null;
      const comments = body.comments ? String(body.comments).split(/\n+/).map(c => c.trim()).filter(Boolean) : [];
      const service = d.prepare("SELECT * FROM services WHERE code = ? AND status = 'active'").get(serviceCode);
      if (!service) return res.json({ error: 'Incorrect service ID' });
      const isComment = service.mode === 'custom_comments';
      const qty = isComment ? comments.length : quantity;
      if (!link) return res.json({ error: 'Link is required' });
      if (!qty || qty < service.min_qty || qty > service.max_qty) {
        return res.json({ error: 'Incorrect quantity' });
      }
      const hit = findForbiddenKeyword(link + ' ' + comments.join(' '));
      if (hit) return res.json({ error: 'Forbidden content: ' + hit });

      const tier = getTierInfo(user.monthly_deposit);
      const cost = calcOrderCost(service.sell_price, qty, tier.discountRate, service.mode);
      if (user.balance < cost.total_cost) return res.json({ error: 'Not enough funds' });

      let localId;
      let code;
      try {
        const created = d.transaction(() => {
          const fresh = d.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
          if (fresh.balance < cost.total_cost) throw new Error('Not enough funds');
          d.prepare('UPDATE users SET balance = balance - ? WHERE id = ?').run(cost.total_cost, user.id);
          code = genOrderCode();
          while (d.prepare('SELECT id FROM orders WHERE code = ?').get(code)) code = genOrderCode();
          const info = d.prepare(`
            INSERT INTO orders (
              code, user_id, service_code, service_name, link, quantity,
              rxs_json, comments_json, unit_price, discount_pct, total_cost,
              status, has_warranty, remains
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Đang chạy', ?, ?)
          `).run(
            code, user.id, service.code, service.name, link, qty,
            JSON.stringify(reaction ? [reaction] : []),
            JSON.stringify(comments),
            cost.unit_price, cost.discount_pct, cost.total_cost,
            service.has_warranty ? 1 : 0, qty
          );
          return info.lastInsertRowid;
        })();
        localId = created;
      } catch (err) {
        return res.json({ error: err.message });
      }

      try {
        const up = await smm.addOrder({
          serviceId: service.provider_service_id || service.code,
          link,
          quantity: qty,
          reaction: reaction || undefined,
          comments: isComment ? comments : undefined
        });
        d.prepare('UPDATE orders SET upstream_order_id = ? WHERE id = ?').run(up.upstream_order_id, localId);
        return res.json({ order: code.replace('#', ''), order_code: code });
      } catch (err) {
        d.transaction(() => {
          d.prepare('UPDATE users SET balance = balance + ? WHERE id = ?').run(cost.total_cost, user.id);
          d.prepare("UPDATE orders SET status = 'Đã hủy' WHERE id = ?").run(localId);
        })();
        return res.json({ error: err.message });
      }
    }

    if (action === 'status') {
      const orderIds = String(body.orders || body.order || '').split(',').map(s => s.trim()).filter(Boolean);
      const out = {};
      for (const oid of orderIds) {
        const code = oid.startsWith('#') ? oid : ('#HL' + oid.replace(/^HL/i, ''));
        const alt = oid.startsWith('#') ? oid : '#' + oid;
        const row = d.prepare('SELECT * FROM orders WHERE user_id = ? AND (code = ? OR code = ? OR REPLACE(code, "#", "") = ?) LIMIT 1')
          .get(user.id, code, alt, oid.replace(/^#/, ''));
        if (!row) {
          out[oid] = { error: 'Incorrect order ID' };
          continue;
        }
        out[oid] = {
          charge: String(row.total_cost),
          start_count: String(row.start_count || 0),
          status: row.status === 'Hoàn thành' ? 'Completed'
            : row.status === 'Đã hủy' ? 'Canceled'
              : row.status === 'Đang bảo hành' ? 'Partial'
                : 'In progress',
          remains: String(row.remains == null ? row.quantity : row.remains),
          currency: 'VND'
        };
      }
      if (orderIds.length === 1) return res.json(out[orderIds[0]]);
      return res.json(out);
    }

    if (action === 'cancel') {
      const oid = String(body.order || '');
      const row = d.prepare('SELECT * FROM orders WHERE user_id = ? AND (code = ? OR REPLACE(code, "#", "") = ?) LIMIT 1')
        .get(user.id, oid.startsWith('#') ? oid : '#' + oid, oid.replace(/^#/, ''));
      if (!row) return res.json({ error: 'Incorrect order ID' });
      if (row.status !== 'Đang chạy') return res.json({ error: 'Order cannot be canceled' });
      try {
        if (row.upstream_order_id) await smm.cancelOrder(row.upstream_order_id);
      } catch (_) {}
      const refunded = d.transaction(() => {
        const updated = d.prepare("UPDATE orders SET status = 'Đã hủy' WHERE id = ? AND status = 'Đang chạy'")
          .run(row.id);
        if (!updated.changes) return 0;
        d.prepare('UPDATE users SET balance = balance + ? WHERE id = ?').run(row.total_cost, user.id);
        return Number(row.total_cost);
      })();
      if (!refunded) return res.json({ error: 'Order cannot be canceled' });
      return res.json({ cancel: 1 });
    }

    if (action === 'refill') {
      const oid = String(body.order || '');
      const row = d.prepare('SELECT * FROM orders WHERE user_id = ? AND (code = ? OR REPLACE(code, "#", "") = ?) LIMIT 1')
        .get(user.id, oid.startsWith('#') ? oid : '#' + oid, oid.replace(/^#/, ''));
      if (!row) return res.json({ error: 'Incorrect order ID' });
      if (row.status !== 'Hoàn thành' || !row.has_warranty) return res.json({ error: 'Refill unavailable' });
      try {
        if (row.upstream_order_id) await smm.refillOrder(row.upstream_order_id);
      } catch (err) {
        return res.json({ error: err.message });
      }
      d.prepare("UPDATE orders SET status = 'Đang bảo hành' WHERE id = ?").run(row.id);
      return res.json({ refill: row.code });
    }

    return res.json({ error: 'Incorrect action' });
  } catch (err) {
    console.error(err);
    return res.json({ error: err.message || 'Server error' });
  }
});

module.exports = router;
