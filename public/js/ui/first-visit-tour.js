const STORAGE_KEY = 'wannajoin_first_visit_tour_v1';
const finishedDocuments = new WeakSet();
const shownWithoutStorage = new WeakSet();
const activeTours = new WeakMap();
const STEPS = [
  ['.discovery-search-row', 'Find your kind of fun', 'Open a plan to see the details and join. Search or open the colorful filters for ideas and dates.'],
  ['#create-activity', 'Make something happen', 'Create a plan or ask for help. People nearby can join.'],
  ['.bottom-nav [data-tab="active"]', 'Plan together', 'Your hosted and joined plans live here. Use their comments to sort out the details.'],
  ['#calendar-button', 'See what’s coming up', 'Your plans appear in Calendar automatically.'],
  ['.bottom-nav [data-tab="feed"]', 'Share the good bits', 'Share a story or photo from an activity you joined or hosted.'],
];

// Only explicit dismissal is remembered. Route cleanup leaves the tour eligible
// for a later visit; blocked storage gets one attempt per document instead.
export function startFirstVisitTour({ container, signal } = {}) {
  const noop = () => {};
  const doc = container?.ownerDocument;
  const win = doc?.defaultView;
  if (!container?.isConnected || !win || signal?.aborted ||
      win.Capacitor?.isNativePlatform?.() || activeTours.has(doc) ||
      finishedDocuments.has(doc) || shownWithoutStorage.has(doc) ||
      doc.querySelector('dialog[open], #modal-backdrop')) return noop;

  let storage;
  try {
    storage = win.localStorage;
    if (storage.getItem(STORAGE_KEY) !== null) return noop;
  } catch { storage = null; }

  const targets = STEPS.map(([selector], index) => (index < 2 ? container : doc).querySelector(selector));
  if (targets.some(target => !target?.getClientRects().length)) return noop;

  const make = (tag, className, text) => {
    const element = doc.createElement(tag);
    element.className = className;
    if (text) element.textContent = text;
    return element;
  };
  const dialog = make('dialog', 'first-visit-tour');
  if (typeof dialog.showModal !== 'function') return noop;
  dialog.setAttribute('aria-labelledby', 'first-visit-tour-title');
  dialog.setAttribute('aria-describedby', 'first-visit-tour-copy first-visit-tour-progress');
  const spotlight = make('div', 'first-visit-tour-spotlight');
  spotlight.setAttribute('aria-hidden', 'true');
  const panel = make('div', 'first-visit-tour-panel');
  const progress = make('p', 'first-visit-tour-progress');
  progress.id = 'first-visit-tour-progress';
  const title = make('h2', 'first-visit-tour-title');
  title.id = 'first-visit-tour-title';
  title.tabIndex = -1;
  title.autofocus = true;
  title.setAttribute('aria-describedby', 'first-visit-tour-copy first-visit-tour-progress');
  const copy = make('p', 'first-visit-tour-copy');
  copy.id = 'first-visit-tour-copy';
  const actions = make('div', 'first-visit-tour-actions');
  const skip = make('button', 'first-visit-tour-skip', 'Skip');
  const back = make('button', 'first-visit-tour-back', 'Back');
  const next = make('button', 'first-visit-tour-next', 'Next');
  for (const button of [skip, back, next]) button.type = 'button';
  actions.append(skip, back, next);
  panel.append(progress, title, copy, actions);
  dialog.append(spotlight, panel);

  const invoker = doc.activeElement;
  let index = 0;
  let closed = false;
  let frame = 0;
  let observer;
  const clamp = (value, low, high) => Math.max(low, Math.min(value, Math.max(low, high)));

  function position() {
    frame = 0;
    if (closed) return;
    const target = targets[index];
    if (!container.isConnected || !target.isConnected || !target.getClientRects().length) {
      cleanup(false);
      return;
    }
    const viewport = win.visualViewport;
    const viewLeft = viewport?.offsetLeft || 0;
    const viewTop = viewport?.offsetTop || 0;
    const viewRight = viewLeft + (viewport?.width || win.innerWidth);
    const viewBottom = viewTop + (viewport?.height || win.innerHeight);
    const padding = win.getComputedStyle(dialog);
    const left = viewLeft + (parseFloat(padding.paddingLeft) || 12);
    const top = viewTop + (parseFloat(padding.paddingTop) || 12);
    const right = viewRight - (parseFloat(padding.paddingRight) || 12);
    let bottom = viewBottom - (parseFloat(padding.paddingBottom) || 12);
    const navRect = doc.querySelector('.bottom-nav')?.getBoundingClientRect();
    if (navRect?.height && navRect.top > top && navRect.top < viewBottom) bottom = Math.min(bottom, navRect.top - 12);
    panel.style.width = `${Math.max(1, Math.min(328, right - left))}px`;
    panel.style.maxHeight = `${Math.max(1, bottom - top)}px`;
    const rect = target.getBoundingClientRect();
    const width = panel.offsetWidth;
    const height = panel.offsetHeight;
    const below = rect.bottom + 14;
    const above = rect.top - height - 14;
    const preferredTop = below + height <= bottom || above < top ? below : above;
    panel.style.left = `${clamp(rect.left + rect.width / 2 - width / 2, left, right - width)}px`;
    panel.style.top = `${clamp(preferredTop, top, bottom - height)}px`;

    const holeLeft = Math.max(viewLeft + 4, rect.left - 4);
    const holeTop = Math.max(viewTop + 4, rect.top - 4);
    const holeWidth = Math.min(viewRight - 4, rect.right + 4) - holeLeft;
    const holeHeight = Math.min(viewBottom - 4, rect.bottom + 4) - holeTop;
    spotlight.hidden = holeWidth <= 0 || holeHeight <= 0;
    dialog.classList.toggle('is-unanchored', spotlight.hidden);
    Object.assign(spotlight.style, {
      left: `${holeLeft}px`, top: `${holeTop}px`,
      width: `${Math.max(0, holeWidth)}px`, height: `${Math.max(0, holeHeight)}px`,
    });
  }

  function queuePosition() {
    if (!frame && !closed) frame = win.requestAnimationFrame(position);
  }

  function showStep(focus = true) {
    progress.textContent = `Quick tour · ${index + 1} of ${STEPS.length}`;
    title.textContent = STEPS[index][1];
    copy.textContent = STEPS[index][2];
    back.hidden = index === 0;
    next.textContent = index === STEPS.length - 1 ? 'Got it' : 'Next';
    panel.scrollTop = 0;
    position();
    if (focus && !closed) title.focus({ preventScroll: true });
  }

  function finish(status) {
    if (closed) return;
    finishedDocuments.add(doc);
    try { storage?.setItem(STORAGE_KEY, status); } catch {}
    cleanup();
  }

  function keydown(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      finish('skipped');
    } else if (event.key === 'Tab') {
      const buttons = [skip, back, next].filter(button => !button.hidden);
      const current = buttons.indexOf(doc.activeElement);
      if (current < 0 || (event.shiftKey ? current === 0 : current === buttons.length - 1)) {
        event.preventDefault();
        buttons[event.shiftKey ? buttons.length - 1 : 0].focus({ preventScroll: true });
      }
    }
  }

  const focusin = event => {
    if (!closed && !dialog.contains(event.target)) title.focus({ preventScroll: true });
  };
  const cancel = event => { event.preventDefault(); finish('skipped'); };
  const abort = () => cleanup(false);

  function cleanup(restoreFocus = true) {
    if (closed) return;
    closed = true;
    if (frame) win.cancelAnimationFrame(frame);
    observer?.disconnect();
    doc.removeEventListener('keydown', keydown, true);
    doc.removeEventListener('focusin', focusin, true);
    doc.removeEventListener('scroll', queuePosition, true);
    container.removeEventListener('animationend', queuePosition);
    win.removeEventListener('resize', queuePosition);
    win.visualViewport?.removeEventListener('resize', queuePosition);
    win.visualViewport?.removeEventListener('scroll', queuePosition);
    signal?.removeEventListener('abort', abort);
    dialog.removeEventListener('cancel', cancel);
    dialog.removeEventListener('close', abort);
    if (dialog.open) dialog.close();
    dialog.remove();
    activeTours.delete(doc);
    if (restoreFocus && container.isConnected) {
      const returnTo = invoker?.isConnected && invoker !== doc.body && !invoker.disabled
        ? invoker : container.querySelector('.explore-filters-btn');
      returnTo?.focus({ preventScroll: true });
    }
  }

  skip.onclick = () => finish('skipped');
  back.onclick = () => { if (index > 0) { index--; showStep(); } };
  next.onclick = () => {
    if (index === STEPS.length - 1) finish('completed');
    else { index++; showStep(); }
  };
  doc.body.append(dialog);
  activeTours.set(doc, cleanup);
  showStep(false);
  try { dialog.showModal(); } catch { cleanup(false); return noop; }
  if (!storage) shownWithoutStorage.add(doc);
  doc.addEventListener('keydown', keydown, true);
  doc.addEventListener('focusin', focusin, true);
  doc.addEventListener('scroll', queuePosition, true);
  container.addEventListener('animationend', queuePosition);
  win.addEventListener('resize', queuePosition);
  win.visualViewport?.addEventListener('resize', queuePosition);
  win.visualViewport?.addEventListener('scroll', queuePosition);
  signal?.addEventListener('abort', abort, { once: true });
  dialog.addEventListener('cancel', cancel);
  dialog.addEventListener('close', abort);
  if (win.ResizeObserver) {
    observer = new win.ResizeObserver(queuePosition);
    [panel, ...targets].forEach(target => observer.observe(target));
  }
  position();
  return cleanup;
}
