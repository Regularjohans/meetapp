import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { buildDateChoices, renderDateChoices } from '../public/js/ui/date-strip.js';

test('date choices cross month/year boundaries in local calendar order without changing today', () => {
  const today = new Date(2026, 11, 30, 23, 59);
  const before = today.getTime();
  const choices = buildDateChoices({ today, days: 4 });
  assert.deepEqual(choices.map(choice => choice.key), ['ALL', 'TODAY', 'TOMORROW', '2027-01-01', '2027-01-02']);
  assert.deepEqual(choices.map(choice => choice.label), ['Any day', 'Today', 'Tomorrow', 'Fri 1 Jan 2027', 'Sat 2 Jan 2027']);
  assert.deepEqual(choices.slice(1).map(choice => choice.monthLabel), ['December', 'December', 'January 2027', 'January 2027']);
  assert.deepEqual(choices.slice(1).map(choice => choice.dayLabel), ['Wed 30', 'Thu 31', 'Fri 1', 'Sat 2']);
  assert.deepEqual(choices.slice(1).map(choice => choice.relativeLabel), ['Today', 'Tomorrow', '', '']);
  assert.match(choices[3].ariaLabel, /Friday.*1 January 2027/);
  assert.equal(today.getTime(), before);
});

test('the default wheel contains exactly 365 actual calendar days including leap day', () => {
  const choices = buildDateChoices({ today: new Date(2028, 0, 1, 23, 59), fixedDates: true });
  assert.equal(choices.length, 365);
  assert.equal(new Set(choices.map(choice => choice.key)).size, 365);
  assert.equal(choices[0].key, '2028-01-01');
  assert.equal(choices.at(-1).key, '2028-12-30');
  const leapIndex = choices.findIndex(choice => choice.key === '2028-02-29');
  assert.equal(choices[leapIndex - 1].key, '2028-02-28');
  assert.equal(choices[leapIndex].dayLabel, 'Tue 29');
  assert.equal(choices[leapIndex + 1].key, '2028-03-01');
  const browse = buildDateChoices({ today: new Date(2027, 0, 1) });
  assert.equal(browse.length, 366);
  assert.equal(browse[0].key, 'ALL');
  assert.equal(browse.at(-1).key, '2027-12-31');
});

test('selected dates outside the year remain chronological and invalid or duplicate days are excluded', () => {
  const today = new Date(2027, 0, 1, 12);
  const keys = selectedDate => buildDateChoices({ today, selectedDate }).map(choice => choice.key);
  const future = keys('2028-02-03');
  assert.equal(future.length, 367);
  assert.equal(future.at(-1), '2028-02-03');
  const past = keys('2026-12-31');
  assert.equal(past.length, 367);
  assert.deepEqual(past.slice(0, 4), ['ALL', '2026-12-31', 'TODAY', 'TOMORROW']);
  const expected = keys('ALL');
  for (const selected of ['2027-01-01', '2027-01-02', '2027-01-03', '2027-02-30', '2027-13-01', 'WEEK', 'MONTH', 'not-a-date']) {
    assert.deepEqual(keys(selected), expected);
  }
});

test('all months use full names and dates outside the origin year identify their year', () => {
  const today = new Date(2027, 0, 1, 12);
  const choices = buildDateChoices({ today });
  const monthNames = [...new Set(choices.slice(1).map(choice => choice.monthLabel))];
  assert.deepEqual(monthNames, ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']);
  const selected = selectedDate => buildDateChoices({ today, selectedDate }).find(choice => choice.key === selectedDate);
  assert.equal(selected('2027-01-29').label, 'Fri 29');
  assert.equal(selected('2027-02-05').label, 'Fri 5 Feb');
  assert.equal(selected('2028-02-05').label, 'Sat 5 Feb 2028');
  assert.equal(selected('2028-02-05').monthLabel, 'February 2028');
  assert.equal(selected('2026-12-20').monthLabel, 'December 2026');
});

test('creation uses fixed ISO dates with accurate Today and Tomorrow day numbers', () => {
  const today = new Date(2026, 11, 31, 23, 59);
  const choices = buildDateChoices({ today, days: 4, fixedDates: true });
  assert.deepEqual(choices.map(choice => choice.key), ['2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']);
  assert.deepEqual(choices.map(choice => choice.label), ['Today', 'Tomorrow', 'Sat 2 Jan 2027', 'Sun 3 Jan 2027']);
  assert.deepEqual(choices.map(choice => choice.dayLabel), ['Thu 31', 'Fri 1', 'Sat 2', 'Sun 3']);
  assert.deepEqual(choices.map(choice => choice.relativeLabel), ['Today', 'Tomorrow', '', '']);
  assert.match(choices[0].ariaLabel, /Today, Thursday.*31 December 2026/);
  assert.match(choices[1].ariaLabel, /Tomorrow, Friday.*1 January 2027/);
  assert.equal(buildDateChoices({ today, fixedDates: true }).length, 365);
  assert.equal(buildDateChoices({ today })[0].key, 'ALL');
});

test('creation retains an edited past or calendar-picked later date exactly once', () => {
  const today = new Date(2027, 0, 1, 12);
  const keys = selectedDate => buildDateChoices({ today, days: 3, selectedDate, fixedDates: true }).map(choice => choice.key);
  assert.deepEqual(keys('2026-12-20'), ['2026-12-20', '2027-01-01', '2027-01-02', '2027-01-03']);
  assert.deepEqual(keys('2028-02-05'), ['2027-01-01', '2027-01-02', '2027-01-03', '2028-02-05']);
  for (const selected of ['2027-01-01', '2027-01-02', '2027-02-30', 'ALL', '']) {
    assert.deepEqual(keys(selected), ['2027-01-01', '2027-01-02', '2027-01-03']);
  }
});

test('invalid origins are rejected and requested day counts retain the two-day minimum', () => {
  assert.throws(() => buildDateChoices({ today: new Date('invalid') }), RangeError);
  const today = new Date(2027, 0, 1);
  assert.equal(buildDateChoices({ today, days: Number.NaN }).length, 366);
  assert.equal(buildDateChoices({ today, days: -5 }).length, 3);
  assert.equal(buildDateChoices({ today, days: 3.9 }).length, 4);
});

test('Oslo daylight-saving transitions neither skip nor duplicate a local day', () => {
  const moduleURL = new URL('../public/js/ui/date-strip.js', import.meta.url).href;
  const script = `import { buildDateChoices } from ${JSON.stringify(moduleURL)};
    console.log(JSON.stringify(['2027-03-27T23:30:00','2027-10-30T23:30:00'].map(value => buildDateChoices({today:new Date(value),days:5}).map(({key,dayLabel,relativeLabel})=>({key,dayLabel,relativeLabel})))));`;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], { env: { ...process.env, TZ: 'Europe/Oslo' }, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  const actual = JSON.parse(result.stdout);
  assert.deepEqual(actual.map(choices => choices.map(choice => choice.key)), [
    ['ALL', 'TODAY', 'TOMORROW', '2027-03-29', '2027-03-30', '2027-03-31'],
    ['ALL', 'TODAY', 'TOMORROW', '2027-11-01', '2027-11-02', '2027-11-03'],
  ]);
  assert.deepEqual(actual.map(choices => choices.slice(1, 3).map(({dayLabel, relativeLabel}) => ({dayLabel, relativeLabel}))), [
    [{ dayLabel: 'Sat 27', relativeLabel: 'Today' }, { dayLabel: 'Sun 28', relativeLabel: 'Tomorrow' }],
    [{ dayLabel: 'Sat 30', relativeLabel: 'Today' }, { dayLabel: 'Sun 31', relativeLabel: 'Tomorrow' }],
  ]);
});

test('rendered dates use one source cycle with full months, two-line dates and one selected day', () => {
  const choices = buildDateChoices({ today: new Date(2027, 0, 11), days: 3 });
  const html = renderDateChoices(choices, 'TODAY');
  assert.equal((html.match(/data-loop-content/g) || []).length, 1);
  assert.equal((html.match(/<button /g) || []).length, 4);
  assert.equal((html.match(/aria-pressed="true"/g) || []).length, 1);
  assert.equal((html.match(/class="date-month"/g) || []).length, 3);
  assert.equal((html.match(/class="date-day"/g) || []).length, 3);
  assert.equal((html.match(/class="date-relative"/g) || []).length, 2);
  assert.match(html, /class="date-any">Any day<\/span><\/button>/);
  assert.match(html, /class="explore-day-chip is-active" data-quick-day="TODAY"/);
  assert.match(html, /<span class="date-month">January<\/span><span class="date-day">Mon 11 <span class="date-relative">Today<\/span><\/span>/);
  assert.match(html, /<span class="date-day">Tue 12 <span class="date-relative">Tomorrow<\/span>/);
  assert.doesNotMatch(html, /data-loop-copy|aria-hidden/);
  assert.equal(renderDateChoices(buildDateChoices({ today: new Date(2027, 0, 11), days: 2, fixedDates: true }), '2027-01-12').includes('Any day'), false);
});

test('date rendering escapes every dynamic attribute and label', () => {
  const unsafe = `"'><img src=x onerror=alert(1)>&`;
  const escaped = '&quot;&#39;&gt;&lt;img src=x onerror=alert(1)&gt;&amp;';
  const html = renderDateChoices([
    { key: 'ALL', label: unsafe, ariaLabel: unsafe },
    { key: unsafe, label: unsafe, monthLabel: unsafe, dayLabel: unsafe, relativeLabel: unsafe, ariaLabel: unsafe },
  ], unsafe);
  assert.doesNotMatch(html, /<img|onerror="/);
  assert.ok(html.includes(`data-quick-day="${escaped}"`));
  assert.ok(html.includes(`aria-label="${escaped}"`));
  for (const className of ['date-any', 'date-month', 'date-day', 'date-relative']) {
    assert.ok(html.includes(`class="${className}">${escaped}`));
  }
  assert.equal((html.match(/aria-pressed="true"/g) || []).length, 1);
});
