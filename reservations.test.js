'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { openScene, schedule, explain, ics, csv } = require('./core.js');

const room = (name) => ({ name, capacity: 20, equipment: ['Mic'] });
const session = (title, changes) => ({
  title, size: 10, equipment: [], people: [], earliest: '09:00', latest: '12:00', duration: 60,
  ...changes,
});
const day = (meetings) => ({
  version: 2, date: '2027-03-18', start: '09:00', end: '12:00', rooms: [room('A'), room('B')], meetings,
});
const fixed = (start, room = 'A') => ({ start, room });

test('v1 opens without changing inputs or bookings, v2 keeps reservation settings on round trip', () => {
  const old = { ...day([session('First'), session('Second')]), version: 1 };
  const upgraded = openScene(old);
  assert.equal(old.version, 1);
  assert.equal(upgraded.version, 2);
  assert.equal(upgraded.meetings[0].setup, 0);
  assert.equal(upgraded.meetings[0].teardown, 0);
  assert.deepEqual(schedule(old), schedule(upgraded));
  upgraded.meetings[0].setup = 30;
  upgraded.meetings[0].fixed = fixed('09:30');
  assert.deepEqual(openScene(JSON.parse(JSON.stringify(upgraded))), upgraded);
});

test('fixed sessions win over earlier flexible sessions even when fewer fit', () => {
  const input = day([
    session('Early', { latest: '10:00', people: ['Host'] }),
    session('Late', { earliest: '10:00', latest: '11:00', people: ['Host'] }),
    session('Keynote', { duration: 120, people: ['Host'], fixed: fixed('09:00', 'B') }),
  ]);
  const { bookings, waiting } = schedule(input);
  assert.deepEqual(bookings.map((x) => [x.index, x.room, x.start]), [[2, 1, 540]]);
  assert.deepEqual(waiting.map((x) => x.kind), ['people', 'people']);
});

test('fixed conflicts preserve the first booking, explain room use and never suggest moving the second', () => {
  const input = day([
    session('Keynote', { fixed: fixed('09:00'), teardown: 15, people: ['Jo'] }),
    session('Panel', { fixed: fixed('10:15'), setup: 15, people: ['Jo'] }),
  ]);
  const { bookings, waiting } = schedule(input);
  assert.equal(bookings.length, 1);
  assert.equal(waiting[0].kind, 'buffer');
  assert.equal(waiting[0].alternative, undefined);
  assert.match(explain(input, waiting[0], 'en'), /10:00–11:15.*Keynote.*09:00–10:15/);
  input.meetings[1].fixed.start = '10:30';
  assert.equal(schedule(input).bookings.length, 2);
});

test('setup and teardown reserve rooms only, not people or the requested meeting window', () => {
  const input = day([
    session('First', { fixed: fixed('09:00'), teardown: 30, people: ['Jo'] }),
    session('Next', { earliest: '10:00', latest: '11:00', setup: 30, people: ['JO'] }),
  ]);
  const { bookings } = schedule(input);
  assert.deepEqual(bookings.map((x) => [x.room, x.start, x.roomStart]), [[0, 540, 540], [1, 600, 570]]);
  input.rooms.pop();
  const conflict = schedule(input).waiting[0];
  assert.equal(conflict.kind, 'buffer');
  assert.equal(conflict.alternative.start, 660);
});

test('fixed room, opening hours, window, equipment and capacity are hard constraints', () => {
  for (const [patch, expected] of [
    [{ fixed: fixed('09:00'), setup: 15 }, 'fixedHours'],
    [{ fixed: fixed('11:00'), teardown: 15 }, 'fixedHours'],
    [{ fixed: fixed('10:00'), earliest: '10:15' }, 'fixedWindow'],
    [{ fixed: fixed('09:00'), equipment: ['Mic'] }, 'equipment'],
    [{ fixed: fixed('09:00'), size: 15 }, 'capacity'],
  ]) {
    const input = day([session('Main', patch)]);
    input.rooms[0] = { name: 'A', capacity: 10, equipment: [] };
    const { bookings, waiting } = schedule(input);
    assert.equal(bookings.length, 0);
    assert.equal(waiting[0].kind, expected);
    assert.ok(explain(input, waiting[0]));
  }
});

test('bad reservations and v2 fields in a v1 file fail validation', () => {
  for (const changes of [
    { setup: -15 }, { teardown: 1 }, { setup: '15' }, { teardown: null },
    { fixed: fixed('10:05') }, { fixed: fixed('10:00', 'C') }, { fixed: true },
    { fixed: { room: 'A' } }, { fixed: { ...fixed('09:00'), duration: 30 } },
  ]) assert.throws(() => openScene(day([session('Invalid', changes)])));
  assert.throws(() => openScene({ ...day([session('X', { setup: 15 })]), version: 1 }));
});

test('CSV includes room occupation and fixed fields, ICS keeps the public session time', () => {
  const input = day([session('Panel', { setup: 30, teardown: 15, fixed: fixed('10:00') })]);
  const result = schedule(input);
  assert.match(csv(input, result), /"30","15","09:30","11:15","A","10:00"/);
  const calendar = ics(input, result);
  assert.match(calendar, /DTSTART:20270318T100000\r\nDTEND:20270318T110000/);
  assert.doesNotMatch(calendar, /T093000|T111500/);
});
