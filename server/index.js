'use strict';

const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const dotenv = require('dotenv');

dotenv.config({ path: path.join(__dirname, '..', '.env') });

const { initDb } = require('./db');
const { ensureJwtSecret } = require('./middleware/auth');
const { startOrderSyncCron } = require('./jobs/orderSyncCron');

const authRoutes = require('./routes/auth');
const accountRoutes = require('./routes/account');
const servicesRoutes = require('./routes/services');
const ordersRoutes = require('./routes/orders');
const paymentsRoutes = require('./routes/payments');
const resellerRoutes = require('./routes/resellerApiV2');
const ticketsRoutes = require('./routes/tickets');
const affiliateRoutes = require('./routes/affiliate');
const adminRoutes = require('./routes/admin');

const app = express();
const PORT = Number(process.env.PORT || 3000);
const ROOT = path.join(__dirname, '..');
const PUBLIC_HTML = new Set(['index.html', 'tang-like.html']);

app.set('trust proxy', 1);
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false
}));
app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

app.use('/api/', rateLimit({
  windowMs: 60 * 1000,
  max: 180,
  standardHeaders: true,
  legacyHeaders: false
}));

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'nhat-tinh-ngao',
    mock: String(process.env.SMM_MOCK_MODE || 'true') !== 'false',
    time: new Date().toISOString()
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/account', accountRoutes);
app.use('/api/services', servicesRoutes);
app.use('/api/orders', ordersRoutes);
app.use('/api/payments', paymentsRoutes);
app.post('/api/webhooks/sepay', paymentsRoutes.sepayWebhookHandler);
app.use('/api/v2', resellerRoutes);
app.use('/api/tickets', ticketsRoutes);
app.use('/api/affiliate', affiliateRoutes);
app.use('/api/admin', adminRoutes);

// Never expose private paths (DB, source, env, deps)
app.use((req, res, next) => {
  const p = String(req.path || '').toLowerCase();
  if (
    p.startsWith('/data') ||
    p.startsWith('/var') ||
    p.startsWith('/server') ||
    p.startsWith('/node_modules') ||
    p.startsWith('/.env') ||
    p.startsWith('/package') ||
    p.endsWith('.sqlite') ||
    p.endsWith('.sqlite-wal') ||
    p.endsWith('.sqlite-shm') ||
    p.endsWith('.db') ||
    p.endsWith('.env') ||
    p.endsWith('.md') ||
    p.endsWith('.lock')
  ) {
    return res.status(404).end();
  }
  next();
});

function sendHtml(res, fileName) {
  res.setHeader('Cache-Control', 'no-store');
  res.sendFile(path.join(ROOT, fileName));
}

app.get('/', (_req, res) => sendHtml(res, 'index.html'));
app.get('/index.html', (_req, res) => sendHtml(res, 'index.html'));
app.get('/tang-like.html', (_req, res) => sendHtml(res, 'tang-like.html'));

app.use('/js', express.static(path.join(ROOT, 'js'), {
  fallthrough: false,
  index: false,
  dotfiles: 'deny'
}));
app.use('/assets', express.static(path.join(ROOT, 'assets'), {
  fallthrough: false,
  index: false,
  dotfiles: 'deny'
}));

app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/')) return next();
  const base = path.basename(req.path);
  if (PUBLIC_HTML.has(base) && fs.existsSync(path.join(ROOT, base))) {
    return sendHtml(res, base);
  }
  return sendHtml(res, 'index.html');
});

ensureJwtSecret();
const seedInfo = initDb();
startOrderSyncCron();

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Nhật Tinh Ngao server listening on http://0.0.0.0:${PORT}`);
  console.log(`SMM_MOCK_MODE=${process.env.SMM_MOCK_MODE}`);
  if (seedInfo && seedInfo.seeded) {
    console.log(`Seeded ${seedInfo.serviceCount} services.`);
  }
  if (seedInfo && seedInfo.adminSeed && seedInfo.adminSeed.created) {
    console.log('Admin account created from SEED_ADMIN_* env (password not logged).');
  }
});
