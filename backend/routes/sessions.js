const express = require('express');
const { query, transaction } = require('../db');
const { requireUser } = require('../auth');
const { HttpError } = require('../errors');
const { DURATIONS, hasStarted, openSlots } = require('../slots');
const validate = require('../validate');

const router = express.Router();

router.post('/sessions', requireUser('student'), async (req, res) => {
  const studentId = req.user.userId;
  const tutorId = validate.id(req.body.tutorId, 'tutor');
  const subject = validate.requiredText(req.body.subject, 'Subject', 100);
  const date = validate.date(req.body.date);
  const time = validate.clean(req.body.time);
  const duration = Number(req.body.duration);
  const notes = validate.clean(req.body.notes).slice(0, 1000) || null;
  if (!DURATIONS.includes(duration)) throw new HttpError(400, 'Choose a valid session length.');

  const sessionId = await transaction(async run => {
    // Locking both people makes simultaneous requests wait their turn, so two
    // students can't both be told that the same time is free.
    const people = await run(
      'SELECT user_id, role FROM users WHERE user_id IN (?, ?) ORDER BY user_id FOR UPDATE', [studentId, tutorId]
    );
    if (!people.some(p => p.user_id === tutorId && p.role === 'tutor')) throw new HttpError(404, 'Tutor not found.');

    const hours = await run('SELECT weekday, start_time, end_time FROM weekly_hours WHERE tutor_id = ?', [tutorId]);
    const active = await run(
      `SELECT tutor_id, student_id, session_time, duration_minutes FROM sessions
       WHERE session_date = ? AND status IN ('pending', 'accepted') AND (tutor_id = ? OR student_id = ?)`,
      [date, tutorId, studentId]
    );
    const isFree = busy => openSlots({ date, duration, hours, busy }).includes(time);
    if (!isFree(active.filter(s => s.tutor_id === tutorId))) {
      throw new HttpError(409, 'That time is no longer open. Choose another one.');
    }
    if (!isFree(active)) throw new HttpError(409, 'You already have a session at that time.');

    const { insertId } = await run(
      `INSERT INTO sessions (student_id, tutor_id, subject, session_date, session_time, duration_minutes, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [studentId, tutorId, subject, date, time, duration, notes]
    );
    return insertId;
  });
  res.status(201).json({ message: 'Session requested.', sessionId });
});

// Contact details are shared only once a tutor has accepted.
router.get('/me/sessions', requireUser(), async (req, res) => {
  const mine = req.user.role === 'student' ? 's.student_id' : 's.tutor_id';
  const rows = await query(
    `SELECT s.session_id, s.tutor_id, s.subject, s.session_date, TIME_FORMAT(s.session_time, '%H:%i') AS session_time,
            s.duration_minutes, s.status, s.notes, t.name AS tutor_name, st.name AS student_name,
            IF(s.status IN ('accepted', 'completed'), t.email, NULL) AS tutor_email,
            IF(s.status IN ('accepted', 'completed'), st.email, NULL) AS student_email,
            EXISTS (SELECT 1 FROM reviews r WHERE r.student_id = s.student_id AND r.tutor_id = s.tutor_id) AS reviewed
     FROM sessions s JOIN users t ON t.user_id = s.tutor_id JOIN users st ON st.user_id = s.student_id
     WHERE ${mine} = ? ORDER BY s.session_date, s.session_time`, [req.user.userId]
  );
  res.json(rows.map(s => ({
    ...s,
    reviewed: Boolean(s.reviewed),
    started: hasStarted(s.session_date, s.session_time)
  })));
});

// Who may move a session to a status, from which statuses, and when.
const CHANGES = {
  accepted: { roles: ['tutor'], from: ['pending'], when: 'before' },
  declined: { roles: ['tutor'], from: ['pending'] },
  completed: { roles: ['tutor'], from: ['accepted'], when: 'after' },
  cancelled: { roles: ['student', 'tutor'], from: ['pending', 'accepted'], when: 'before' }
};

router.patch('/sessions/:sessionId/status', requireUser(), async (req, res) => {
  const sessionId = validate.id(req.params.sessionId, 'session');
  const status = validate.clean(req.body.status);
  const change = Object.hasOwn(CHANGES, status) ? CHANGES[status] : null;
  if (!change) throw new HttpError(400, 'Choose a valid status.');
  if (!change.roles.includes(req.user.role)) throw new HttpError(403, `Only the tutor can mark a session ${status}.`);

  await transaction(async run => {
    const [session] = await run(
      `SELECT status, session_date, session_time FROM sessions
       WHERE session_id = ? AND ${req.user.role === 'tutor' ? 'tutor_id' : 'student_id'} = ? FOR UPDATE`,
      [sessionId, req.user.userId]
    );
    if (!session) throw new HttpError(404, 'Session not found.');
    if (!change.from.includes(session.status)) {
      throw new HttpError(409, `A ${session.status} session can't be marked ${status}.`);
    }
    const started = hasStarted(session.session_date, session.session_time);
    if (change.when === 'before' && started) throw new HttpError(409, 'This session has already started.');
    if (change.when === 'after' && !started) throw new HttpError(409, "This session hasn't started yet.");
    await run('UPDATE sessions SET status = ? WHERE session_id = ?', [status, sessionId]);
  });
  res.json({ message: `Session ${status}.` });
});

router.post('/reviews', requireUser('student'), async (req, res) => {
  const tutorId = validate.id(req.body.tutorId, 'tutor');
  const rating = Number(req.body.rating);
  const comment = validate.requiredText(req.body.comment, 'Review', 1000);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new HttpError(400, 'Choose a rating from 1 to 5.');
  const [completed] = await query(
    `SELECT session_id FROM sessions WHERE student_id = ? AND tutor_id = ? AND status = 'completed' LIMIT 1`,
    [req.user.userId, tutorId]
  );
  if (!completed) throw new HttpError(403, 'You can review a tutor after a completed session.');
  await query(
    `INSERT INTO reviews (student_id, tutor_id, rating, comment) VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE rating = VALUES(rating), comment = VALUES(comment), created_at = CURRENT_TIMESTAMP`,
    [req.user.userId, tutorId, rating, comment]
  );
  res.status(201).json({ message: 'Review saved.' });
});

module.exports = router;
