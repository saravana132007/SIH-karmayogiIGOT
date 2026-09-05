const express = require('express');
const QRCode = require('qrcode');

const router = express.Router();

router.get('/privacy', (req, res) => {
  res.render('static/privacy', { title: 'Privacy Policy' });
});

router.get('/terms', (req, res) => {
  res.render('static/terms', { title: 'Terms of Use' });
});

router.get('/accessibility', (req, res) => {
  res.render('static/accessibility', { title: 'Accessibility Statement' });
});

router.get('/sitemap', (req, res) => {
  res.render('static/sitemap', { title: 'Sitemap' });
});

router.get('/share', async (req, res) => {
  const host = req.headers.host || 'localhost:4000';
  const protocol = req.headers['x-forwarded-proto'] || req.protocol || 'http';
  const url = `${protocol}://${host}`;
  try {
    const qr = await QRCode.toDataURL(url, {
      width: 240,
      margin: 2,
      color: { dark: '#1B2A4A', light: '#FFFFFF' },
    });
    res.render('share', {
      title: 'Share this Platform',
      url,
      qr,
    });
  } catch (err) {
    res.render('share', {
      title: 'Share this Platform',
      url,
      qr: '',
    });
  }
});

module.exports = router;
