const crypto = require('crypto');
const { query } = require('./db');
const { HttpError } = require('./errors');

const COOKIE = 'peer_tutoring_login';
const LOGIN_DAYS = 7;
const cookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
  path: '/'
};

const hashToken = token => crypto.createHash('sha256').update(token).digest('hex');

function readToken(req) {
  for (const pair of (req.headers.cookie || '').split(';')) {
    const [name, value] = pair.trim().split('=');
    if (name === COOKIE) return value || null;
  }
  return null;
}

async function logIn(res, userId) {
  const token = crypto.randomBytes(32).toString('hex');
  await query('DELETE FROM logins WHERE expires_at < UTC_TIMESTAMP()');
  await query(
    'INSERT INTO logins (token_hash, user_id, expires_at) VALUES (?, ?, UTC_TIMESTAMP() + INTERVAL ? DAY)',
    [hashToken(token), userId, LOGIN_DAYS]
  );
  res.cookie(COOKIE, token, { ...cookieOptions, maxAge: LOGIN_DAYS * 24 * 60 * 60 * 1000 });
}

async function logOut(req, res) {
  const token = readToken(req);
  if (token) await query('DELETE FROM logins WHERE token_hash = ?', [hashToken(token)]);
  res.clearCookie(COOKIE, cookieOptions);
}

/** Sets req.user from the login cookie, or null when nobody is signed in. */
async function loadUser(req, _res, next) {
  const token = readToken(req);
  const rows = token ? await query(
    `SELECT u.user_id AS userId, u.name, u.email, u.role
     FROM logins l JOIN users u ON u.user_id = l.user_id
     WHERE l.token_hash = ? AND l.expires_at > UTC_TIMESTAMP()`,
    [hashToken(token)]
  ) : [];
  req.user = rows[0] || null;
  next();
}

/** Allows only signed-in people and, when a role is given, only that role. */
const requireUser = role => (req, _res, next) => {
  if (!req.user) throw new HttpError(401, 'Log in to continue.');
  if (role && req.user.role !== role) throw new HttpError(403, `Only a ${role} account can do this.`);
  next();
};

module.exports = { loadUser, logIn, logOut, requireUser };
