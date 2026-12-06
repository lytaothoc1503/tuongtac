'use strict';

const { getDb } = require('../db');

function isMockMode() {
  return String(process.env.SMM_MOCK_MODE || 'true') !== 'false';
}

function getProvider() {
  const row = getDb().prepare("SELECT * FROM providers WHERE status = 'active' ORDER BY id ASC LIMIT 1").get();
  if (!row) {
    return {
      api_url: process.env.UPSTREAM_API_URL || '',
      api_key: process.env.UPSTREAM_API_KEY || ''
    };
  }
  return row;
}

async function callUpstream(payload) {
  if (isMockMode()) {
    return mockResponse(payload);
  }
  const provider = getProvider();
  const apiUrl = provider.api_url || process.env.UPSTREAM_API_URL;
  const apiKey = provider.api_key || process.env.UPSTREAM_API_KEY;
  if (!apiUrl || !apiKey) {
    throw new Error('UPSTREAM_API_URL / UPSTREAM_API_KEY chưa cấu hình');
  }

  const body = new URLSearchParams({ key: apiKey, ...Object.fromEntries(
    Object.entries(payload).filter(([, v]) => v !== undefined && v !== null)
  ) });

  const res = await fetch(apiUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body
  });
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch (_) {
    throw new Error('Upstream trả về dữ liệu không phải JSON: ' + text.slice(0, 200));
  }
  return data;
}

function mockResponse(payload) {
  const action = payload.action;
  if (action === 'add') {
    const id = 'MOCK' + Date.now() + Math.floor(Math.random() * 900 + 100);
    return { order: id, status: 'Pending' };
  }
  if (action === 'status') {
    const ids = String(payload.orders || payload.order || '').split(',').filter(Boolean);
    const out = {};
    for (const id of ids) {
      // Simulate gradual completion for mock orders older than ~2 minutes via remains decay is handled in cron
      out[id] = {
        charge: '0',
        start_count: '100',
        status: 'In progress',
        remains: '50',
        currency: 'VND'
      };
    }
    return ids.length === 1 ? out[ids[0]] : out;
  }
  if (action === 'cancel') {
    return { cancel: 1 };
  }
  if (action === 'refill') {
    return { refill: 'MOCKREFILL' + Date.now() };
  }
  if (action === 'balance') {
    return { balance: '999999', currency: 'VND' };
  }
  if (action === 'services') {
    return [];
  }
  return { ok: true };
}

async function addOrder({ serviceId, link, quantity, reaction, comments }) {
  const payload = {
    action: 'add',
    service: String(serviceId),
    link: String(link),
    quantity: String(quantity)
  };
  if (reaction) payload.reaction = String(reaction);
  if (comments) {
    payload.comments = Array.isArray(comments) ? comments.join('\n') : String(comments);
    delete payload.quantity;
  }
  const data = await callUpstream(payload);
  if (data.error) throw new Error(String(data.error));
  const orderId = data.order || data.order_id || data.id;
  if (!orderId) throw new Error('Upstream không trả order id');
  return { upstream_order_id: String(orderId), raw: data };
}

async function getStatuses(orderIds = []) {
  const ids = orderIds.map(String).filter(Boolean);
  if (!ids.length) return {};
  const data = await callUpstream({ action: 'status', orders: ids.join(',') });
  if (ids.length === 1 && data && (data.status || data.remains !== undefined)) {
    return { [ids[0]]: data };
  }
  return data || {};
}

async function cancelOrder(upstreamOrderId) {
  const data = await callUpstream({ action: 'cancel', order: String(upstreamOrderId) });
  if (data.error) throw new Error(String(data.error));
  return data;
}

async function refillOrder(upstreamOrderId) {
  const data = await callUpstream({ action: 'refill', order: String(upstreamOrderId) });
  if (data.error) throw new Error(String(data.error));
  return data;
}

async function getBalance() {
  return callUpstream({ action: 'balance' });
}

module.exports = {
  isMockMode,
  addOrder,
  getStatuses,
  cancelOrder,
  refillOrder,
  getBalance,
  callUpstream
};
