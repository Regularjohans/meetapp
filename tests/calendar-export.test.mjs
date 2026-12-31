import test from 'node:test';
import assert from 'node:assert/strict';
import { buildActivityIcs, renderAddToCalendarButton } from '../public/js/ui/activity-actions.js';

test('buildActivityIcs produces RFC 5545 calendar event with 30-minute reminder', () => {
  const ics = buildActivityIcs({
    id: 'act-123',
    title: 'Walk, Talk; Coffee',
    description: 'Line 1\nLine 2',
    meeting_spot: 'Aker Brygge, pier',
    city: 'Oslo',
    activity_date: '2027-01-15',
    start_time: '18:00:00',
    end_time: '19:30:00',
  }, new Date('2026-12-26T20:00:00Z'));

  assert.ok(ics);
  const lines = ics.split('\r\n');
  assert.equal(lines[0], 'BEGIN:VCALENDAR');
  assert.equal(lines[lines.length - 1], 'END:VCALENDAR');
  assert.ok(lines.includes('DTSTAMP:20261226T200000Z'));
  assert.ok(lines.includes('DTSTART:20270115T180000'));
  assert.ok(lines.includes('DTEND:20270115T193000'));
  assert.ok(lines.includes('SUMMARY:Walk\\, Talk\\; Coffee'));
  assert.ok(lines.includes('LOCATION:Aker Brygge\\, pier\\, Oslo'));
  assert.ok(lines.includes('TRIGGER:-PT30M'));
  assert.ok(lines.includes('URL:https://regularjohans.github.io/wannajoin/?activity=act-123'));
  assert.ok(ics.includes('Line 1\\nLine 2'));
});

test('buildActivityIcs defaults missing or invalid end_time to +60 min capped at 23:59', () => {
  const normal = buildActivityIcs({
    id: 'act-2', title: 'Sauna', activity_date: '2027-02-01', start_time: '17:15',
  });
  assert.ok(normal.includes('DTSTART:20270201T171500'));
  assert.ok(normal.includes('DTEND:20270201T181500'));

  const late = buildActivityIcs({
    id: 'act-3', title: 'Late walk', activity_date: '2027-02-01', start_time: '23:30', end_time: '23:00',
  });
  assert.ok(late.includes('DTSTART:20270201T233000'));
  assert.ok(late.includes('DTEND:20270201T235900'));
});

test('buildActivityIcs and renderAddToCalendarButton safely skip invalid dates or times', () => {
  assert.equal(buildActivityIcs({ id: 'x', title: 'Bad' }), null);
  assert.equal(buildActivityIcs({ id: 'x', title: 'Bad', activity_date: '2027-01-01' }), null);
  assert.equal(renderAddToCalendarButton({ id: 'x', title: 'Bad' }), '');
  const html = renderAddToCalendarButton({ id: 'act-1', title: 'Walk', activity_date: '2027-01-01', start_time: '12:00' });
  assert.match(html, /data-add-calendar="act-1"/);
  assert.match(html, /Add to phone calendar/);
});
