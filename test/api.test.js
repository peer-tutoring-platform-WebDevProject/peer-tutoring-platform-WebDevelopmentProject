// Runs the real server against a real MySQL database. It uses its own
// database, peer_tutoring_test, and never touches the one in backend/.env.
process.env.DB_NAME = 'peer_tutoring_test';
process.env.LOGIN_LIMIT = '1000';

const { test, before, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../backend/app');
const { pool, query } = require('../backend/db');
const { setup, daysFromNow, dateOn } = require('../scripts/database');

const MONDAY = dateOn(1);
const PASSWORD = 'correct horse';
let server, base;

/** A browser that keeps its own login cookie. */
function browser() {
  let cookie = '';
  return async (method, path, body) => {
    const response = await fetch(base + path, {
      method,
      headers: { cookie, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body && JSON.stringify(body)
    });
    const set = response.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    return { status: response.status, body: await response.json(), setCookie: set };
  };
}

async function signUp(name, role) {
  const send = browser();
  const { status, body } = await send('POST', '/api/register', {
    name, role, email: `${name.toLowerCase()}@example.edu`, password: PASSWORD
  });
  assert.equal(status, 201);
  send.id = body.user.userId;
  return send;
}

async function signUpTutor(name, hours = [{ weekday: 1, start: '15:00', end: '18:00' }]) {
  const tutor = await signUp(name, 'tutor');
  const saved = await tutor('PUT', '/api/me/profile', { subject: 'Calculus', experience: 'Math major', hours });
  assert.equal(saved.status, 200);
  return tutor;
}

const request = (student, tutor, changes = {}) => student('POST', '/api/sessions', {
  tutorId: tutor.id, subject: 'Calculus', date: MONDAY, time: '15:00', duration: 60, ...changes
});
const setStatus = (person, sessionId, status) => person('PATCH', `/api/sessions/${sessionId}/status`, { status });
const moveToPast = sessionId => query(
  'UPDATE sessions SET session_date = ? WHERE session_id = ?', [daysFromNow(-7), sessionId]
);

before(async () => {
  await setup({ reset: true });
  server = app.listen(0);
  await new Promise(resolve => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
beforeEach(() => query('DELETE FROM users'));
after(async () => {
  server.close();
  await pool.end();
});

test('signs people up, in and out', async () => {
  const ana = await signUp('Ana', 'student');
  assert.equal((await ana('GET', '/api/me')).body.user.name, 'Ana');
  await ana('POST', '/api/logout');
  assert.equal((await ana('GET', '/api/me')).body.user, null);
  assert.equal((await ana('POST', '/api/login', { email: 'ana@example.edu', password: 'wrong' })).status, 401);
  const login = await ana('POST', '/api/login', { email: 'ANA@example.edu', password: PASSWORD });
  assert.equal(login.status, 200);
  assert.match(login.setCookie, /HttpOnly/);
  assert.match(login.setCookie, /SameSite=Lax/);
  assert.equal(login.body.user.password, undefined);
});

test('logging out ends the login on the server, not only in the browser', async () => {
  const ana = await signUp('Ana', 'student');
  const { setCookie } = await ana('POST', '/api/login', { email: 'ana@example.edu', password: PASSWORD });
  await ana('POST', '/api/logout');
  const replay = await fetch(`${base}/api/me`, { headers: { cookie: setCookie.split(';')[0] } });
  assert.equal((await replay.json()).user, null);
});

test('refuses bad and duplicate registrations', async () => {
  await signUp('Ana', 'student');
  const good = { name: 'B', email: 'b@example.edu', password: PASSWORD, role: 'student' };
  for (const [change, status] of [
    [{ email: 'ANA@example.edu' }, 409], [{ email: 'nope' }, 400], [{ password: 'short' }, 400],
    [{ role: 'admin' }, 400], [{ name: ' ' }, 400]
  ]) {
    assert.equal((await browser()('POST', '/api/register', { ...good, ...change })).status, status);
  }
});

test('private routes need a login and the right role', async () => {
  const visitor = browser();
  const tutor = await signUpTutor('Tess');
  const student = await signUp('Ana', 'student');
  assert.equal((await visitor('GET', '/api/me/sessions')).status, 401);
  assert.equal((await request(visitor, tutor)).status, 401);
  assert.equal((await request(tutor, tutor)).status, 403);
  assert.equal((await student('PUT', '/api/me/profile', {})).status, 403);
});

test('public tutor pages never include an email address', async () => {
  const tutor = await signUpTutor('Tess');
  const visitor = browser();
  const list = await visitor('GET', '/api/tutors');
  const page = await visitor('GET', `/api/tutors/${tutor.id}`);
  assert.equal(list.body.length, 1);
  assert.equal(page.body.name, 'Tess');
  assert.doesNotMatch(JSON.stringify([list.body, page.body]), /@example\.edu/);
});

test('search matches text and day, and treats % as an ordinary character', async () => {
  await signUpTutor('Tess');
  const visitor = browser();
  const count = async qs => (await visitor('GET', `/api/tutors?${qs}`)).body.length;
  assert.equal(await count('search=calc'), 1);
  assert.equal(await count('search=poetry'), 0);
  assert.equal(await count('search=%25'), 0);
  assert.equal(await count('day=1'), 1);
  assert.equal(await count('day=2'), 0);
});

test('refuses weekly hours that make no sense', async () => {
  const tutor = await signUpTutor('Tess');
  for (const hours of [
    [], 'mornings', [null],
    [{ weekday: 7, start: '10:00', end: '11:00' }],
    [{ weekday: 1, start: '11:00', end: '10:00' }],
    [{ weekday: 1, start: '10:10', end: '11:00' }],
    [{ weekday: 1, start: '10:00', end: '12:00' }, { weekday: 1, start: '11:00', end: '13:00' }]
  ]) {
    const { status } = await tutor('PUT', '/api/me/profile', { subject: 'Calculus', experience: 'x', hours });
    assert.equal(status, 400, JSON.stringify(hours));
  }
  assert.equal((await tutor('GET', `/api/tutors/${tutor.id}`)).body.hours.length, 1);
});

test('booking a time closes it for others, and cancelling opens it again', async () => {
  const tutor = await signUpTutor('Tess');
  const [ana, ben] = [await signUp('Ana', 'student'), await signUp('Ben', 'student')];
  const open = async () => (await ben('GET', `/api/tutors/${tutor.id}/slots?date=${MONDAY}&duration=60`)).body.slots;

  const { status, body } = await request(ana, tutor);
  assert.equal(status, 201);
  assert.deepEqual(await open(), ['16:00', '16:30', '17:00']);
  assert.equal((await request(ben, tutor, { time: '15:30' })).status, 409);
  assert.equal((await setStatus(ana, body.sessionId, 'cancelled')).status, 200);
  assert.equal((await request(ben, tutor, { time: '15:30' })).status, 201);
});

test('only times inside the weekly hours can be booked', async () => {
  const tutor = await signUpTutor('Tess');
  const ana = await signUp('Ana', 'student');
  for (const [change, status] of [
    [{ time: '14:00' }, 409], [{ time: '17:30' }, 409], [{ time: '15:10' }, 409], [{ date: dateOn(2) }, 409],
    [{ date: dateOn(1, -1) }, 409], [{ date: '2027-02-30' }, 400], [{ duration: 45 }, 400], [{ tutorId: ana.id }, 404]
  ]) {
    assert.equal((await request(ana, tutor, change)).status, status, JSON.stringify(change));
  }
});

test('ten students asking for one time at once get exactly one booking', async () => {
  const tutor = await signUpTutor('Tess');
  const students = [];
  for (let i = 0; i < 10; i++) students.push(await signUp(`Student${i}`, 'student'));
  const statuses = (await Promise.all(students.map(s => request(s, tutor)))).map(r => r.status);
  assert.deepEqual(statuses.sort(), [201, ...Array(9).fill(409)]);
});

test('a student cannot be in two sessions at once', async () => {
  const [tess, tim] = [await signUpTutor('Tess'), await signUpTutor('Tim')];
  const ana = await signUp('Ana', 'student');
  assert.equal((await request(ana, tess)).status, 201);
  const clash = await request(ana, tim, { time: '15:30' });
  assert.equal(clash.status, 409);
  assert.match(clash.body.message, /already have a session/);
});

test('people see and change only their own sessions', async () => {
  const [tess, tim] = [await signUpTutor('Tess'), await signUpTutor('Tim')];
  const [ana, ben] = [await signUp('Ana', 'student'), await signUp('Ben', 'student')];
  const { sessionId } = (await request(ana, tess)).body;
  assert.equal((await ben('GET', '/api/me/sessions')).body.length, 0);
  assert.equal((await setStatus(tim, sessionId, 'accepted')).status, 404);
  assert.equal((await setStatus(ben, sessionId, 'cancelled')).status, 404);
  assert.equal((await setStatus(ana, sessionId, 'accepted')).status, 403);
});

test('emails are shared once the tutor accepts', async () => {
  const tutor = await signUpTutor('Tess');
  const ana = await signUp('Ana', 'student');
  const { sessionId } = (await request(ana, tutor)).body;
  const seen = async () => [
    (await ana('GET', '/api/me/sessions')).body[0].tutor_email,
    (await tutor('GET', '/api/me/sessions')).body[0].student_email
  ];
  assert.deepEqual(await seen(), [null, null]);
  await setStatus(tutor, sessionId, 'accepted');
  assert.deepEqual(await seen(), ['tess@example.edu', 'ana@example.edu']);
});

test('a session moves only through the allowed statuses', async () => {
  const tutor = await signUpTutor('Tess');
  const ana = await signUp('Ana', 'student');
  const { sessionId } = (await request(ana, tutor)).body;
  assert.equal((await setStatus(tutor, sessionId, 'toString')).status, 400);
  assert.equal((await setStatus(tutor, sessionId, 'completed')).status, 409);
  assert.equal((await setStatus(tutor, sessionId, 'accepted')).status, 200);
  assert.equal((await setStatus(tutor, sessionId, 'completed')).status, 409, 'it has not started');
  await moveToPast(sessionId);
  assert.equal((await setStatus(ana, sessionId, 'cancelled')).status, 409, 'it has started');
  assert.equal((await setStatus(tutor, sessionId, 'completed')).status, 200);
  assert.equal((await setStatus(tutor, sessionId, 'accepted')).status, 409);
});

test('reviews need a completed session and update the average', async () => {
  const tutor = await signUpTutor('Tess');
  const ana = await signUp('Ana', 'student');
  const review = rating => ana('POST', '/api/reviews', { tutorId: tutor.id, rating, comment: 'Clear' });
  const { sessionId } = (await request(ana, tutor)).body;
  assert.equal((await review(5)).status, 403);
  await setStatus(tutor, sessionId, 'accepted');
  await moveToPast(sessionId);
  await setStatus(tutor, sessionId, 'completed');
  assert.equal((await review(4.5)).status, 400);
  assert.equal((await review(5)).status, 201);
  assert.equal((await review(1)).status, 201);
  const page = (await ana('GET', `/api/tutors/${tutor.id}`)).body;
  assert.deepEqual([page.rating, page.review_count, page.reviews.length], [1, 1, 1]);
});

test('serves the site but not the code behind it', async () => {
  const status = async path => (await fetch(base + path)).status;
  assert.equal(await status('/tutors.html'), 200);
  assert.equal(await status('/backend/server.js'), 404);
  assert.equal(await status('/database/schema.sql'), 404);
  assert.equal(await status('/package.json'), 404);
});

test('broken JSON gets a clear 400', async () => {
  const response = await fetch(`${base}/api/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{'
  });
  assert.equal(response.status, 400);
});

test('resets the demo only for the nightly job', async () => {
  await signUp('Visitor', 'student');
  const reset = async authorization => (await fetch(`${base}/api/reset-demo`, { headers: { authorization } })).status;
  const names = async () => (await query('SELECT name FROM users')).map(u => u.name);

  assert.equal(await reset('Bearer undefined'), 404); // Off without CRON_SECRET.
  process.env.CRON_SECRET = 'nightly secret';
  try {
    assert.equal(await reset('Bearer wrong'), 404);
    assert.deepEqual(await names(), ['Visitor']);
    assert.equal(await reset('Bearer nightly secret'), 200);
  } finally {
    delete process.env.CRON_SECRET;
  }
  assert.ok((await names()).includes('Maya Okafor'));
  assert.ok(!(await names()).includes('Visitor'));
});
