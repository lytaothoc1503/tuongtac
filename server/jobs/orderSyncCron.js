'use strict';

const cron = require('node-cron');
const { getDb } = require('../db');
const smm = require('../services/smmProvider');

function normalizeStatus(raw) {
  const s = String(raw || '').toLowerCase();
  if (s.includes('complete') || s === 'completed' || s === 'success') return 'Hoàn thành';
  if (s.includes('cancel') || s === 'canceled' || s === 'cancelled') return 'Đã hủy';
  if (s.includes('partial')) return 'Partial';
  return 'Đang chạy';
}

async function syncOnce() {
  const d = getDb();
  const rows = d.prepare(`
    SELECT * FROM orders
    WHERE status IN ('Đang chạy', 'Đang bảo hành')
      AND upstream_order_id IS NOT NULL
      AND upstream_order_id != ''
    ORDER BY id ASC
    LIMIT 80
  `).all();
  if (!rows.length) return { checked: 0 };

  if (smm.isMockMode()) {
    // Simulate natural progress every cron tick
    d.transaction(() => {
      for (const order of rows) {
        const ageSec = Math.max(0, (Date.now() - Date.parse(order.created_at + 'Z')) / 1000);
        let remains = order.remains == null ? order.quantity : order.remains;
        const drop = Math.max(1, Math.floor(order.quantity * 0.18));
        remains = Math.max(0, remains - drop);
        const startCount = Math.max(order.start_count || 0, 50 + Math.floor(ageSec / 10));
        if (remains <= 0 || ageSec > 180) {
          d.prepare("UPDATE orders SET status = 'Hoàn thành', remains = 0, start_count = ? WHERE id = ?")
            .run(startCount, order.id);
        } else {
          d.prepare('UPDATE orders SET remains = ?, start_count = ? WHERE id = ?')
            .run(remains, startCount, order.id);
        }
      }
    })();
    return { checked: rows.length, mode: 'mock' };
  }

  const ids = rows.map(r => r.upstream_order_id);
  let statusMap = {};
  try {
    statusMap = await smm.getStatuses(ids);
  } catch (err) {
    console.warn('[orderSync] upstream status failed:', err.message);
    return { checked: 0, error: err.message };
  }

  d.transaction(() => {
    for (const order of rows) {
      const st = statusMap[order.upstream_order_id] || statusMap[String(order.upstream_order_id)];
      if (!st || st.error) continue;
      const mapped = normalizeStatus(st.status);
      const startCount = Number(st.start_count || order.start_count || 0);
      const remains = st.remains == null ? order.remains : Number(st.remains);

      if (mapped === 'Hoàn thành') {
        d.prepare("UPDATE orders SET status = 'Hoàn thành', start_count = ?, remains = 0 WHERE id = ?")
          .run(startCount, order.id);
      } else if (mapped === 'Đã hủy') {
        const canceled = d.prepare(`
          UPDATE orders SET status = 'Đã hủy', start_count = ?, remains = ?
          WHERE id = ? AND status IN ('Đang chạy', 'Đang bảo hành')
        `).run(startCount, remains == null ? order.quantity : remains, order.id);
        if (canceled.changes) {
          d.prepare('UPDATE users SET balance = balance + ? WHERE id = ?')
            .run(order.total_cost, order.user_id);
        }
      } else if (mapped === 'Partial') {
        const rem = Math.max(0, Number(remains) || 0);
        const refund = Math.round((order.total_cost * rem) / Math.max(1, order.quantity));
        const partialed = d.prepare(`
          UPDATE orders SET status = 'Hoàn thành', start_count = ?, remains = ?
          WHERE id = ? AND status IN ('Đang chạy', 'Đang bảo hành')
        `).run(startCount, rem, order.id);
        if (partialed.changes && refund > 0) {
          d.prepare('UPDATE users SET balance = balance + ? WHERE id = ?').run(refund, order.user_id);
        }
      } else {
        d.prepare('UPDATE orders SET start_count = ?, remains = ? WHERE id = ?')
          .run(startCount, remains == null ? order.remains : remains, order.id);
        if (order.status === 'Đang bảo hành' && remZero(remains)) {
          d.prepare("UPDATE orders SET status = 'Hoàn thành' WHERE id = ?").run(order.id);
        }
      }
    }
  })();

  return { checked: rows.length, mode: 'live' };
}

function remZero(remains) {
  return remains === 0 || remains === '0';
}

function startOrderSyncCron() {
  // every 2 minutes
  cron.schedule('*/2 * * * *', () => {
    syncOnce().then((r) => {
      if (r.checked) console.log('[orderSync]', r);
    }).catch((err) => console.error('[orderSync]', err));
  });
  // kick once shortly after boot
  setTimeout(() => {
    syncOnce().catch(() => {});
  }, 5000);
}

module.exports = { startOrderSyncCron, syncOnce };
