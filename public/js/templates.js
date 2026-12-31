// Every piece of HTML that the scripts build. Text from people goes through
// escapeHtml, so nobody can put markup on someone else's page.
import { DAYS, formatDate, formatDuration, formatHours, formatTime } from './format.js';

export const escapeHtml = value => String(value ?? '').replace(/[&<>'"]/g, ch => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[ch]
));

export function navLinks(user) {
  const links = [['tutors.html', 'Find Tutors']];
  if (!user) links.push(['login.html', 'Login'], ['register.html', 'Register']);
  if (user?.role === 'student') {
    links.unshift(['student-dashboard.html', 'Your Sessions']);
    links.push(['schedule.html', 'Request a Session'], ['reviews.html', 'Reviews']);
  }
  if (user?.role === 'tutor') links.unshift(['tutor-dashboard.html', 'Dashboard']);
  const here = location.pathname.split('/').pop();
  return links.map(([href, text]) => (
    `<a href="${href}"${href === here ? ' aria-current="page"' : ''}>${text}</a>`
  )).join('') + (user ? '<a href="#" id="logout-link">Log Out</a>' : '');
}

export const notice = (title, text, action = '') => (
  `<article class="session-card empty-state"><h3>${escapeHtml(title)}</h3><p>${escapeHtml(text)}</p>${action}</article>`
);

const ratingText = tutor => (
  tutor.review_count ? `${tutor.rating.toFixed(1)} out of 5 (${tutor.review_count})` : 'No reviews yet'
);

export const tutorCard = tutor => `
  <article class="tutor-card">
    <h2><a href="tutor.html?id=${tutor.tutor_id}">${escapeHtml(tutor.name)}</a></h2>
    <p><strong>${escapeHtml(tutor.subject)}</strong></p>
    <p>${escapeHtml(tutor.experience)}</p>
    <p>${tutor.hours.map(formatHours).join('<br>') || 'No weekly hours yet'}</p>
    <p>${ratingText(tutor)}</p>
    <a href="tutor.html?id=${tutor.tutor_id}" class="btn">View ${escapeHtml(tutor.name.split(' ')[0])}</a>
  </article>`;

export const tutorPage = (tutor, user) => `
  <h1>${escapeHtml(tutor.name)}</h1>
  <p class="dashboard-subtitle">${escapeHtml(tutor.subject || 'This tutor has not filled in a profile yet.')}</p>
  <section class="session-card">
    <p>${escapeHtml(tutor.experience)}</p>
    <h2>Weekly hours</h2>
    <ul>${tutor.hours.map(h => `<li>${formatHours(h)}</li>`).join('') || '<li>None yet</li>'}</ul>
    ${user?.role !== 'tutor' && tutor.hours.length ? `<a class="btn" href="schedule.html?tutorId=${tutor.tutor_id}">Request a session</a>` : ''}
  </section>
  <section class="sessions-section">
    <h2>Reviews: ${ratingText(tutor)}</h2>
    ${tutor.reviews.map(r => `
      <article class="session-card review">
        <h3>${r.rating} out of 5</h3>
        <p>${escapeHtml(r.comment)}</p>
        <p>${escapeHtml(r.student_name)}, ${formatDate(r.created_at)}</p>
      </article>`).join('')}
  </section>`;

const ACTIONS = {
  accepted: 'Accept', declined: 'Decline', completed: 'Mark completed', cancelled: 'Cancel session'
};

/** The changes this person can make now. The server checks the same rules again. */
function actionsFor(session, role) {
  if (session.status === 'accepted') {
    if (!session.started) return ['cancelled'];
    return role === 'tutor' ? ['completed'] : [];
  }
  if (session.status !== 'pending') return [];
  if (role === 'student') return session.started ? [] : ['cancelled'];
  return session.started ? ['declined'] : ['accepted', 'declined'];
}

export function sessionCard(session, role) {
  const [label, name, email] = role === 'student'
    ? ['Tutor', session.tutor_name, session.tutor_email]
    : ['Student', session.student_name, session.student_email];
  const buttons = actionsFor(session, role).map(status => (
    `<button type="button" class="btn ${status === 'accepted' || status === 'completed' ? '' : 'secondary'}"
       data-session-id="${session.session_id}" data-status="${status}">${ACTIONS[status]}</button>`
  )).join('');
  const review = role === 'student' && session.status === 'completed' && !session.reviewed
    ? `<a class="btn" href="reviews.html?tutorId=${session.tutor_id}">Leave a review</a>` : '';
  return `
    <article class="session-card">
      <h3>${escapeHtml(session.subject)}</h3>
      <p>${formatDate(session.session_date)} at ${formatTime(session.session_time)}, ${formatDuration(session.duration_minutes)}</p>
      <p><strong>${label}:</strong> ${escapeHtml(name)}${email ? ` (<a href="mailto:${escapeHtml(email)}">${escapeHtml(email)}</a>)` : ''}</p>
      <p><span class="status-badge status-${session.status}">${session.status}</span></p>
      ${session.notes ? `<p>${escapeHtml(session.notes)}</p>` : ''}
      ${buttons || review ? `<div class="buttons">${buttons}${review}</div>` : ''}
    </article>`;
}

export const slotOption = time => `
  <label class="slot"><input type="radio" name="slot" value="${time}" required> <span>${formatTime(time)}</span></label>`;

export const dayOptions = selected => DAYS.map((day, i) => (
  `<option value="${i}"${i === selected ? ' selected' : ''}>${day}</option>`
)).join('');

function timeOptions(selected) {
  const times = Array.from({ length: 48 }, (_, i) => (
    `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`
  ));
  return times.map(t => `<option value="${t}"${t === selected ? ' selected' : ''}>${formatTime(t)}</option>`).join('');
}

export const hoursRow = ({ weekday = 1, start_time = '15:00', end_time = '17:00' } = {}) => `
  <div class="hours-row">
    <select data-hours="weekday" aria-label="Day">${dayOptions(weekday)}</select>
    <select data-hours="start" aria-label="From">${timeOptions(start_time)}</select>
    <select data-hours="end" aria-label="Until">${timeOptions(end_time)}</select>
    <button type="button" class="btn secondary" data-remove-hours>Remove</button>
  </div>`;
