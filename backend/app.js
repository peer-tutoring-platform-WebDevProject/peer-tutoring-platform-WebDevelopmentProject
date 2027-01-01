const express = require('express');
const helmet = require('helmet');
const path = require('path');
const { query } = require('./db');
const { loadUser } = require('./auth');

const app = express();

// Set TRUST_PROXY=1 behind a host's load balancer, so that login limits count
// each visitor instead of the balancer. Vercel always has one.
const proxies = Number(process.env.TRUST_PROXY || (process.env.VERCEL ? 1 : 0));
if (proxies) app.set('trust proxy', proxies);

app.use(helmet({
  contentSecurityPolicy: { directives: { upgradeInsecureRequests: null } }
}));
app.use(express.static(path.join(__dirname, '..', 'public')));

app.get('/api/health', async (_req, res) => {
  try {
    await query('SELECT 1');
    res.json({ status: 'ok' });
  } catch {
    res.status(503).json({ status: 'error', message: 'Database unavailable.' });
  }
});

// Only JSON bodies are read. Another site can't send those from a form, which
// together with the SameSite cookie blocks cross-site requests.
app.use('/api', express.json({ limit: '20kb' }), (req, _res, next) => {
  req.body ??= {};
  next();
}, loadUser);
app.use('/api', require('./routes/accounts'));
app.use('/api', require('./routes/tutors'));
app.use('/api', require('./routes/sessions'));
app.use('/api', require('./routes/demo'));
app.use('/api', (_req, res) => res.status(404).json({ message: 'API route not found.' }));

app.use((error, _req, res, _next) => {
  const status = error.status || 500;
  if (status >= 500) console.error(error);
  res.status(status).json({ message: status < 500 ? error.message : 'Something went wrong. Try again.' });
});

module.exports = app;
