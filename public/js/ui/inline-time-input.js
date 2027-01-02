// Adjust only the digits under the pointer/caret; hours and minutes loop
// independently, matching the previous wheels without another visible control.
export function stepClockPart(total, part, delta) {
  const hours = Math.floor(total / 60), minutes = total % 60;
  const wrap = (value, size) => ((value % size) + size) % size;
  return part === 'hours' ? wrap(hours + delta, 24) * 60 + minutes : hours * 60 + wrap(minutes + delta, 60);
}

export function mountInlineTimeInput(input, { getValue, onChange, signal } = {}) {
  const controller = new AbortController();
  const options = { signal: controller.signal };
  let gesture = null, wheelRemainder = 0, lastWheel = 0, lastPart;
  let suppressClick = false, clickTimer;
  const canAdjust = () => !input.disabled && !controller.signal.aborted && getValue() !== null;
  const pointerPart = x => x < input.getBoundingClientRect().left + input.getBoundingClientRect().width / 2 ? 'hours' : 'minutes';
  function caretPart() {
    const colon = input.value.indexOf(':');
    if (input.selectionStart !== input.selectionEnd) return colon >= 0 && input.selectionEnd <= colon ? 'hours' : 'minutes';
    return input.selectionStart <= (colon < 0 ? input.value.length - 2 : colon) ? 'hours' : 'minutes';
  }
  function step(part, delta) {
    if (!delta || !canAdjust()) return;
    onChange(stepClockPart(getValue(), part, delta));
  }
  function reset() {
    const id = gesture?.id;
    gesture = null;
    wheelRemainder = 0;
    if (id != null && input.hasPointerCapture?.(id)) input.releasePointerCapture(id);
  }
  input.addEventListener('wheel', event => {
    if (event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY) || !canAdjust()) return;
    event.preventDefault();
    const part = pointerPart(event.clientX);
    if (event.timeStamp - lastWheel > 250 || part !== lastPart || Math.sign(wheelRemainder) !== Math.sign(event.deltaY)) wheelRemainder = 0;
    lastWheel = event.timeStamp; lastPart = part;
    const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 48 : 1);
    wheelRemainder += Math.max(-1, Math.min(1, pixels / 40));
    const delta = Math.trunc(wheelRemainder);
    if (delta) { wheelRemainder -= delta; step(part, delta); }
  }, { ...options, passive: false });
  input.addEventListener('keydown', event => {
    if ((event.key === 'ArrowUp' || event.key === 'ArrowDown') && !event.ctrlKey && !event.metaKey && !event.altKey && canAdjust()) {
      event.preventDefault();
      const part = caretPart();
      step(part, event.key === 'ArrowUp' ? 1 : -1);
      const colon = input.value.indexOf(':');
      const caret = part === 'hours' ? 0 : colon + 1;
      input.setSelectionRange(caret, caret);
    }
  }, options);
  input.addEventListener('pointerdown', event => {
    if (event.pointerType === 'mouse' || event.isPrimary === false || input.disabled || event.button > 0) return;
    // A swipe must not open the keyboard. A tap focuses the same input below.
    event.preventDefault();
    gesture = { id: event.pointerId, y: event.clientY, part: pointerPart(event.clientX), value: getValue(), steps: 0, moved: false };
    input.setPointerCapture?.(event.pointerId);
  }, { ...options, passive: false });
  input.addEventListener('pointermove', event => {
    if (!gesture || gesture.id !== event.pointerId) return;
    const distance = gesture.y - event.clientY;
    if (Math.abs(distance) > 8) gesture.moved = true;
    if (!gesture.moved || gesture.value === null || input.disabled) return;
    event.preventDefault();
    const steps = Math.trunc(distance / 16);
    if (steps !== gesture.steps) {
      gesture.steps = steps;
      onChange(stepClockPart(gesture.value, gesture.part, steps));
    }
  }, { ...options, passive: false });
  input.addEventListener('pointerup', event => {
    if (!gesture || gesture.id !== event.pointerId) return;
    const { moved, part } = gesture;
    const wasFocused = document.activeElement === input;
    reset();
    suppressClick = true;
    clearTimeout(clickTimer);
    clickTimer = setTimeout(() => { suppressClick = false; }, 400);
    if (!moved) {
      input.focus({ preventScroll: true });
      if (!wasFocused) input.select();
      else {
        const colon = input.value.indexOf(':');
        if (colon >= 0) input.setSelectionRange(part === 'hours' ? 0 : colon + 1, part === 'hours' ? colon : input.value.length);
      }
    }
  }, options);
  input.addEventListener('click', event => {
    if (suppressClick) { event.preventDefault(); suppressClick = false; }
  }, options);
  input.addEventListener('pointercancel', reset, options);
  input.addEventListener('lostpointercapture', reset, options);
  input.addEventListener('input', reset, options);
  input.addEventListener('blur', reset, options);
  function cleanup() { reset(); clearTimeout(clickTimer); controller.abort(); }
  if (signal?.aborted) cleanup();
  else signal?.addEventListener('abort', cleanup, { once: true });
  return { reset, cleanup };
}
