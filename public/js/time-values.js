const MINUTES_PER_DAY = 24 * 60;

function validMinutes(value) {
  return Number.isInteger(value) && value >= 0 && value < MINUTES_PER_DAY;
}

// Whole hours, clock notation and compact numeric-keyboard input share one
// grammar. Incomplete typing stays invalid until both minute digits are present.
function parseClockValue(raw) {
  if (typeof raw !== 'string') return null;
  const value = raw.trim();
  let hours;
  let minutes;
  if (/^\d{1,2}$/.test(value)) {
    hours = Number(value);
    minutes = 0;
  } else {
    const match = /^(\d{1,2}):?(\d{2})$/.exec(value);
    if (!match) return null;
    hours = Number(match[1]);
    minutes = Number(match[2]);
  }
  return hours <= 23 && minutes <= 59 ? hours * 60 + minutes : null;
}

export function parseMeetupTime(raw) {
  return parseClockValue(raw);
}

export function formatMeetupTime(total) {
  if (!validMinutes(total)) return '';
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

export function parseDuration(raw) {
  const total = parseClockValue(raw);
  return total !== null && total > 0 ? total : null;
}

export function formatDuration(total) {
  if (!validMinutes(total)) return '';
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export function calculateEndTime(startMinutes, durationMinutes) {
  if (!validMinutes(startMinutes)) {
    return { valid: false, endTime: null, endsNextDay: false, error: 'Choose a meetup time.' };
  }
  if (!validMinutes(durationMinutes) || durationMinutes === 0) {
    return { valid: false, endTime: null, endsNextDay: false, error: 'Choose a duration longer than zero.' };
  }
  const total = startMinutes + durationMinutes;
  const endsNextDay = total >= MINUTES_PER_DAY;
  return { valid: true, endTime: formatMeetupTime(total % MINUTES_PER_DAY), endsNextDay, error: '' };
}

export function calculateDurationMinutes(startMinutes, endMinutes) {
  if (!validMinutes(startMinutes) || !validMinutes(endMinutes) || startMinutes === endMinutes) {
    return null;
  }
  return endMinutes > startMinutes
    ? endMinutes - startMinutes
    : MINUTES_PER_DAY - startMinutes + endMinutes;
}
