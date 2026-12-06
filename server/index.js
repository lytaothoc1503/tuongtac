'use strict';

const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const dotenv = require('dotenv');

dotenv.config({ path: path.join(__dirname, '..', '.env') });

const { initDb } = require('./db');
const { assertJwtSecret } = require('./middleware/auth');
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

// Static frontend (keep existing UI untouched)
app.use(express.static(ROOT, {
  extensions: ['html'],
  setHeaders(res, filePath) {
    if (filePath.endsWith('.html')) {
      res.setHeader('Cache-Control', 'no-store');
    }
  }
}));

app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/')) return next();
  res.sendFile(path.join(ROOT, 'index.html'));
});

assertJwtSecret();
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
