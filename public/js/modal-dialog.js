const FOCUSABLE = 'a[href], button, input:not([type="hidden"]), select, textarea, summary, [tabindex], [contenteditable="true"]';
let nextHeadingId = 0;

// Keep the shared modal wrapper stable for callers that bind their own actions.
export function createModalController(modalRoot) {
  const doc = modalRoot.ownerDocument;
  let active = null;

  const available = element => !element.matches(':disabled') &&
    !element.closest('[hidden], [inert], [aria-hidden="true"]') &&
    element.getClientRects().length > 0 &&
    doc.defaultView.getComputedStyle(element).visibility !== 'hidden';

  const focusable = dialog => [...dialog.querySelectorAll(FOCUSABLE)]
    .filter(element => element.tabIndex >= 0 && available(element))
    .sort((a, b) => (a.tabIndex > 0 ? a.tabIndex : Infinity) - (b.tabIndex > 0 ? b.tabIndex : Infinity));

  function close(restoreFocus = true) {
    if (!active) return;
    const previous = active;
    active = null;
    previous.cleanup();
    modalRoot.replaceChildren();
    if (restoreFocus && previous.invoker?.isConnected && available(previous.invoker)) {
      previous.invoker.focus({ preventScroll: true });
    }
  }

  function show(html) {
    // A replacement belongs to the same interaction: return to its original
    // invoker rather than a button in the modal that is about to be removed.
    const invoker = active ? active.invoker : doc.activeElement;
    close(false);
    modalRoot.innerHTML = `<div class="modal-backdrop" id="modal-backdrop">
      <div class="modal-card" role="dialog" aria-modal="true" tabindex="-1">${html}</div>
    </div>`;
    const backdrop = modalRoot.querySelector('#modal-backdrop');
    const dialog = backdrop.querySelector('[role="dialog"]');
    const heading = dialog.querySelector('h1, h2, h3, h4, h5, h6, [role="heading"]');
    if (heading) {
      if (!heading.id) {
        let id;
        do { id = `modal-heading-${++nextHeadingId}`; } while (doc.getElementById(id));
        heading.id = id;
      }
      dialog.setAttribute('aria-labelledby', heading.id);
    } else {
      dialog.setAttribute('aria-label', 'Dialog');
    }

    const state = { invoker, dialog, cleanup: null };
    const focusFirst = () => {
      const preferred = dialog.querySelector('[data-modal-initial-focus], [autofocus]');
      const target = preferred && available(preferred) ? preferred : focusable(dialog)[0] || dialog;
      target.focus({ preventScroll: true });
    };
    const keydown = event => {
      if (active !== state) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        close();
      } else if (event.key === 'Tab') {
        const targets = focusable(dialog);
        const index = targets.indexOf(doc.activeElement);
        if (!targets.length || index === -1 || (event.shiftKey ? index === 0 : index === targets.length - 1)) {
          event.preventDefault();
          (targets.length ? targets[event.shiftKey ? targets.length - 1 : 0] : dialog).focus({ preventScroll: true });
        }
      }
    };
    const focusin = event => {
      if (active === state && !dialog.contains(event.target)) focusFirst();
    };
    const clickBackdrop = event => {
      if (active === state && event.target === backdrop) close();
    };
    state.cleanup = () => {
      doc.removeEventListener('keydown', keydown, true);
      doc.removeEventListener('focusin', focusin, true);
      backdrop.removeEventListener('click', clickBackdrop);
    };
    active = state;
    doc.addEventListener('keydown', keydown, true);
    doc.addEventListener('focusin', focusin, true);
    backdrop.addEventListener('click', clickBackdrop);
    focusFirst();
    return dialog;
  }

  return { show, close };
}
