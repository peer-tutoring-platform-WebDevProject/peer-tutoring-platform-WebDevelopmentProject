import { api } from './api.js';
import { formatHours, today } from './format.js';
import * as templates from './templates.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const dashboardOf = user => `${user.role}-dashboard.html`;

function setMessage(element, text, ok = false) {
  element.textContent = text;
  element.classList.toggle('success', ok);
  element.classList.toggle('error', !ok);
}

/** Runs `send` when the form is submitted, and shows any error in `message`. */
function onSubmit(form, message, send) {
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const button = form.querySelector('[type="submit"]');
    button.disabled = true;
    setMessage(message, '');
    try {
      await send();
    } catch (error) {
      setMessage(message, error.message);
    } finally {
      button.disabled = false;
    }
  });
}

/** Sends people who can't use this page to one they can. True when it did. */
function redirected(user) {
  const { protected: isProtected, role } = document.body.dataset;
  if (isProtected !== 'true' || user?.role === role) return false;
  const page = location.pathname.split('/').pop() + location.search;
  location.replace(user ? dashboardOf(user) : `login.html?next=${encodeURIComponent(page)}`);
  return true;
}

function setupNavigation(user) {
  $('nav-links').innerHTML = templates.navLinks(user);
  $('logout-link')?.addEventListener('click', async event => {
    event.preventDefault();
    await api('/api/logout', { method: 'POST' });
    location.href = 'index.html';
  });
  if ($('welcome-name') && user) $('welcome-name').textContent = user.name;
}

/** Where to go after signing in: the page that asked for it, if it is ours. */
function goAfterLogin(user) {
  const next = params.get('next') || '';
  const allowed = user.role === 'student' && /^(schedule|reviews)\.html(\?[\w=&-]*)?$/.test(next);
  location.href = allowed ? next : dashboardOf(user);
}

function setupRegister(form) {
  onSubmit(form, $('register-message'), async () => {
    const password = $('register-password').value;
    if (password !== $('confirm-password').value) throw new Error('The passwords do not match.');
    const { user } = await api('/api/register', {
      method: 'POST',
      body: { name: $('fullname').value, email: $('register-email').value, password, role: $('role').value }
    });
    goAfterLogin(user);
  });
}

function setupLogin(form) {
  // Keep the page they came from if they go and create an account instead.
  if (params.has('next')) {
    document.querySelectorAll('a[href="register.html"]').forEach(link => { link.href += location.search; });
  }
  document.querySelectorAll('[data-demo-email]').forEach(button => button.addEventListener('click', () => {
    $('login-email').value = button.dataset.demoEmail;
    $('login-password').value = 'demo-password';
    form.requestSubmit();
  }));
  onSubmit(form, $('login-message'), async () => {
    const { user } = await api('/api/login', {
      method: 'POST',
      body: { email: $('login-email').value, password: $('login-password').value }
    });
    goAfterLogin(user);
  });
}

function setupTutorList(list, user) {
  $('tutor-day').innerHTML = `<option value="">Any day</option>${templates.dayOptions()}`;
  const load = async () => {
    const query = new URLSearchParams({ search: $('tutor-search').value, day: $('tutor-day').value });
    try {
      const tutors = await api(`/api/tutors?${query}`);
      list.innerHTML = tutors.map(tutor => templates.tutorCard(tutor, user)).join('')
        || templates.notice('No tutors found', 'Try another subject or a different day.');
    } catch (error) {
      list.innerHTML = templates.notice("Tutors didn't load", error.message);
    }
  };
  $('tutor-search-form').addEventListener('submit', event => { event.preventDefault(); load(); });
  $('tutor-day').addEventListener('change', load);
  return load();
}

async function setupTutorPage(page, user) {
  try {
    const tutor = await api(`/api/tutors/${encodeURIComponent(params.get('id'))}`);
    document.title = `${tutor.name} | Peer Tutoring`;
    page.innerHTML = templates.tutorPage(tutor, user);
  } catch (error) {
    page.innerHTML = templates.notice("This tutor's page didn't load", error.message, '<a class="btn" href="tutors.html">Find a tutor</a>');
  }
}

async function setupSchedule(form) {
  const [tutorSelect, date, duration, slotList, message] = ['schedule-tutor', 'schedule-date', 'schedule-duration', 'slot-list', 'schedule-message'].map($);
  date.min = today();
  let latest = 0;

  const loadSlots = async () => {
    const request = ++latest;
    if (!tutorSelect.value || !date.value) {
      slotList.textContent = 'Choose a tutor and a date first.';
      return;
    }
    try {
      const query = new URLSearchParams({ date: date.value, duration: duration.value });
      const { slots } = await api(`/api/tutors/${tutorSelect.value}/slots?${query}`);
      if (request !== latest) return; // A newer choice is already loading.
      slotList.innerHTML = slots.map(templates.slotOption).join('') || 'Nothing open on this day. Try another date.';
    } catch (error) {
      if (request === latest) slotList.textContent = error.message;
    }
  };

  onSubmit(form, message, async () => {
    const slot = form.querySelector('[name="slot"]:checked');
    if (!slot) throw new Error('Choose one of the open times.');
    try {
      await api('/api/sessions', {
        method: 'POST',
        body: {
          tutorId: tutorSelect.value, subject: $('schedule-subject').value, date: date.value,
          time: slot.value, duration: duration.value, notes: $('schedule-notes').value
        }
      });
    } catch (error) {
      await loadSlots(); // The time may have just been taken.
      throw error;
    }
    location.href = 'student-dashboard.html';
  });

  const tutors = (await api('/api/tutors')).filter(tutor => tutor.hours.length);
  tutorSelect.innerHTML = '<option value="">Select a tutor</option>' + tutors.map(t => (
    `<option value="${t.tutor_id}">${templates.escapeHtml(`${t.name}, ${t.subject}`)}</option>`
  )).join('');
  let suggested = '';
  const showTutor = () => {
    const tutor = tutors.find(t => String(t.tutor_id) === tutorSelect.value);
    form.parentElement.className = `form-card ${tutor ? templates.paperFor(tutor.subject) : ''}`;
    $('schedule-hours').textContent = tutor ? tutor.hours.map(formatHours).join(', ') : '';
    // Fill in the tutor's subject, unless the student has typed their own.
    if ($('schedule-subject').value === suggested) $('schedule-subject').value = suggested = tutor?.subject || '';
    return loadSlots();
  };
  tutorSelect.addEventListener('change', showTutor);
  date.addEventListener('change', loadSlots);
  duration.addEventListener('change', loadSlots);

  if (tutors.some(t => String(t.tutor_id) === params.get('tutorId'))) tutorSelect.value = params.get('tutorId');
  if ((params.get('date') || '') >= date.min) date.value = params.get('date');
  await showTutor();
}

async function setupSessions(upcoming, user) {
  const message = $('session-message');
  const load = async () => {
    const sessions = await api('/api/me/sessions');
    // A session that has started stays here until the tutor closes it.
    const isOpen = s => s.status === 'accepted' || (s.status === 'pending' && (user.role === 'tutor' || !s.started));
    const show = rows => rows.map(s => templates.sessionCard(s, user.role)).join('');
    upcoming.innerHTML = show(sessions.filter(isOpen)) || (user.role === 'student'
      ? templates.notice('Nothing booked yet', 'Find a tutor and pick one of their open times.')
      : templates.notice('No requests yet', 'Students can book the weekly hours in your profile.'));
    $('past-sessions').innerHTML = show(sessions.filter(s => !isOpen(s)).reverse())
      || templates.notice('Nothing here yet', 'Finished sessions will be listed here.');
  };
  upcoming.addEventListener('click', async event => {
    const button = event.target.closest('[data-session-id]');
    if (!button) return;
    const { sessionId, status } = button.dataset;
    if (status === 'cancelled' && button.dataset.sure !== 'true') {
      button.dataset.sure = 'true';
      button.textContent = 'Yes, cancel it';
      return;
    }
    button.disabled = true;
    try {
      const { message: done } = await api(`/api/sessions/${sessionId}/status`, { method: 'PATCH', body: { status } });
      setMessage(message, done, true);
    } catch (error) {
      setMessage(message, error.message);
    }
    await load();
  });
  await load();
}

async function setupProfile(form, user) {
  const list = $('hours-list');
  const addRow = hours => list.insertAdjacentHTML('beforeend', templates.hoursRow(hours));
  $('public-profile-link').href = `tutor.html?id=${user.userId}`;
  $('add-hours').addEventListener('click', () => addRow());
  list.addEventListener('click', event => {
    if (event.target.closest('[data-remove-hours]')) event.target.closest('.hours-row').remove();
  });
  onSubmit(form, $('profile-message'), async () => {
    const hours = [...list.children].map(row => ({
      weekday: Number(row.querySelector('[data-hours="weekday"]').value),
      start: row.querySelector('[data-hours="start"]').value,
      end: row.querySelector('[data-hours="end"]').value
    }));
    const { message } = await api('/api/me/profile', {
      method: 'PUT',
      body: { subject: $('profile-subject').value, experience: $('profile-experience').value, hours }
    });
    setMessage($('profile-message'), message, true);
  });

  const profile = await api(`/api/tutors/${user.userId}`);
  $('profile-subject').value = profile.subject || '';
  $('profile-experience').value = profile.experience || '';
  if (profile.hours.length) profile.hours.forEach(addRow);
  else addRow();
}

async function setupReviews(form) {
  const select = $('review-tutor');
  onSubmit(form, $('review-message'), async () => {
    const { message } = await api('/api/reviews', {
      method: 'POST',
      body: { tutorId: select.value, rating: $('review-rating').value, comment: $('review-comment').value }
    });
    form.reset();
    setMessage($('review-message'), message, true);
  });
  const completed = (await api('/api/me/sessions')).filter(s => s.status === 'completed');
  const tutors = new Map(completed.map(s => [String(s.tutor_id), s.tutor_name]));
  select.innerHTML = `<option value="">${tutors.size ? 'Select a tutor' : 'No finished sessions yet'}</option>`
    + [...tutors].map(([id, name]) => `<option value="${id}">${templates.escapeHtml(name)}</option>`).join('');
  if (tutors.has(params.get('tutorId'))) select.value = params.get('tutorId');
}

const SETUP = {
  'register-form': setupRegister,
  'login-form': setupLogin,
  'tutor-list': setupTutorList,
  'tutor-page': setupTutorPage,
  'schedule-form': setupSchedule,
  'upcoming-sessions': setupSessions,
  'tutor-profile-form': setupProfile,
  'review-form': setupReviews
};

async function start() {
  // When the server can't say who this is, treat them as a visitor.
  const { user, demo } = await api('/api/me').catch(() => ({ user: null }));
  if (redirected(user)) return;
  document.querySelectorAll('[data-demo]').forEach(element => { element.hidden = !demo; });
  setupNavigation(user);
  for (const [id, setup] of Object.entries(SETUP)) {
    const element = $(id);
    if (!element) continue;
    Promise.resolve(setup(element, user)).catch(error => {
      const message = document.querySelector('.form-message');
      if (message) setMessage(message, error.message);
    });
  }
}

start();
