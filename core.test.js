'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { schedule, validate, csv, ics, explain, MAX_CHECKS, MAX_NODES } = require('./core.js');

const room = (name = 'Studio', capacity = 10, equipment = []) => ({ name, capacity, equipment });
function meeting(title, changes = {}) {
  return {
    title,
    size: 4,
    earliest: '09:00',
    latest: '11:00',
    duration: 60,
    equipment: [],
    people: [],
    ...changes,
  };
}
const day = (meetings, rooms = [room()]) => ({
  version: 1,
  date: '2028-02-29',
  start: '09:00',
  end: '11:00',
  rooms,
  meetings,
});

test('backtracks when skipping one booking fits two', () => {
  const input = day([meeting('Long', { duration: 120 }), meeting('Morning'), meeting('Later')]);
  const result = schedule(input);
  assert.equal(result.limited, false);
  assert.deepEqual(
    result.bookings.map((b) => [b.index, b.start, b.end]),
    [
      [1, 540, 600],
      [2, 600, 660],
    ]
  );
  assert.equal(result.waiting[0].kind, 'room');
  assert.deepEqual(schedule(input), result);
});

test('tentative placements can be moved to another room', () => {
  const input = day(
    [
      meeting('Pinned', { latest: '10:00' }),
      meeting('Small group', { equipment: ['AV'] }),
      meeting('Class', { equipment: ['av'] }),
    ],
    [room('Small', 8, ['av']), room('Large', 12)]
  );
  const result = schedule(input);
  assert.equal(result.bookings.length, 3);
  assert.equal(result.bookings.find((x) => x.index === 0).room, 1);
});

test('shared attendees block different rooms, allowing adjacent time slots', () => {
  const input = day(
    [
      meeting('Host', { latest: '10:00', people: ['Jo'] }),
      meeting('Q&A', { latest: '10:00', people: [' jo '] }),
    ],
    [room('A'), room('B')]
  );
  const issue = schedule(input).waiting[0];
  assert.equal(issue.kind, 'people');
  assert.equal(issue.alternative.start, 600);
  assert.match(explain(input, issue, 'en'), /Host.*10:00–11:00/);
  input.meetings[1].latest = '11:00';
  assert.equal(schedule(input).bookings.length, 2);
});

test('capacity, equipment, opening hours and no-room failures are distinguished', () => {
  const input = day(
    [
      meeting('Seats', { size: 11 }),
      meeting('Kit', { equipment: ['AV', 'Mic'] }),
      meeting('Too late', { earliest: '10:45', latest: '13:00' }),
    ],
    [room('A', 10, ['av'])]
  );
  const issues = schedule(input).waiting;
  assert.deepEqual(
    issues.map((x) => x.kind),
    ['capacity', 'equipment', 'window']
  );
  assert.deepEqual(issues[1].missing, ['Mic']);
  assert.equal(issues[2].available, 15);
  assert.equal(issues[2].alternative.start, 540);
  assert.equal(schedule(day([meeting('X')], [])).waiting[0].max, 0);
  assert.deepEqual(schedule(day([], [])).bookings, []);
});

test('search under load stays within the documented bounds and returns a valid partial schedule', () => {
  const input = day(
    Array.from({ length: 24 }, (_, i) =>
      meeting('Session ' + i, {
        latest: '16:00',
        duration: 60,
        people: ['Host'],
      })
    ),
    [room('A'), room('B')]
  );
  input.end = '16:00';
  const result = schedule(input);
  assert.ok(result.limited);
  assert.ok(result.checks <= MAX_CHECKS && result.nodes <= MAX_NODES);
  assert.equal(result.bookings.length, 7);
  assert.equal(result.waiting.length, 17);
  for (const [i, x] of result.bookings.entries()) assert.equal(x.start, 540 + 60 * i);
  assert.deepEqual(schedule(input), result);
});

test('scene validation rejects data loss, bad dates, duplicate names, invalid numbers and off-grid times', () => {
  const input = day([meeting('Title')]);
  assert.deepEqual(validate(JSON.parse(JSON.stringify(input))), input);
  for (const patch of [
    { version: '1' },
    { date: '2027-02-29' },
    { end: '09:00' },
    { start: '09:05' },
    { extra: true },
    { rooms: [room('A'), room(' a ')] },
    { rooms: [room('A', 0)] },
    { rooms: [room('A', 5, ['A', 'a'])] },
    { meetings: Array(25).fill(meeting('X')) },
    { meetings: [null] },
  ])
    assert.throws(() => validate({ ...input, ...patch }));
  for (const patch of [
    { people: [null] },
    { equipment: ['AV,Mic'] },
    { size: -1 },
    { duration: 0 },
    { duration: 20 },
    { latest: '24:00' },
    { size: '20' },
    { title: ' ' },
    { title: 'Poll\nEND:VEVENT' },
  ])
    assert.throws(() => validate(day([meeting('X', patch)])));
});

test('CSV quotes cells, prefixes formulas, and includes unplaced entries', () => {
  const input = day(
    [meeting('=SUM(1,2)', { people: ['+danger'] }), meeting('Only "x"', { size: 99 })],
    [room('@room')]
  );
  const text = csv(input, schedule(input), 'en');
  assert.ok(text.startsWith('\uFEFF'));
  assert.ok(text.includes('"\'=SUM(1,2)","\'@room"'));
  assert.ok(text.includes('"\'+danger"'));
  assert.ok(text.includes('"Only ""x"""'));
  assert.match(text, /Largest room seats 10/);
  assert.equal(text.trim().split('\r\n').length, 3);
});

test('ICS contains scheduled meetings only, escapes text and folds by UTF-8 octets', () => {
  const title = '研讨🎤'.repeat(20) + ',;\\';
  const input = day(
    [meeting(title), meeting(title), meeting('Unplaced', { size: 20 })],
    [room('North, 2;\\')]
  );
  const text = ics(input, schedule(input));
  assert.equal(text.match(/BEGIN:VEVENT/g).length, 2);
  assert.equal(new Set(text.match(/^UID:.*$/gm)).size, 2);
  assert.ok(text.endsWith('END:VCALENDAR\r\n'));
  assert.doesNotMatch(text, /Unplaced|\uFFFD/);
  assert.match(text, /DTSTART:20280229T090000\r\nDTEND:20280229T100000\r\n/);
  assert.match(text, /DTSTAMP:\d{8}T\d{6}Z/);
  assert.ok(text.split('\r\n').every((line) => Buffer.byteLength(line) <= 75));
  const unfolded = text.replace(/\r\n /g, '');
  assert.ok(unfolded.includes('SUMMARY:' + '研讨🎤'.repeat(20) + '\\,\\;\\\\'));
  assert.ok(unfolded.includes('LOCATION:North\\, 2\\;\\\\'));
});
