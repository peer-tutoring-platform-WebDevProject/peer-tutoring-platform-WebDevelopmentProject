const { HttpError } = require('./errors');

const clean = value => (typeof value === 'string' ? value.trim() : '');

/** Returns the trimmed text, or refuses the request when it is missing or too long. */
function requiredText(value, label, maxLength) {
  const text = clean(value);
  if (!text) throw new HttpError(400, `${label} is required.`);
  if (text.length > maxLength) throw new HttpError(400, `${label} must be ${maxLength} characters or fewer.`);
  return text;
}

function id(value, label) {
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 1) throw new HttpError(400, `Choose a valid ${label}.`);
  return number;
}

function date(value) {
  const text = clean(value);
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(text) ? new Date(`${text}T00:00:00Z`) : null;
  // The round trip rejects dates that don't exist, such as February 30.
  if (!parsed || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== text) {
    throw new HttpError(400, 'Choose a valid date.');
  }
  return text;
}

const isEmail = email => email.length <= 150 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

module.exports = { clean, requiredText, id, date, isEmail };
