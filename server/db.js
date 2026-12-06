'use strict';

const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const Database = require('better-sqlite3');
const { buildSeedServices } = require('./seed/services');

const ROOT = path.join(__dirname, '..');
const SQLITE_PATH = process.env.SQLITE_PATH
  ? path.resolve(ROOT, process.env.SQLITE_PATH)
  : path.join(ROOT, 'data', 'nhattinhngao.sqlite');

let db;

function getDb() {
  if (!db) {
    fs.mkdirSync(path.dirname(SQLITE_PATH), { recursive: true });
    db = new Database(SQLITE_PATH);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
  }
  return db;
}

function migrate() {
  const d = getDb();
  d.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      balance REAL NOT NULL DEFAULT 0,
      monthly_deposit REAL NOT NULL DEFAULT 0,
      api_key TEXT NOT NULL UNIQUE,
      referred_by INTEGER NULL REFERENCES users(id),
      affiliate_balance REAL NOT NULL DEFAULT 0,
      two_fa_enabled INTEGER NOT NULL DEFAULT 0,
      is_admin INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS providers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      api_url TEXT NOT NULL,
      api_key TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'active'
    );

    CREATE TABLE IF NOT EXISTS services (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      platform TEXT NOT NULL,
      name TEXT NOT NULL,
      mode TEXT NOT NULL DEFAULT 'direct_metric',
      provider_id INTEGER NULL REFERENCES providers(id),
      provider_service_id TEXT NOT NULL DEFAULT '',
      cost_price REAL NOT NULL DEFAULT 0,
      sell_price REAL NOT NULL,
      min_qty INTEGER NOT NULL DEFAULT 20,
      max_qty INTEGER NOT NULL DEFAULT 100000,
      speed TEXT NOT NULL DEFAULT '~30 phút',
      warranty_text TEXT NOT NULL DEFAULT 'Không BH',
      has_warranty INTEGER NOT NULL DEFAULT 0,
      allowed_rxs TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'active',
      service_group TEXT NOT NULL DEFAULT '',
      region TEXT NOT NULL DEFAULT '🌍 Quốc tế',
      rate TEXT NOT NULL DEFAULT '98%',
      label TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      user_id INTEGER NOT NULL REFERENCES users(id),
      service_code TEXT NOT NULL,
      service_name TEXT NOT NULL,
      link TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      rxs_json TEXT NOT NULL DEFAULT '[]',
      comments_json TEXT NOT NULL DEFAULT '[]',
      unit_price REAL NOT NULL,
      discount_pct REAL NOT NULL DEFAULT 0,
      total_cost REAL NOT NULL,
      upstream_order_id TEXT NULL,
      start_count INTEGER NOT NULL DEFAULT 0,
      remains INTEGER NULL,
      status TEXT NOT NULL DEFAULT 'Đang chạy',
      has_warranty INTEGER NOT NULL DEFAULT 0,
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS deposits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id),
      gateway_tx_id TEXT NOT NULL UNIQUE,
      method TEXT NOT NULL,
      amount REAL NOT NULL,
      bonus REAL NOT NULL DEFAULT 0,
      received REAL NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id),
      subject TEXT NOT NULL,
      order_code TEXT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ticket_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_id INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
      sender_role TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS affiliate_withdrawals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id),
      amount REAL NOT NULL,
      method TEXT NOT NULL,
      bank_info TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS activities (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      content TEXT NOT NULL,
      important INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS security_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NULL REFERENCES users(id),
      event TEXT NOT NULL,
      ip TEXT NOT NULL DEFAULT '',
      user_agent TEXT NOT NULL DEFAULT '',
      meta_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id);
    CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
    CREATE INDEX IF NOT EXISTS idx_deposits_user ON deposits(user_id);
    CREATE INDEX IF NOT EXISTS idx_services_platform ON services(platform);
  `);
}

function genApiKey() {
  const crypto = require('crypto');
  return 'ntn_' + crypto.randomBytes(24).toString('hex');
}

function trySeedAdmin(d) {
  const username = String(process.env.SEED_ADMIN_USERNAME || '').trim();
  const password = String(process.env.SEED_ADMIN_PASSWORD || '');
  const email = String(process.env.SEED_ADMIN_EMAIL || '').trim()
    || (username ? `${username}@localhost` : '');

  if (!username || !password) {
    return { created: false, reason: 'skipped' };
  }
  if (password.length < 12) {
    console.warn('SEED_ADMIN_PASSWORD bị bỏ qua: cần tối thiểu 12 ký tự.');
    return { created: false, reason: 'weak_password' };
  }
  if (d.prepare('SELECT id FROM users WHERE username = ? COLLATE NOCASE').get(username)) {
    return { created: false, reason: 'exists' };
  }

  const signupBonus = Number(process.env.SIGNUP_TRIAL_BONUS || 50000);
  const info = d.prepare(`
    INSERT INTO users (username, email, password_hash, balance, monthly_deposit, api_key, is_admin)
    VALUES (?, ?, ?, ?, 0, ?, 1)
  `).run(
    username,
    email,
    bcrypt.hashSync(password, 10),
    signupBonus,
    genApiKey()
  );
  return { created: true, adminId: info.lastInsertRowid, username };
}

function seedIfEmpty() {
  const d = getDb();
  const serviceCount = d.prepare('SELECT COUNT(*) AS c FROM services').get().c;
  if (serviceCount > 0) {
    const adminSeed = trySeedAdmin(d);
    return { seeded: false, adminSeed };
  }

  const signupBonus = Number(process.env.SIGNUP_TRIAL_BONUS || 50000);
  const mockMode = String(process.env.SMM_MOCK_MODE || 'true') !== 'false';
  const upstreamUrl = process.env.UPSTREAM_API_URL || 'https://example-smm-provider.com/api/v2';
  const upstreamKey = process.env.UPSTREAM_API_KEY || '';

  const insertProvider = d.prepare(
    'INSERT INTO providers (name, api_url, api_key, status) VALUES (?, ?, ?, ?)'
  );
  const providerInfo = insertProvider.run(
    'Upstream SMM V2',
    upstreamUrl,
    mockMode ? 'MOCK_KEY' : upstreamKey,
    'active'
  );
  const providerId = providerInfo.lastInsertRowid;

  const services = buildSeedServices();
  const insertSv = d.prepare(`
    INSERT INTO services (
      code, platform, name, mode, provider_id, provider_service_id,
      cost_price, sell_price, min_qty, max_qty, speed, warranty_text,
      has_warranty, allowed_rxs, status, service_group, region, rate, label
    ) VALUES (
      @code, @platform, @name, @mode, @provider_id, @provider_service_id,
      @cost_price, @sell_price, @min_qty, @max_qty, @speed, @warranty_text,
      @has_warranty, @allowed_rxs, @status, @service_group, @region, @rate, @label
    )
  `);

  const tx = d.transaction(() => {
    for (const s of services) {
      insertSv.run({
        code: s.code,
        platform: s.platform,
        name: s.name,
        mode: s.mode,
        provider_id: providerId,
        provider_service_id: s.provider_service_id,
        cost_price: s.cost_price,
        sell_price: s.sell_price,
        min_qty: s.min_qty,
        max_qty: s.max_qty,
        speed: s.speed,
        warranty_text: s.warranty_text,
        has_warranty: s.has_warranty ? 1 : 0,
        allowed_rxs: JSON.stringify(s.allowed_rxs || []),
        status: 'active',
        service_group: s.service_group || '',
        region: s.region || '🌍 Quốc tế',
        rate: s.rate || '98%',
        label: s.label || ''
      });
    }

    const acts = [
      { content: '[Bảo mật] Kích hoạt bộ lọc AI chặn tự động link cờ bạc, lừa đảo & phishing 24/7.', important: 1 },
      { content: 'Nâng cấp tốc độ Subscribe YouTube V6 (Bảo hành 30 ngày) — chạy ngay sau 5 phút.', important: 1 },
      { content: 'Cập nhật API ngân hàng VietQR tự động cộng tiền & thưởng mốc nạp tới +8%.', important: 1 },
      { content: 'Tối ưu máy chủ Like TikTok SV10 & View TikTok SV6 đạt tỉ lệ hoàn tất 99.4%.', important: 0 },
      { content: 'Bổ sung dịch vụ Member Group V4 & Like Threads tốc độ ổn định cho đại lý.', important: 0 },
      { content: 'Ra mắt tính năng quy đổi hiển thị 9 đơn vị tiền tệ quốc tế (VND, USD, THB, EUR, JPY, KRW...).', important: 0 }
    ];
    const insertAct = d.prepare('INSERT INTO activities (content, important) VALUES (?, ?)');
    for (const a of acts) insertAct.run(a.content, a.important);
  });
  tx();

  const adminSeed = trySeedAdmin(d);

  return {
    seeded: true,
    adminSeed,
    signupBonus,
    serviceCount: services.length
  };
}

function initDb() {
  migrate();
  return seedIfEmpty();
}

function resetAndSeed() {
  require('dotenv').config({ path: path.join(ROOT, '.env') });
  if (fs.existsSync(SQLITE_PATH)) fs.unlinkSync(SQLITE_PATH);
  if (db) {
    try { db.close(); } catch (_) {}
    db = null;
  }
  const result = initDb();
  console.log('Database reset & seeded:', {
    seeded: result.seeded,
    serviceCount: result.serviceCount,
    adminCreated: !!(result.adminSeed && result.adminSeed.created)
  });
}

module.exports = {
  getDb,
  initDb,
  resetAndSeed,
  genApiKey,
  SQLITE_PATH
};
