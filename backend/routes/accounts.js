const express = require('express');
const bcrypt = require('bcrypt');
const { rateLimit } = require('express-rate-limit');
const { query, transaction } = require('../db');
const { logIn, logOut } = require('../auth');
const { HttpError } = require('../errors');
const { clean, requiredText, isEmail } = require('../validate');

const router = express.Router();

// Compared against when the email is unknown, so both cases take equally long.
const UNUSED_HASH = bcrypt.hashSync('no account has this password', 10);

const slowDownGuessing = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: Number(process.env.LOGIN_LIMIT) || 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many attempts. Try again in 15 minutes.' }
});

router.post('/register', slowDownGuessing, async (req, res) => {
  const name = requiredText(req.body.name, 'Name', 100);
  const email = clean(req.body.email).toLowerCase();
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  const role = req.body.role;
  if (!isEmail(email)) throw new HttpError(400, 'Enter a valid email address.');
  if (password.length < 8) throw new HttpError(400, 'Use a password with at least 8 characters.');
  // bcrypt ignores everything after 72 bytes.
  if (Buffer.byteLength(password) > 72) throw new HttpError(400, 'Use a shorter password.');
  if (!['student', 'tutor'].includes(role)) throw new HttpError(400, 'Choose student or tutor.');

  const hash = await bcrypt.hash(password, 10);
  let userId;
  try {
    userId = await transaction(async run => {
      const { insertId } = await run(
        'INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)',
        [name, email, hash, role]
      );
      if (role === 'tutor') await run('INSERT INTO tutor_profiles (tutor_id) VALUES (?)', [insertId]);
      return insertId;
    });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') throw new HttpError(409, 'An account with this email already exists.');
    throw error;
  }
  await logIn(res, userId);
  res.status(201).json({ message: 'Account created.', user: { userId, name, email, role } });
});

router.post('/login', slowDownGuessing, async (req, res) => {
  const email = clean(req.body.email).toLowerCase();
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  const [user] = await query('SELECT user_id, name, email, password, role FROM users WHERE email = ?', [email]);
  const matches = await bcrypt.compare(password, user ? user.password : UNUSED_HASH);
  if (!user || !matches) throw new HttpError(401, 'Incorrect email or password.');
  await logIn(res, user.user_id);
  res.json({
    message: 'Logged in.',
    user: { userId: user.user_id, name: user.name, email: user.email, role: user.role }
  });
});

router.post('/logout', async (req, res) => {
  await logOut(req, res);
  res.json({ message: 'Logged out.' });
});

// demo tells the pages to offer the demo logins. Only the public demo has CRON_SECRET.
router.get('/me', (req, res) => res.json({ user: req.user, demo: Boolean(process.env.CRON_SECRET) }));

module.exports = router;
