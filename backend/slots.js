// The booking rules, kept free of the database so they are easy to test.
// Times are "HH:MM" strings on the campus clock; a date is "YYYY-MM-DD".

const TIME_ZONE = process.env.APP_TIME_ZONE || 'America/New_York';
const DURATIONS = [30, 60, 90];
const STEP_MINUTES = 30;

function toMinutes(time) {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

function toTime(minutes) {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

const weekdayOf = date => new Date(`${date}T00:00:00Z`).getUTCDay();

/** The current date and time on campus, wherever the server runs. */
function campusNow(now = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: TIME_ZONE, hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit'
    }).formatToParts(now).map(part => [part.type, part.value])
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

function hasStarted(date, time, now = campusNow()) {
  return `${date}T${time.slice(0, 5)}` <= `${now.date}T${now.time}`;
}

/**
 * Start times on one date when a session of this length fits inside the
 * tutor's hours, overlaps nothing in `busy`, and has not already passed.
 * hours: [{ weekday, start_time, end_time }]; busy: [{ session_time, duration_minutes }]
 */
function openSlots({ date, duration, hours, busy, now = campusNow() }) {
  const weekday = weekdayOf(date);
  const taken = busy.map(session => {
    const start = toMinutes(session.session_time);
    return { start, end: start + session.duration_minutes };
  });
  const slots = new Set();
  for (const window of hours.filter(h => h.weekday === weekday)) {
    const close = toMinutes(window.end_time);
    for (let start = toMinutes(window.start_time); start + duration <= close; start += STEP_MINUTES) {
      const overlaps = taken.some(t => start < t.end && t.start < start + duration);
      if (!overlaps && !hasStarted(date, toTime(start), now)) slots.add(toTime(start));
    }
  }
  return [...slots].sort();
}

module.exports = { DURATIONS, TIME_ZONE, campusNow, hasStarted, openSlots, toMinutes, toTime, weekdayOf };
