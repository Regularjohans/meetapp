import { escapeHtml } from '../constants.js';
import { calculateEndTime, formatDuration, formatMeetupTime, parseDuration, parseMeetupTime } from '../time-values.js';
import { mountTimeWheel, renderTimeWheel } from './time-wheel.js';

const CHEVRON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';

export function renderTimeControls({ start, duration }) {
  const fields = [
    { key: 'start', label: 'Meetup time', value: start, total: parseMeetupTime(start) ?? 0 },
    { key: 'duration', label: 'Duration', value: formatDuration(duration), total: duration },
  ];
  return `<div class="post-time-controls">${fields.map(({ key, label, value, total }) => `<div class="post-time-control" data-time-control="${key}">
    <div class="post-time-row">
      <button type="button" class="post-time-toggle" aria-controls="post-${key}-wheels" aria-expanded="false"><span>${label}${key === 'duration' ? ' <small>h:mm</small>' : ''}</span>${CHEVRON}</button>
      <label class="sr-only" for="post-${key}">${label}${key === 'duration' ? ' in hours and minutes' : ''}</label>
      <input id="post-${key}" name="${key === 'start' ? 'start_time' : 'duration'}" class="post-time-entry" type="text" inputmode="numeric" maxlength="5" autocomplete="off" spellcheck="false" enterkeyhint="done" value="${escapeHtml(value)}" aria-describedby="post-end-label" required />
    </div>
    <div id="post-${key}-wheels" class="time-wheel-pair" role="group" aria-label="${label}" hidden>
      ${renderTimeWheel({ id: `post-${key}-hours`, label: 'Hours', count: 24, value: Math.floor(total / 60), unit: 'hours' })}
      ${renderTimeWheel({ id: `post-${key}-minutes`, label: 'Minutes', count: 60, value: total % 60, unit: 'minutes' })}
    </div>
  </div>`).join('')}</div>`;
}

export function mountTimeControls(container, { signal, onChange = () => {} } = {}) {
  let enabled = true;
  let disposed = false;
  const controller = new AbortController();
  const listeners = { signal: controller.signal };
  const fields = [...container.querySelectorAll('[data-time-control]')].map(element => ({
    key: element.dataset.timeControl,
    input: element.querySelector('.post-time-entry'),
    toggle: element.querySelector('.post-time-toggle'),
    panel: element.querySelector('.time-wheel-pair'),
    wheels: [],
  }));
  const start = fields.find(field => field.key === 'start');
  const duration = fields.find(field => field.key === 'duration');

  function sync({ normalize = false, syncWheels = true } = {}) {
    const startMinutes = parseMeetupTime(start.input.value);
    const durationMinutes = parseDuration(duration.input.value);
    const result = { ...calculateEndTime(startMinutes, durationMinutes), startMinutes, durationMinutes };
    const startError = startMinutes === null ? 'Enter a time like 18:30.' : '';
    const durationError = durationMinutes === null
      ? 'Enter a duration like 1:30 (1 hour, 30 minutes).' : startError ? '' : result.error;
    start.input.setCustomValidity(enabled ? startError : '');
    duration.input.setCustomValidity(enabled ? durationError : '');
    for (const field of fields) {
      // Zero is retained in the wheels so an invalid 0:00 duration can be corrected.
      const total = parseMeetupTime(field.input.value);
      if (total !== null) {
        if (normalize) field.input.value = field === start ? formatMeetupTime(total) : formatDuration(total);
        if (syncWheels) {
          field.wheels[0]?.setValue(Math.floor(total / 60));
          field.wheels[1]?.setValue(total % 60);
        }
      }
    }
    onChange(result);
    return result;
  }
  function flush() {
    for (const field of fields) for (const wheel of field.wheels) wheel.flush();
    return sync({ normalize: true });
  }
  function close(field) {
    if (field.panel.hidden) return;
    for (const wheel of field.wheels) wheel.setVisible(false);
    field.panel.hidden = true;
    field.toggle.setAttribute('aria-expanded', 'false');
  }
  for (const field of fields) {
    field.wheels = [...field.panel.querySelectorAll('[data-time-wheel]')].map((element, index) => mountTimeWheel(element, {
      signal: controller.signal,
      onChange(value) {
        const current = parseMeetupTime(field.input.value) ?? 0;
        const total = index === 0 ? value * 60 + current % 60 : Math.floor(current / 60) * 60 + value;
        field.input.value = field === start ? formatMeetupTime(total) : formatDuration(total);
        sync({ syncWheels: false });
      },
    }));
    field.wheels.forEach(wheel => wheel.setVisible(false));
    field.toggle.addEventListener('click', () => {
      const opening = field.panel.hidden;
      flush();
      fields.forEach(close);
      if (opening && enabled) {
        field.panel.hidden = false;
        field.toggle.setAttribute('aria-expanded', 'true');
        field.wheels.forEach(wheel => wheel.setVisible(true));
      }
    }, listeners);
    field.input.addEventListener('focus', () => {
      flush();
      fields.forEach(close);
      field.input.select();
    }, listeners);
    field.input.addEventListener('input', () => sync(), listeners);
    field.input.addEventListener('blur', () => sync({ normalize: true }), listeners);
    field.input.addEventListener('keydown', event => {
      if (event.key === 'Enter') {
        event.preventDefault();
        sync({ normalize: true });
        field.input.blur();
      }
    }, listeners);
  }
  function setEnabled(value) {
    if (enabled !== Boolean(value)) { flush(); fields.forEach(close); }
    enabled = Boolean(value);
    for (const field of fields) {
      field.input.disabled = !enabled;
      field.input.required = enabled;
      field.toggle.disabled = !enabled;
      field.panel.querySelectorAll('input').forEach(input => { input.disabled = !enabled; });
    }
    return sync({ syncWheels: false });
  }
  function setValues({ start: nextStart, duration: nextDuration }) {
    fields.forEach(close);
    start.input.value = nextStart;
    duration.input.value = formatDuration(nextDuration);
    return sync({ normalize: true });
  }
  function cleanup() {
    if (disposed) return;
    disposed = true;
    controller.abort();
    signal?.removeEventListener('abort', cleanup);
  }
  if (signal?.aborted) cleanup();
  else signal?.addEventListener('abort', cleanup, { once: true });
  return { sync, flush, setEnabled, setValues, cleanup };
}
