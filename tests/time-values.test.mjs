import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseMeetupTime,
  formatMeetupTime,
  parseDuration,
  formatDuration,
  calculateEndTime,
  calculateDurationMinutes,
} from '../public/js/time-values.js';

test('meetup times accept whole hours, clock notation and phone-keyboard digits', () => {
  const inputs = [
    ['0', 0], ['00', 0], ['7', 420], ['07', 420], ['23', 1380],
    ['0:00', 0], ['07:05', 425], ['7:05', 425], ['23:59', 1439],
    ['705', 425], ['0705', 425], ['045', 45], ['0015', 15], ['2359', 1439],
    ['000', 0], ['0000', 0], ['240', 160], ['  9:30 \n', 570],
  ];
  for (const [input, expected] of inputs) {
    assert.equal(parseMeetupTime(input), expected, JSON.stringify(input));
  }
});

test('incomplete or malformed typing never produces a usable time or duration', () => {
  const inputs = [
    '', ' ', '1:', '1:3', ':30', '12:345', '12345', '1:30:00',
    '24', '24:00', '2400', '23:60', '1260', '060', '99:00',
    '-1', '-1:30', '+1', '1.5', '1,5', '1e2', '0x10',
    '1 :30', '1: 30', '1 30', '1h30', '9am', '１２:３０',
    null, undefined, 0, 60, NaN, true, {}, [],
  ];
  for (const input of inputs) {
    assert.equal(parseMeetupTime(input), null, String(input));
    assert.equal(parseDuration(input), null, String(input));
  }
});

test('duration uses hours and minutes, preserving short saved durations exactly', () => {
  const inputs = [
    ['1', 60], ['01', 60], ['2', 120], ['130', 90], ['0130', 90],
    ['0:45', 45], ['045', 45], [' 00:01 ', 1], ['001', 1],
    ['0:14', 14], ['014', 14], ['23:59', 1439],
  ];
  for (const [input, expected] of inputs) {
    assert.equal(parseDuration(input), expected, input);
  }
  for (const input of ['0', '00', '0:00', '00:00', '000', '0000']) {
    assert.equal(parseDuration(input), null, input);
  }
  for (let minutes = 1; minutes < 15; minutes++) {
    assert.equal(parseDuration(formatDuration(minutes)), minutes);
    assert.equal(calculateEndTime(600, minutes).endTime, `10:${String(minutes).padStart(2, '0')}`);
  }
});

test('time and duration displays normalize without changing minute precision', () => {
  assert.equal(formatMeetupTime(0), '00:00');
  assert.equal(formatMeetupTime(425), '07:05');
  assert.equal(formatMeetupTime(1439), '23:59');
  assert.equal(formatDuration(0), '0:00');
  assert.equal(formatDuration(5), '0:05');
  assert.equal(formatDuration(90), '1:30');
  assert.equal(formatDuration(1439), '23:59');
  for (const invalid of [-1, 1440, 1.5, NaN, Infinity, '60', null, undefined]) {
    assert.equal(formatMeetupTime(invalid), '');
    assert.equal(formatDuration(invalid), '');
  }
});

test('every supported minute can round-trip through the editable display', () => {
  for (let total = 0; total < 1440; total++) {
    assert.equal(parseMeetupTime(formatMeetupTime(total)), total);
    assert.equal(parseDuration(formatDuration(total)), total === 0 ? null : total);
  }
});

test('end-time calculation permits midnight starts and an end of 23:59', () => {
  assert.deepEqual(calculateEndTime(0, 1), { valid: true, endTime: '00:01', endsNextDay: false, error: '' });
  assert.deepEqual(calculateEndTime(0, 1439), { valid: true, endTime: '23:59', endsNextDay: false, error: '' });
  assert.deepEqual(calculateEndTime(1438, 1), { valid: true, endTime: '23:59', endsNextDay: false, error: '' });
});

test('ending at midnight or past midnight wraps into the next day', () => {
  assert.deepEqual(calculateEndTime(1410, 30), { valid: true, endTime: '00:00', endsNextDay: true, error: '' });
  assert.deepEqual(calculateEndTime(1410, 120), { valid: true, endTime: '01:30', endsNextDay: true, error: '' });
  assert.deepEqual(calculateEndTime(1439, 1), { valid: true, endTime: '00:00', endsNextDay: true, error: '' });
  assert.deepEqual(calculateEndTime(1, 1439), { valid: true, endTime: '00:00', endsNextDay: true, error: '' });
  assert.deepEqual(calculateEndTime(1380, 60), { valid: true, endTime: '00:00', endsNextDay: true, error: '' });
  assert.deepEqual(calculateEndTime(1380, 90), { valid: true, endTime: '00:30', endsNextDay: true, error: '' });
  assert.deepEqual(calculateEndTime(900, 1000), { valid: true, endTime: '07:40', endsNextDay: true, error: '' });
});

test('calculateDurationMinutes round-trips same-day and overnight durations and rejects equal times', () => {
  assert.equal(calculateDurationMinutes(600, 600), null);
  assert.equal(calculateDurationMinutes(1410, 1410), null);
  assert.equal(calculateDurationMinutes(null, 60), null);
  assert.equal(calculateDurationMinutes(60, 1440), null);
  assert.equal(calculateDurationMinutes(1410, 90), 120);
  assert.equal(calculateDurationMinutes(1439, 0), 1);
  assert.equal(calculateDurationMinutes(0, 1439), 1439);
  for (let start = 0; start < 1440; start += 97) {
    for (let dur = 1; dur < 1440; dur += 61) {
      const result = calculateEndTime(start, dur);
      assert.equal(result.valid, true);
      assert.equal(calculateDurationMinutes(start, parseMeetupTime(result.endTime)), dur);
    }
  }
});

test('missing, zero and invalid values cannot silently become an end time', () => {
  for (const start of [null, undefined, NaN, -1, 1440, 0.5, '60']) {
    assert.deepEqual(calculateEndTime(start, 30), {
      valid: false, endTime: null, endsNextDay: false, error: 'Choose a meetup time.',
    });
  }
  for (const duration of [null, undefined, NaN, 0, -1, 1440, 0.5, '60']) {
    assert.deepEqual(calculateEndTime(600, duration), {
      valid: false, endTime: null, endsNextDay: false, error: 'Choose a duration longer than zero.',
    });
  }
});

test('changing the meetup time preserves the chosen duration across midnight and zero-duration recovery', () => {
  const duration = parseDuration('130');
  assert.equal(calculateEndTime(parseMeetupTime('9'), duration).endTime, '10:30');
  assert.deepEqual(calculateEndTime(parseMeetupTime('23'), duration), {
    valid: true, endTime: '00:30', endsNextDay: true, error: '',
  });
  assert.equal(calculateEndTime(parseMeetupTime('14'), duration).endTime, '15:30');
  assert.equal(formatDuration(duration), '1:30');
  assert.equal(calculateEndTime(parseMeetupTime('23'), 0).valid, false);
});
