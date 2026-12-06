'use strict';

const express = require('express');
const { getDb } = require('../db');
const { optionalAuth } = require('../middleware/auth');

const router = express.Router();

function mapService(row) {
  let allowed = [];
  try { allowed = JSON.parse(row.allowed_rxs || '[]'); } catch (_) {}
  return {
    id: row.code,
    code: row.code,
    platform: row.platform,
    name: row.name,
    mode: row.mode,
    price: Number(row.sell_price),
    sell_price: Number(row.sell_price),
    min: row.min_qty,
    max: row.max_qty,
    min_qty: row.min_qty,
    max_qty: row.max_qty,
    eta: row.speed,
    speed: row.speed,
    warranty: row.warranty_text,
    warranty_text: row.warranty_text,
    warrantyBool: !!row.has_warranty,
    has_warranty: !!row.has_warranty,
    rxs: allowed,
    allowed_rxs: allowed,
    region: row.region,
    rate: row.rate,
    label: row.label,
    service: row.service_group,
    status: row.status
  };
}

router.get('/', optionalAuth, (req, res) => {
  const platform = String(req.query.platform || '').trim();
  const d = getDb();
  let rows;
  if (platform) {
    rows = d.prepare("SELECT * FROM services WHERE status = 'active' AND platform = ? ORDER BY id ASC").all(platform);
  } else {
    rows = d.prepare("SELECT * FROM services WHERE status = 'active' ORDER BY id ASC").all();
  }
  res.json({ ok: true, services: rows.map(mapService) });
});

router.get('/meta/activities', (_req, res) => {
  const rows = getDb().prepare('SELECT id, content, important, created_at FROM activities ORDER BY id DESC LIMIT 50').all();
  res.json({
    ok: true,
    activities: rows.map(r => ({
      id: r.id,
      date: String(r.created_at || '').slice(0, 10).split('-').reverse().join('/'),
      content: r.content,
      important: !!r.important
    }))
  });
});

router.get('/:code', optionalAuth, (req, res) => {
  const row = getDb().prepare("SELECT * FROM services WHERE code = ? AND status = 'active'").get(req.params.code);
  if (!row) return res.status(404).json({ ok: false, error: 'Service not found' });
  res.json({ ok: true, service: mapService(row) });
});

module.exports = router;
