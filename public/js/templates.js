// Every piece of HTML that the scripts build. Text from people goes through
// escapeHtml, so nobody can put markup on someone else's page.
import { DAYS, formatDate, formatDuration, formatHours, formatTime, nextDate } from './format.js';

export const escapeHtml = value => String(value ?? '').replace(/[&<>'"]/g, ch => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[ch]
));

export function navLinks(user) {
  const links = [['tutors.html', 'Find tutors']];
  if (!user) links.push(['login.html', 'Log in'], ['register.html', 'Register']);
  if (user?.role === 'student') {
    links.unshift(['student-dashboard.html', 'Your sessions']);
    links.push(['schedule.html', 'Request a session'], ['reviews.html', 'Reviews']);
  }
  if (user?.role === 'tutor') links.unshift(['tutor-dashboard.html', 'Dashboard']);
  const here = location.pathname.split('/').pop();
  return links.map(([href, text]) => (
    `<a href="${href}"${href === here ? ' aria-current="page"' : ''}>${text}</a>`
  )).join('') + (user ? '<a href="#" id="logout-link">Log out</a>' : '');
}

export const notice = (title, text, action = '') => (
  `<article class="empty-state"><h3>${escapeHtml(title)}</h3><p>${escapeHtml(text)}</p>${action}</article>`
);

const ratingText = tutor => (
  tutor.review_count ? `${tutor.rating.toFixed(1)} out of 5 (${tutor.review_count})` : 'No reviews yet'
);

// Paper color says which area a subject belongs to. The first match wins, so
// "Computer Science" is computing and "Data Structures" is not statistics.
const PAPERS = [
  ['computing', /comput|programm|coding|software|web|java|python|algorithm|data (struct|base|sci)|database|cyber|network|operating sys/i],
  ['math', /math|algebra|calc|statist|geometry|trigonom|probability|differential/i],
  ['science', /bio|chem|physic|anatom|scien|engineer|nurs|geolog|astronom|genetic/i],
  ['humanities', /writ|english|literat|histor|language|spanish|french|german|chinese|art|music|philosoph|psycholog|sociolog/i]
];

export const paperFor = subject => (
  `paper-${PAPERS.find(([, words]) => words.test(subject || ''))?.[0] || 'other'}`
);

/** One tab per weekday. Days without hours are already torn off. */
function dayTabs(tutor, user) {
  const free = new Set(tutor.hours.map(h => h.weekday));
  if (!free.size) return '';
  const tabs = [1, 2, 3, 4, 5, 6, 0].map(day => {
    if (!free.has(day)) return '<span class="tab torn"></span>';
    const label = `<span>${DAYS[day].slice(0, 3)}</span>`;
    if (user?.role === 'tutor') return `<span class="tab">${label}</span>`;
    const href = `schedule.html?tutorId=${tutor.tutor_id}&date=${nextDate(day)}`;
    return `<a class="tab" href="${href}" aria-label="Request ${DAYS[day]} with ${escapeHtml(tutor.name)}">${label}</a>`;
  });
  return `<div class="tabs">${tabs.join('')}</div>`;
}

const shortHours = h => `${DAYS[h.weekday].slice(0, 3)} ${formatTime(h.start_time)} to ${formatTime(h.end_time)}`;

export const tutorCard = (tutor, user) => `
  <article class="flyer ${paperFor(tutor.subject)}">
    <div class="flyer-body">
      <h2 class="flyer-subject">${escapeHtml(tutor.subject)}</h2>
      <p class="flyer-name"><a href="tutor.html?id=${tutor.tutor_id}">${escapeHtml(tutor.name)}</a></p>
      <p class="flyer-text">${escapeHtml(tutor.experience)}</p>
      <p class="flyer-meta">
        <span>${tutor.hours.map(shortHours).join('<br>') || 'No weekly hours yet'}</span>
        <span>${ratingText(tutor)}</span>
      </p>
    </div>
    ${dayTabs(tutor, user)}
  </article>`;

export const tutorPage = (tutor, user) => `
  <div class="tutor-layout">
    <article class="flyer flyer-large ${paperFor(tutor.subject)}">
      <div class="flyer-body">
        <p class="flyer-subject">${escapeHtml(tutor.subject || 'No subject yet')}</p>
        <h1 class="flyer-name">${escapeHtml(tutor.name)}</h1>
        <p class="flyer-text">${escapeHtml(tutor.experience || 'This tutor has not filled in a profile yet.')}</p>
        <div class="flyer-meta">
          <ul>${tutor.hours.map(h => `<li>${formatHours(h)}</li>`).join('') || '<li>No weekly hours yet</li>'}</ul>
        </div>
      </div>
      ${dayTabs(tutor, user)}
    </article>
    <section>
      <h2>Reviews</h2>
      <p class="lede">${ratingText(tutor)}</p>
      ${tutor.reviews.map(r => `
        <article class="review">
          <p class="review-rating" aria-label="${r.rating} out of 5">${r.rating}<span>/5</span></p>
          <div>
            <p>${escapeHtml(r.comment)}</p>
            <p class="review-by">${escapeHtml(r.student_name)}, ${formatDate(r.created_at)}</p>
          </div>
        </article>`).join('')}
    </section>
  </div>`;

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
  const [weekday, month, day] = formatDate(session.session_date).replaceAll(',', '').split(' ');
  return `
    <article class="session-card ${paperFor(session.subject)}">
      <p class="stub">
        <span class="visually-hidden">${formatDate(session.session_date)}</span>
        <span aria-hidden="true">${weekday}</span>
        <span class="stub-day" aria-hidden="true">${day}</span>
        <span aria-hidden="true">${month}</span>
      </p>
      <div class="session-body">
        <div>
          <h3>${escapeHtml(session.subject)}</h3>
          <p>${formatTime(session.session_time)}, ${formatDuration(session.duration_minutes)}</p>
          <p>${label}: ${escapeHtml(name)}${email ? ` (<a href="mailto:${escapeHtml(email)}">${escapeHtml(email)}</a>)` : ''}</p>
          ${session.notes ? `<p class="session-notes">${escapeHtml(session.notes)}</p>` : ''}
        </div>
        <div class="session-side">
          <p class="status status-${session.status}">${session.status}</p>
          ${buttons || review ? `<div class="buttons">${buttons}${review}</div>` : ''}
        </div>
      </div>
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
