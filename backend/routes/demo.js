const crypto = require('crypto');
const express = require('express');
const { HttpError } = require('../errors');
const { resetDemo } = require('../../scripts/database');

const router = express.Router();
const digest = text => crypto.createHash('sha256').update(text).digest();

// The public demo starts over every night. Vercel calls this with CRON_SECRET,
// and without that setting the route is off, so nobody else can wipe the data.
router.get('/reset-demo', async (req, res) => {
  const secret = process.env.CRON_SECRET;
  const sent = req.get('authorization') || '';
  if (!secret || !crypto.timingSafeEqual(digest(sent), digest(`Bearer ${secret}`))) {
    throw new HttpError(404, 'API route not found.');
  }
  await resetDemo();
  res.json({ message: 'Demo data reset.' });
});

module.exports = router;
