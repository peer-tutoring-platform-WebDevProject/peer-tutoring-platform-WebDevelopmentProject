export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function formatDate(value) {
  const date = new Date(`${String(value).slice(0, 10)}T00:00:00`);
  return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatTime(value) {
  const [hours, minutes] = value.split(':').map(Number);
  return new Date(2000, 0, 1, hours, minutes).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function formatDuration(minutes) {
  if (minutes < 60) return `${minutes} minutes`;
  return minutes === 60 ? '1 hour' : `1 hour ${minutes - 60} minutes`;
}

/** "Monday 3:00 PM to 6:00 PM" */
export const formatHours = h => `${DAYS[h.weekday]} ${formatTime(h.start_time)} to ${formatTime(h.end_time)}`;

const isoDate = date => (
  [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(n => String(n).padStart(2, '0')).join('-')
);

/** Today's date in the browser, as "YYYY-MM-DD". */
export const today = () => isoDate(new Date());

/** The next date after today that falls on a weekday (0 is Sunday). */
export function nextDate(weekday) {
  const date = new Date();
  date.setDate(date.getDate() + ((weekday - date.getDay() + 6) % 7) + 1);
  return isoDate(date);
}
