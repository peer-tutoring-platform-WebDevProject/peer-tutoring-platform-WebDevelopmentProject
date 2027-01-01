// npm run db:setup   creates the database and any missing tables
// npm run db:demo    deletes everything, then fills it with demo accounts
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcrypt');
const mysql = require('mysql2/promise');
const { config, database } = require('../backend/db');
const { campusNow } = require('../backend/slots');

const DEMO_PASSWORD = 'demo-password';

async function setup({ reset = false } = {}) {
  const connection = await mysql.createConnection({ ...config, multipleStatements: true });
  try {
    const name = mysql.escapeId(database);
    if (reset) await connection.query(`DROP DATABASE IF EXISTS ${name}`);
    await connection.query(`CREATE DATABASE IF NOT EXISTS ${name} COLLATE utf8mb4_0900_ai_ci; USE ${name}`);
    await connection.query(fs.readFileSync(path.join(__dirname, '..', 'database', 'schema.sql'), 'utf8'));
  } finally {
    await connection.end();
  }
}

/** The date this many days from today, on the campus calendar. */
function daysFromNow(days) {
  const date = new Date(`${campusNow().date}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** The next (or, with -1, the latest past) date that falls on this weekday. */
function dateOn(weekday, direction = 1) {
  for (let days = direction; ; days += direction) {
    if (new Date(`${daysFromNow(days)}T00:00:00Z`).getUTCDay() === weekday) return daysFromNow(days);
  }
}

/** Replaces everything with fresh demo data. Visitors see the old data until it is done. */
async function resetDemo() {
  await setup();
  const connection = await mysql.createConnection({ ...config, database });
  const insert = async (table, row) => (await connection.query('INSERT INTO ?? SET ?', [table, row]))[0].insertId;
  const password = await bcrypt.hash(DEMO_PASSWORD, 10);
  const addUser = (name, role) => insert('users', {
    name, role, password, email: `${name.split(' ')[0].toLowerCase()}@example.edu`
  });
  try {
    await connection.beginTransaction();
    await connection.query('DELETE FROM users'); // Everything else goes with them.

    const students = {};
    for (const name of ['Sam Rivera', 'Priya Nair', 'Leo Martins']) students[name] = await addUser(name, 'student');

    const tutors = {};
    for (const [name, subject, experience, hours] of [
      ['Maya Okafor', 'Calculus', 'Math major. I took Calc 1 to 3 and grade for Calc 2, so I know where the exam points go.', [[1, '15:00', '18:00'], [3, '15:00', '18:00']]],
      ['Daniel Cho', 'Data Structures', 'Computer science senior. Java and Python, recursion, trees, and reading other people\'s code.', [[2, '16:00', '20:00'], [4, '16:00', '20:00']]],
      ['Elena Petrova', 'Organic Chemistry', 'Lab assistant for two years. Bring your mechanisms and we will redraw them together.', [[3, '10:00', '12:00'], [6, '11:00', '14:00']]],
      ['Marcus Bell', 'Physics', 'Mechanics and circuits. I start from the free-body diagram every time.', [[1, '18:00', '21:00'], [5, '13:00', '16:00']]],
      ['Aisha Rahman', 'Academic Writing', 'Writing center tutor. Outlines, thesis statements, and citations.', [[0, '13:00', '17:00'], [2, '10:00', '12:00']]],
      ['Tom Whitfield', 'Statistics', 'Economics major. R, hypothesis tests, and explaining what a p-value is not.', [[4, '12:00', '15:00'], [5, '10:00', '12:00']]]
    ]) {
      const tutorId = tutors[name] = await addUser(name, 'tutor');
      await insert('tutor_profiles', { tutor_id: tutorId, subject, experience });
      for (const [weekday, start_time, end_time] of hours) {
        await insert('weekly_hours', { tutor_id: tutorId, weekday, start_time, end_time });
      }
    }

    const addSession = (student, tutor, subject, session_date, session_time, status, notes = null) => insert('sessions', {
      student_id: students[student], tutor_id: tutors[tutor], subject, session_date, session_time, status, notes
    });
    await addSession('Sam Rivera', 'Maya Okafor', 'Calculus', dateOn(1), '15:00', 'accepted', 'Integration by parts, problem set 6.');
    await addSession('Sam Rivera', 'Daniel Cho', 'Data Structures', dateOn(2), '17:00', 'pending', 'My tree traversal loops forever.');
    await addSession('Priya Nair', 'Maya Okafor', 'Calculus', dateOn(3), '16:00', 'pending', 'Reviewing for the midterm.');
    await addSession('Leo Martins', 'Maya Okafor', 'Calculus', dateOn(1), '16:30', 'pending', 'Related rates.');
    await addSession('Priya Nair', 'Maya Okafor', 'Calculus', dateOn(3, -1), '15:00', 'accepted');
    await addSession('Sam Rivera', 'Marcus Bell', 'Physics', dateOn(5, -1), '13:00', 'completed');

    for (const [student, tutor, subject, rating, comment] of [
      ['Sam Rivera', 'Maya Okafor', 'Calculus', 5, 'Found the exact step I kept getting wrong and had me redo it until it stuck.'],
      ['Leo Martins', 'Maya Okafor', 'Calculus', 4, 'Clear and patient. We ran out of time for the last problem.'],
      ['Priya Nair', 'Daniel Cho', 'Data Structures', 5, 'Drew the recursion out on paper. It finally makes sense.'],
      ['Leo Martins', 'Elena Petrova', 'Organic Chemistry', 4, 'Good practice problems.'],
      ['Priya Nair', 'Aisha Rahman', 'Academic Writing', 5, 'My outline went from a mess to a plan in an hour.'],
      ['Leo Martins', 'Tom Whitfield', 'Statistics', 3, 'Helpful, but went a little fast for me.']
    ]) {
      await addSession(student, tutor, subject, daysFromNow(-14), '15:00', 'completed');
      await insert('reviews', { student_id: students[student], tutor_id: tutors[tutor], rating, comment });
    }
    await connection.commit();
  } finally {
    await connection.end();
  }
}

async function main(command) {
  if (command === 'demo') {
    if (process.env.NODE_ENV === 'production') throw new Error('db:demo deletes all data, so it does not run in production.');
    await setup({ reset: true });
    await resetDemo();
    console.log(`Demo data is ready. Log in as sam@example.edu (student) or maya@example.edu (tutor), password "${DEMO_PASSWORD}".`);
  } else {
    await setup();
    console.log(`Database "${database}" is ready.`);
  }
}

if (require.main === module) {
  main(process.argv[2]).catch(error => {
    console.error(error.message || error.code || error);
    process.exitCode = 1;
  });
}

module.exports = { setup, resetDemo, daysFromNow, dateOn };
