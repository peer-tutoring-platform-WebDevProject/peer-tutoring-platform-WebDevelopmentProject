const test = require('node:test');
const assert = require('node:assert/strict');
const { campusNow, openSlots } = require('../backend/slots');

const MONDAY = '2027-03-01';
const hours = [{ weekday: 1, start_time: '15:00:00', end_time: '17:00:00' }];
const earlier = { date: '2027-02-01', time: '09:00' };
const slots = options => openSlots({ date: MONDAY, duration: 60, hours, busy: [], now: earlier, ...options });

test('offers every half hour that leaves room for the whole session', () => {
  assert.deepEqual(slots(), ['15:00', '15:30', '16:00']);
  assert.deepEqual(slots({ duration: 90 }), ['15:00', '15:30']);
});

test('offers nothing on a day without hours', () => {
  assert.deepEqual(slots({ date: '2027-03-02' }), []);
});

test('hides times that overlap a booked session, but not ones that only touch it', () => {
  const busy = [{ session_time: '15:30:00', duration_minutes: 30 }];
  assert.deepEqual(slots({ busy }), ['16:00']);
  assert.deepEqual(slots({ busy, duration: 30 }), ['15:00', '16:00', '16:30']);
});

test('hides times that have passed', () => {
  assert.deepEqual(slots({ now: { date: MONDAY, time: '15:30' } }), ['16:00']);
  assert.deepEqual(slots({ now: { date: '2027-03-02', time: '08:00' } }), []);
});

test('uses the campus clock on both sides of a clock change', () => {
  assert.deepEqual(campusNow(new Date('2027-01-15T02:30:00Z')), { date: '2027-01-14', time: '21:30' });
  assert.deepEqual(campusNow(new Date('2027-07-15T02:30:00Z')), { date: '2027-07-14', time: '22:30' });
  assert.deepEqual(campusNow(new Date('2027-01-15T05:00:00Z')), { date: '2027-01-15', time: '00:00' });
});
