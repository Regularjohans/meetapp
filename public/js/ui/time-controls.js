import { escapeHtml } from '../constants.js';
import { calculateEndTime, formatDuration, formatMeetupTime, parseDuration, parseMeetupTime } from '../time-values.js';
import { mountInlineTimeInput } from './inline-time-input.js';

export function renderTimeControls({ start, duration }) {
  const fields = [
    { key: 'start', label: 'Meetup time', value: start },
    { key: 'duration', label: 'Duration', value: formatDuration(duration) },
  ];
  return `<div class="post-time-controls"><span id="post-time-help" class="sr-only">Scroll or swipe up and down on the hours or minutes to adjust. Tap to type. Arrow keys adjust the digits at the cursor.</span>${fields.map(({ key, label, value }) => `<div class="post-time-control" data-time-control="${key}">
    <div class="post-time-row">
      <label class="post-time-label" for="post-${key}">${label}${key === 'duration' ? ' <small>h:mm</small>' : ''}</label>
      <input id="post-${key}" aria-label="${label}${key === 'duration' ? ' in hours and minutes' : ''}" name="${key === 'start' ? 'start_time' : 'duration'}" class="post-time-entry" type="text" inputmode="numeric" maxlength="5" autocomplete="off" spellcheck="false" enterkeyhint="done" value="${escapeHtml(value)}" aria-describedby="post-end-label post-time-help" title="Scroll hours or minutes · tap to type" required />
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
    control: null,
  }));
  const start = fields.find(field => field.key === 'start');
  const duration = fields.find(field => field.key === 'duration');

  function sync({ normalize = false } = {}) {
    const startMinutes = parseMeetupTime(start.input.value);
    const durationMinutes = parseDuration(duration.input.value);
    const result = { ...calculateEndTime(startMinutes, durationMinutes), startMinutes, durationMinutes };
    const startError = startMinutes === null ? 'Enter a time like 18:30.' : '';
    const durationError = durationMinutes === null
      ? 'Enter a duration like 1:30 (1 hour, 30 minutes).' : startError ? '' : result.error;
    start.input.setCustomValidity(enabled ? startError : '');
    duration.input.setCustomValidity(enabled ? durationError : '');
    for (const field of fields) {
      const total = parseMeetupTime(field.input.value);
      if (normalize && total !== null) field.input.value = field === start ? formatMeetupTime(total) : formatDuration(total);
    }
    onChange(result);
    return result;
  }
  function flush() {
    fields.forEach(field => field.control.reset());
    return sync({ normalize: true });
  }
  for (const field of fields) {
    field.control = mountInlineTimeInput(field.input, {
      signal: controller.signal,
      getValue: () => parseMeetupTime(field.input.value),
      onChange(total) {
        field.input.value = field === start ? formatMeetupTime(total) : formatDuration(total);
        sync();
      },
    });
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
    if (enabled !== Boolean(value)) flush();
    enabled = Boolean(value);
    for (const field of fields) {
      field.input.disabled = !enabled;
      field.input.required = enabled;
    }
    return sync();
  }
  function setValues({ start: nextStart, duration: nextDuration }) {
    fields.forEach(field => field.control.reset());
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
