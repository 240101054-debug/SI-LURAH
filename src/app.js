const express = require('express');
const helmet = require('helmet');
const path = require('node:path');
const publicRoutes = require('./modules/public/routes');
const whatsappRoutes = require('./modules/whatsapp/routes');
const adminRoutes = require('./modules/admin/routes');
const signingRoutes = require('./modules/signing/routes');
const store = require('./repositories/store');

const app = express();

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use(helmet({ contentSecurityPolicy: false, hsts: process.env.APP_ENV === 'production' }));
app.use(express.urlencoded({ extended: false, limit: '100kb' }));
app.use(express.json({
  limit: '15mb',
  verify(req, res, buffer) {
    req.rawBody = buffer;
  },
}));
app.use(express.static(path.join(__dirname, '../public')));
app.use('/vendor/bootstrap', express.static(path.join(__dirname, '../node_modules/bootstrap/dist')));

app.get('/health', async (req, res) => {
  try {
    const health = await store.health();
    res.json({ ok: true, service: 'sikelurah', ...health });
  } catch (error) {
    res.status(503).json({ ok: false, service: 'sikelurah', database: false });
  }
});

app.use(publicRoutes);
app.use(whatsappRoutes);
app.use(adminRoutes);
app.use(signingRoutes);

app.use((req, res) => {
  res.status(404).render('pages/not-found', { title: 'Tidak ditemukan' });
});

// eslint-disable-next-line no-unused-vars
app.use((error, req, res, next) => {
  console.error(error);
  res.status(500).render('pages/simple', {
    title: 'Terjadi kesalahan',
    heading: 'Terjadi kesalahan',
    body: 'Permintaan belum dapat diproses. Silakan coba lagi atau hubungi petugas.',
  });
});

module.exports = app;
