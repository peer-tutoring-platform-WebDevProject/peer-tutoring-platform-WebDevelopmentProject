const express = require('express');
const path = require('path');
const bcrypt = require('bcrypt');
const db = require('./db');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const query = (sql, params = []) => new Promise((resolve, reject) => db.query(sql, params, (e, rows) => e ? reject(e) : resolve(rows)));
const clean = value => String(value || '').trim();
const validEmail = email => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, '..')));

app.get('/api/health', async (_req, res) => {
  try { await query('SELECT 1'); res.json({ status: 'ok' }); }
  catch { res.status(503).json({ status: 'error', message: 'Database unavailable.' }); }
});

app.post('/api/register', async (req, res) => {
  const name = clean(req.body.name);
  const email = clean(req.body.email).toLowerCase();
  const password = String(req.body.password || '');
  const role = clean(req.body.role);
  if (!name || !validEmail(email) || password.length < 6 || !['student', 'tutor'].includes(role)) return res.status(400).json({ message: 'Enter a valid name, email, password, and account type.' });
  try {
    if ((await query('SELECT user_id FROM users WHERE email = ?', [email])).length) return res.status(409).json({ message: 'An account with this email already exists.' });
    const hash = await bcrypt.hash(password, 10);
    const result = await query('INSERT INTO users (name,email,password,role) VALUES (?,?,?,?)', [name, email, hash, role]);
    if (role === 'tutor') await query('INSERT INTO tutor_profiles (tutor_id,subject,experience,availability) VALUES (?,NULL,NULL,NULL)', [result.insertId]);
    res.status(201).json({ message: 'Registration successful.' });
  } catch (error) { console.error(error); res.status(500).json({ message: 'Unable to register.' }); }
});

app.post('/api/login', async (req, res) => {
  const email = clean(req.body.email).toLowerCase();
  const password = String(req.body.password || '');
  if (!email || !password) return res.status(400).json({ message: 'Email and password are required.' });
  try {
    const rows = await query('SELECT user_id,name,email,password,role FROM users WHERE email = ?', [email]);
    if (!rows.length || !(await bcrypt.compare(password, rows[0].password))) return res.status(401).json({ message: 'Incorrect email or password.' });
    const user = rows[0];
    res.json({ message: 'Login successful.', user: { userId: user.user_id, name: user.name, email: user.email, role: user.role } });
  } catch (error) { console.error(error); res.status(500).json({ message: 'Unable to log in.' }); }
});

app.get('/api/tutors', async (req, res) => {
  const search = clean(req.query.search);
  const like = `%${search}%`;
  try {
    const rows = await query(`SELECT u.user_id AS tutor_id,u.name,u.email,tp.subject,tp.experience,tp.availability,COALESCE(ROUND(AVG(r.rating),1),0) rating,COUNT(r.review_id) review_count FROM users u JOIN tutor_profiles tp ON tp.tutor_id=u.user_id LEFT JOIN reviews r ON r.tutor_id=u.user_id WHERE u.role='tutor' AND (?='' OR u.name LIKE ? OR tp.subject LIKE ? OR tp.experience LIKE ? OR tp.availability LIKE ?) GROUP BY u.user_id,u.name,u.email,tp.subject,tp.experience,tp.availability ORDER BY u.name`, [search, like, like, like, like]);
    res.json(rows);
  } catch (error) { console.error(error); res.status(500).json({ message: 'Unable to load tutors.' }); }
});

app.get('/api/tutors/:tutorId/profile', async (req, res) => {
  try {
    const rows = await query(`SELECT u.user_id AS tutor_id,u.name,u.email,tp.subject,tp.experience,tp.availability FROM users u JOIN tutor_profiles tp ON tp.tutor_id=u.user_id WHERE u.user_id=? AND u.role='tutor'`, [req.params.tutorId]);
    if (!rows.length) return res.status(404).json({ message: 'Tutor not found.' });
    res.json(rows[0]);
  } catch (error) { console.error(error); res.status(500).json({ message: 'Unable to load profile.' }); }
});

app.put('/api/tutors/:tutorId/profile', async (req, res) => {
  const subject = clean(req.body.subject), experience = clean(req.body.experience), availability = clean(req.body.availability);
  if (!subject || !experience || !availability) return res.status(400).json({ message: 'Complete all profile fields.' });
  try {
    const result = await query('UPDATE tutor_profiles SET subject=?,experience=?,availability=? WHERE tutor_id=?', [subject, experience, availability, req.params.tutorId]);
    if (!result.affectedRows) return res.status(404).json({ message: 'Tutor not found.' });
    res.json({ message: 'Profile updated successfully.' });
  } catch (error) { console.error(error); res.status(500).json({ message: 'Unable to update profile.' }); }
});

app.post('/api/sessions', async (req, res) => {
  const studentId = Number(req.body.studentId), tutorId = Number(req.body.tutorId), subject = clean(req.body.subject), sessionDate = clean(req.body.sessionDate), sessionTime = clean(req.body.sessionTime), notes = clean(req.body.notes);
  if (!studentId || !tutorId || !subject || !/^\d{4}-\d{2}-\d{2}$/.test(sessionDate) || !/^\d{2}:\d{2}/.test(sessionTime)) return res.status(400).json({ message: 'Complete all required session fields.' });
  if (new Date(`${sessionDate}T${sessionTime}`) <= new Date()) return res.status(400).json({ message: 'Choose a future date and time.' });
  try {
    const users = await query(`SELECT user_id,role FROM users WHERE user_id IN (?,?)`, [studentId, tutorId]);
    if (!users.some(u => u.user_id === studentId && u.role === 'student') || !users.some(u => u.user_id === tutorId && u.role === 'tutor')) return res.status(400).json({ message: 'Invalid student or tutor.' });
    const conflict = await query(`SELECT session_id FROM sessions WHERE tutor_id=? AND session_date=? AND session_time=? AND status IN ('pending','accepted')`, [tutorId, sessionDate, sessionTime]);
    if (conflict.length) return res.status(409).json({ message: 'That tutor already has a session at this time.' });
    const result = await query('INSERT INTO sessions (student_id,tutor_id,subject,session_date,session_time,notes) VALUES (?,?,?,?,?,?)', [studentId,tutorId,subject,sessionDate,sessionTime,notes || null]);
    res.status(201).json({ message: 'Session request submitted.', sessionId: result.insertId });
  } catch (error) { console.error(error); res.status(500).json({ message: 'Unable to schedule session.' }); }
});

app.get('/api/students/:studentId/sessions', async (req, res) => {
  try { res.json(await query(`SELECT s.*,u.name tutor_name FROM sessions s JOIN users u ON u.user_id=s.tutor_id WHERE s.student_id=? ORDER BY s.session_date,s.session_time`, [req.params.studentId])); }
  catch (error) { console.error(error); res.status(500).json({ message: 'Unable to load sessions.' }); }
});
app.get('/api/tutors/:tutorId/sessions', async (req, res) => {
  try { res.json(await query(`SELECT s.*,u.name student_name,u.email student_email FROM sessions s JOIN users u ON u.user_id=s.student_id WHERE s.tutor_id=? ORDER BY s.session_date,s.session_time`, [req.params.tutorId])); }
  catch (error) { console.error(error); res.status(500).json({ message: 'Unable to load sessions.' }); }
});
app.patch('/api/sessions/:sessionId/status', async (req, res) => {
  const status = clean(req.body.status), tutorId = Number(req.body.tutorId);
  if (!['accepted','declined','completed','cancelled'].includes(status)) return res.status(400).json({ message: 'Invalid status.' });
  try {
    const result = await query('UPDATE sessions SET status=? WHERE session_id=? AND tutor_id=?', [status, req.params.sessionId, tutorId]);
    if (!result.affectedRows) return res.status(404).json({ message: 'Session not found.' });
    res.json({ message: `Session ${status}.` });
  } catch (error) { console.error(error); res.status(500).json({ message: 'Unable to update session.' }); }
});

app.post('/api/reviews', async (req, res) => {
  const studentId=Number(req.body.studentId), tutorId=Number(req.body.tutorId), rating=Number(req.body.rating), comment=clean(req.body.comment);
  if (!studentId || !tutorId || rating < 1 || rating > 5 || !comment) return res.status(400).json({ message: 'Complete all review fields.' });
  try {
    const completed = await query(`SELECT session_id FROM sessions WHERE student_id=? AND tutor_id=? AND status='completed' LIMIT 1`, [studentId,tutorId]);
    if (!completed.length) return res.status(400).json({ message: 'You can review a tutor after a completed session.' });
    await query(`INSERT INTO reviews (student_id,tutor_id,rating,comment) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE rating=VALUES(rating),comment=VALUES(comment),created_at=CURRENT_TIMESTAMP`, [studentId,tutorId,rating,comment]);
    res.status(201).json({ message: 'Review submitted successfully.' });
  } catch (error) { console.error(error); res.status(500).json({ message: 'Unable to submit review.' }); }
});
app.get('/api/tutors/:tutorId/reviews', async (req,res) => {
  try { res.json(await query(`SELECT r.review_id,r.rating,r.comment,r.created_at,u.name student_name FROM reviews r JOIN users u ON u.user_id=r.student_id WHERE r.tutor_id=? ORDER BY r.created_at DESC`, [req.params.tutorId])); }
  catch (error) { console.error(error); res.status(500).json({ message: 'Unable to load reviews.' }); }
});

app.use('/api', (_req,res)=>res.status(404).json({message:'API route not found.'}));
app.listen(PORT, () => console.log(`Server running at http://localhost:${PORT}`));
