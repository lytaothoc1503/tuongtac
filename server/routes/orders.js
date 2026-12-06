'use strict';

const express = require('express');
const { getDb } = require('../db');
const { authRequired } = require('../middleware/auth');
const { getTierInfo, findForbiddenKeyword, calcOrderCost } = require('../services/pricing');
const smm = require('../services/smmProvider');

const router = express.Router();

function genOrderCode() {
  return '#HL' + Math.floor(100000 + Math.random() * 900000);
}

function mapOrder(row) {
  let rxs = [];
  let comments = [];
  try { rxs = JSON.parse(row.rxs_json || '[]'); } catch (_) {}
  try { comments = JSON.parse(row.comments_json || '[]'); } catch (_) {}
  return {
    id: row.id,
    code: row.code,
    serviceId: row.service_code,
    service_code: row.service_code,
    service: row.service_name,
    service_name: row.service_name,
    link: row.link,
    qty: row.quantity,
    quantity: row.quantity,
    cost: Number(row.total_cost),
    total_cost: Number(row.total_cost),
    unit_price: Number(row.unit_price),
    discount_pct: Number(row.discount_pct),
    status: row.status,
    warranty: !!row.has_warranty,
    has_warranty: !!row.has_warranty,
    rxs,
    comments,
    upstream_order_id: row.upstream_order_id,
    start_count: row.start_count,
    remains: row.remains,
    note: row.note,
    created_at: row.created_at
  };
}

router.get('/', authRequired, (req, res) => {
  const status = String(req.query.status || '').trim();
  const q = String(req.query.q || '').trim().toLowerCase();
  let rows = getDb().prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY id DESC LIMIT 200').all(req.user.id);
  if (status && status !== 'all') rows = rows.filter(r => r.status === status);
  if (q) {
    rows = rows.filter(r =>
      String(r.code).toLowerCase().includes(q) ||
      String(r.service_name).toLowerCase().includes(q) ||
      String(r.link).toLowerCase().includes(q)
    );
  }
  res.json({ ok: true, orders: rows.map(mapOrder), balance: Number(req.user.balance) });
});

router.post('/', authRequired, async (req, res) => {
  const d = getDb();
  try {
    const serviceCode = String(req.body.service_code || req.body.serviceId || req.body.service || '').trim();
    const linksRaw = req.body.links || req.body.link || [];
    const links = Array.isArray(linksRaw)
      ? linksRaw.map(l => String(l || '').trim()).filter(Boolean)
      : String(linksRaw).split(/\n+/).map(l => l.trim()).filter(Boolean);
    const quantity = Number(req.body.quantity || req.body.qty || 0);
    const rxs = Array.isArray(req.body.rxs) ? req.body.rxs.map(String) : (req.body.reaction ? [String(req.body.reaction)] : []);
    const commentsRaw = req.body.comments || req.body.comments_text || '';
    const comments = Array.isArray(commentsRaw)
      ? commentsRaw.map(c => String(c || '').trim()).filter(Boolean)
      : String(commentsRaw).split(/\n+/).map(c => c.trim()).filter(Boolean);
    const note = String(req.body.note || '');

    if (!serviceCode) return res.status(400).json({ ok: false, error: 'Thiếu mã dịch vụ' });
    if (!links.length) return res.status(400).json({ ok: false, error: 'Thiếu link đơn hàng' });

    const service = d.prepare("SELECT * FROM services WHERE code = ? AND status = 'active'").get(serviceCode);
    if (!service) return res.status(404).json({ ok: false, error: 'Dịch vụ không tồn tại' });

    const isComment = service.mode === 'custom_comments';
    const qty = isComment ? comments.length : quantity;
    if (!qty || qty < service.min_qty) {
      return res.status(400).json({ ok: false, error: `Số lượng tối thiểu ${service.min_qty}` });
    }
    if (qty > service.max_qty) {
      return res.status(400).json({ ok: false, error: `Số lượng tối đa ${service.max_qty}` });
    }

    for (const link of links) {
      const hit = findForbiddenKeyword(`${link} ${note} ${comments.join(' ')}`);
      if (hit) {
        return res.status(400).json({ ok: false, error: `Từ chối: phát hiện nội dung vi phạm ("${hit}")` });
      }
    }

    const user = d.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    const tier = getTierInfo(user.monthly_deposit);
    const costOne = calcOrderCost(service.sell_price, qty, tier.discountRate, service.mode);
    const totalNeed = costOne.total_cost * links.length;
    if (user.balance < totalNeed) {
      return res.status(400).json({
        ok: false,
        error: `Số dư không đủ (cần ${totalNeed.toLocaleString('vi-VN')} ₫, hiện có ${Number(user.balance).toLocaleString('vi-VN')} ₫)`
      });
    }

    const created = [];
    const reaction = rxs[0] || null;

    for (const link of links) {
      const createOne = d.transaction(() => {
        const fresh = d.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
        if (fresh.balance < costOne.total_cost) {
          throw Object.assign(new Error('Số dư không đủ'), { status: 400 });
        }
        d.prepare('UPDATE users SET balance = balance - ? WHERE id = ?').run(costOne.total_cost, req.user.id);
        let code = genOrderCode();
        while (d.prepare('SELECT id FROM orders WHERE code = ?').get(code)) code = genOrderCode();
        const info = d.prepare(`
          INSERT INTO orders (
            code, user_id, service_code, service_name, link, quantity,
            rxs_json, comments_json, unit_price, discount_pct, total_cost,
            status, has_warranty, note, remains
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Đang chạy', ?, ?, ?)
        `).run(
          code,
          req.user.id,
          service.code,
          service.name,
          link,
          qty,
          JSON.stringify(rxs),
          JSON.stringify(comments),
          costOne.unit_price,
          costOne.discount_pct,
          costOne.total_cost,
          service.has_warranty ? 1 : 0,
          note,
          qty
        );
        return { orderId: info.lastInsertRowid, code };
      });

      let local;
      try {
        local = createOne();
      } catch (err) {
        return res.status(err.status || 500).json({ ok: false, error: err.message });
      }

      try {
        const up = await smm.addOrder({
          serviceId: service.provider_service_id || service.code,
          link,
          quantity: qty,
          reaction: service.mode === 'fb_reactions' || service.mode === 'platform_like' ? reaction : undefined,
          comments: isComment ? comments : undefined
        });
        d.prepare('UPDATE orders SET upstream_order_id = ? WHERE id = ?').run(up.upstream_order_id, local.orderId);
      } catch (upErr) {
        d.transaction(() => {
          d.prepare('UPDATE users SET balance = balance + ? WHERE id = ?').run(costOne.total_cost, req.user.id);
          d.prepare("UPDATE orders SET status = 'Đã hủy', note = ? WHERE id = ?")
            .run('Upstream lỗi: ' + (upErr.message || 'unknown'), local.orderId);
        })();
        return res.status(502).json({
          ok: false,
          error: 'Nguồn sỉ báo lỗi, đã hoàn tiền: ' + (upErr.message || 'unknown'),
          refunded: true
        });
      }

      const row = d.prepare('SELECT * FROM orders WHERE id = ?').get(local.orderId);
      created.push(mapOrder(row));
    }

    const bal = d.prepare('SELECT balance FROM users WHERE id = ?').get(req.user.id).balance;
    res.json({ ok: true, orders: created, balance: Number(bal) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ ok: false, error: err.message || 'Create order failed' });
  }
});

router.post('/:code/cancel', authRequired, async (req, res) => {
  const d = getDb();
  const code = req.params.code;
  const order = d.prepare('SELECT * FROM orders WHERE code = ? AND user_id = ?').get(code, req.user.id);
  if (!order) return res.status(404).json({ ok: false, error: 'Không tìm thấy đơn' });
  if (order.status !== 'Đang chạy') {
    return res.status(400).json({ ok: false, error: 'Chỉ hủy được đơn đang chạy' });
  }

  try {
    if (order.upstream_order_id) {
      await smm.cancelOrder(order.upstream_order_id);
    }
  } catch (err) {
    // In mock mode cancel always works; for real upstream continue with local cancel if allowed
    if (!smm.isMockMode()) {
      return res.status(502).json({ ok: false, error: 'Upstream từ chối hủy: ' + err.message });
    }
  }

  const refunded = d.transaction(() => {
    const updated = d.prepare("UPDATE orders SET status = 'Đã hủy' WHERE id = ? AND status = 'Đang chạy'")
      .run(order.id);
    if (!updated.changes) return 0;
    d.prepare('UPDATE users SET balance = balance + ? WHERE id = ?').run(order.total_cost, req.user.id);
    return Number(order.total_cost);
  })();

  if (!refunded) {
    return res.status(400).json({ ok: false, error: 'Chỉ hủy được đơn đang chạy' });
  }

  const bal = d.prepare('SELECT balance FROM users WHERE id = ?').get(req.user.id).balance;
  res.json({ ok: true, refunded, balance: Number(bal) });
});

router.post('/:code/refill', authRequired, async (req, res) => {
  const d = getDb();
  const order = d.prepare('SELECT * FROM orders WHERE code = ? AND user_id = ?').get(req.params.code, req.user.id);
  if (!order) return res.status(404).json({ ok: false, error: 'Không tìm thấy đơn' });
  if (order.status !== 'Hoàn thành' || !order.has_warranty) {
    return res.status(400).json({ ok: false, error: 'Đơn không đủ điều kiện bảo hành' });
  }
  try {
    if (order.upstream_order_id) await smm.refillOrder(order.upstream_order_id);
  } catch (err) {
    return res.status(502).json({ ok: false, error: err.message });
  }
  d.prepare("UPDATE orders SET status = 'Đang bảo hành' WHERE id = ?").run(order.id);
  const row = d.prepare('SELECT * FROM orders WHERE id = ?').get(order.id);
  res.json({ ok: true, order: mapOrder(row) });
});

module.exports = router;
