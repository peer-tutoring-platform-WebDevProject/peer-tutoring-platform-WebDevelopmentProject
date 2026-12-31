const express = require('express');
const { query, transaction } = require('../db');
const { requireUser } = require('../auth');
const { HttpError } = require('../errors');
const { DURATIONS, openSlots, toMinutes } = require('../slots');
const validate = require('../validate');

const router = express.Router();

const TUTOR = `
  SELECT u.user_id AS tutor_id, u.name, p.subject, p.experience,
         (SELECT ROUND(AVG(r.rating), 1) FROM reviews r WHERE r.tutor_id = u.user_id) AS rating,
         (SELECT COUNT(*) FROM reviews r WHERE r.tutor_id = u.user_id) AS review_count
  FROM users u JOIN tutor_profiles p ON p.tutor_id = u.user_id
  WHERE u.role = 'tutor'`;

const withNumericRating = tutor => ({ ...tutor, rating: tutor.rating === null ? null : Number(tutor.rating) });

const hoursOf = tutorIds => tutorIds.length ? query(
  `SELECT tutor_id, weekday, TIME_FORMAT(start_time, '%H:%i') AS start_time, TIME_FORMAT(end_time, '%H:%i') AS end_time
   FROM weekly_hours WHERE tutor_id IN (?) ORDER BY weekday, start_time`, [tutorIds]
) : [];

// Tutors appear in the list once they have filled in their profile.
router.get('/tutors', async (req, res) => {
  const search = validate.clean(req.query.search);
  const day = /^[0-6]$/.test(req.query.day) ? Number(req.query.day) : null;
  const like = `%${search.replace(/[\\%_]/g, '\\$&')}%`;
  let sql = `${TUTOR} AND p.subject IS NOT NULL AND (u.name LIKE ? OR p.subject LIKE ? OR p.experience LIKE ?)`;
  const params = [like, like, like];
  if (day !== null) {
    sql += ' AND EXISTS (SELECT 1 FROM weekly_hours h WHERE h.tutor_id = u.user_id AND h.weekday = ?)';
    params.push(day);
  }
  const tutors = await query(`${sql} ORDER BY u.name`, params);
  const hours = await hoursOf(tutors.map(t => t.tutor_id));
  res.json(tutors.map(t => ({
    ...withNumericRating(t),
    hours: hours.filter(h => h.tutor_id === t.tutor_id)
  })));
});

router.get('/tutors/:tutorId', async (req, res) => {
  const tutorId = validate.id(req.params.tutorId, 'tutor');
  const [tutor] = await query(`${TUTOR} AND u.user_id = ?`, [tutorId]);
  if (!tutor) throw new HttpError(404, 'Tutor not found.');
  const reviews = await query(
    `SELECT r.review_id, r.rating, r.comment, r.created_at, u.name AS student_name
     FROM reviews r JOIN users u ON u.user_id = r.student_id
     WHERE r.tutor_id = ? ORDER BY r.created_at DESC, r.review_id DESC`, [tutorId]
  );
  res.json({ ...withNumericRating(tutor), hours: await hoursOf([tutorId]), reviews });
});

router.get('/tutors/:tutorId/slots', async (req, res) => {
  const tutorId = validate.id(req.params.tutorId, 'tutor');
  const date = validate.date(req.query.date);
  const duration = Number(req.query.duration);
  if (!DURATIONS.includes(duration)) throw new HttpError(400, 'Choose a valid session length.');
  const busy = await query(
    `SELECT session_time, duration_minutes FROM sessions
     WHERE tutor_id = ? AND session_date = ? AND status IN ('pending', 'accepted')`, [tutorId, date]
  );
  res.json({ slots: openSlots({ date, duration, hours: await hoursOf([tutorId]), busy }) });
});

/** Checks weekly hours sent by a tutor and returns them ready to save. */
function readHours(input) {
  if (!Array.isArray(input) || !input.length) throw new HttpError(400, 'Add at least one block of weekly hours.');
  if (input.length > 28) throw new HttpError(400, 'That is too many blocks of hours.');
  const time = /^([01]\d|2[0-3]):(00|30)$/;
  const hours = input.map(block => {
    const { weekday, start, end } = block || {};
    if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6) throw new HttpError(400, 'Choose a valid day.');
    if (!time.test(start) || !time.test(end)) throw new HttpError(400, 'Hours must start and end on the hour or half hour.');
    if (toMinutes(start) >= toMinutes(end)) throw new HttpError(400, 'Each block of hours must end after it starts.');
    return { weekday, start, end };
  });
  hours.sort((a, b) => a.weekday - b.weekday || toMinutes(a.start) - toMinutes(b.start));
  if (hours.some((h, i) => i && h.weekday === hours[i - 1].weekday && h.start < hours[i - 1].end)) {
    throw new HttpError(400, 'Two blocks of hours on the same day overlap.');
  }
  return hours;
}

router.put('/me/profile', requireUser('tutor'), async (req, res) => {
  const subject = validate.requiredText(req.body.subject, 'Subject', 100);
  const experience = validate.requiredText(req.body.experience, 'Experience', 500);
  const hours = readHours(req.body.hours);
  const tutorId = req.user.userId;
  await transaction(async run => {
    // The same lock that booking takes, so hours can't change halfway through one.
    await run('SELECT user_id FROM users WHERE user_id = ? FOR UPDATE', [tutorId]);
    await run('UPDATE tutor_profiles SET subject = ?, experience = ? WHERE tutor_id = ?', [subject, experience, tutorId]);
    await run('DELETE FROM weekly_hours WHERE tutor_id = ?', [tutorId]);
    await run('INSERT INTO weekly_hours (tutor_id, weekday, start_time, end_time) VALUES ?',
      [hours.map(h => [tutorId, h.weekday, h.start, h.end])]);
  });
  res.json({ message: 'Profile saved.' });
});

module.exports = router;
