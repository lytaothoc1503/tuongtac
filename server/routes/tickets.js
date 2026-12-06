'use strict';

const express = require('express');
const { getDb } = require('../db');
const { authRequired, adminRequired } = require('../middleware/auth');

const router = express.Router();

router.get('/', authRequired, (req, res) => {
  const d = getDb();
  const tickets = req.user.is_admin
    ? d.prepare('SELECT t.*, u.username FROM tickets t JOIN users u ON u.id = t.user_id ORDER BY t.id DESC LIMIT 100').all()
    : d.prepare('SELECT * FROM tickets WHERE user_id = ? ORDER BY id DESC LIMIT 100').all(req.user.id);
  res.json({ ok: true, tickets });
});

router.post('/', authRequired, (req, res) => {
  const subject = String(req.body.subject || '').trim();
  const message = String(req.body.message || '').trim();
  const orderCode = req.body.order_code ? String(req.body.order_code) : null;
  if (!subject || !message) return res.status(400).json({ ok: false, error: 'Thiếu tiêu đề hoặc nội dung' });
  const d = getDb();
  const info = d.prepare(`
    INSERT INTO tickets (user_id, subject, order_code, status) VALUES (?, ?, ?, 'open')
  `).run(req.user.id, subject, orderCode);
  d.prepare(`
    INSERT INTO ticket_messages (ticket_id, sender_role, message) VALUES (?, 'user', ?)
  `).run(info.lastInsertRowid, message);
  res.json({ ok: true, ticket_id: info.lastInsertRowid });
});

router.get('/:id', authRequired, (req, res) => {
  const d = getDb();
  const ticket = d.prepare('SELECT * FROM tickets WHERE id = ?').get(req.params.id);
  if (!ticket) return res.status(404).json({ ok: false, error: 'Not found' });
  if (!req.user.is_admin && ticket.user_id !== req.user.id) {
    return res.status(403).json({ ok: false, error: 'Forbidden' });
  }
  const messages = d.prepare('SELECT * FROM ticket_messages WHERE ticket_id = ? ORDER BY id ASC').all(ticket.id);
  res.json({ ok: true, ticket, messages });
});

router.post('/:id/reply', authRequired, (req, res) => {
  const d = getDb();
  const ticket = d.prepare('SELECT * FROM tickets WHERE id = ?').get(req.params.id);
  if (!ticket) return res.status(404).json({ ok: false, error: 'Not found' });
  if (!req.user.is_admin && ticket.user_id !== req.user.id) {
    return res.status(403).json({ ok: false, error: 'Forbidden' });
  }
  const message = String(req.body.message || '').trim();
  if (!message) return res.status(400).json({ ok: false, error: 'Thiếu nội dung' });
  const role = req.user.is_admin ? 'admin' : 'user';
  d.prepare('INSERT INTO ticket_messages (ticket_id, sender_role, message) VALUES (?, ?, ?)')
    .run(ticket.id, role, message);
  d.prepare("UPDATE tickets SET updated_at = datetime('now'), status = CASE WHEN status = 'closed' THEN 'open' ELSE status END WHERE id = ?")
    .run(ticket.id);
  res.json({ ok: true });
});

router.post('/:id/close', authRequired, (req, res) => {
  const d = getDb();
  const ticket = d.prepare('SELECT * FROM tickets WHERE id = ?').get(req.params.id);
  if (!ticket) return res.status(404).json({ ok: false, error: 'Not found' });
  if (!req.user.is_admin && ticket.user_id !== req.user.id) {
    return res.status(403).json({ ok: false, error: 'Forbidden' });
  }
  d.prepare("UPDATE tickets SET status = 'closed', updated_at = datetime('now') WHERE id = ?").run(ticket.id);
  res.json({ ok: true });
});

module.exports = router;
