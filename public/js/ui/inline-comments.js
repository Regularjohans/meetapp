import { escapeHtml } from '../constants.js';
import { renderComments, cleanupCommentsResources } from './comments.js';

let openThread = null;

// Only the opened conversation is mounted; closed cards do not fetch comments.
export function bindInlineActivityComments(container, activities, ctx, { from = 'explore' } = {}) {
  const owner = {};
  const controller = new AbortController();
  const buttons = [...container.querySelectorAll('[data-inline-comments]')];
  const close = (thread, restoreFocus = false) => {
    if (!thread || openThread !== thread) return;
    openThread = null;
    cleanupCommentsResources();
    thread.button.setAttribute('aria-expanded', 'false');
    thread.panel.hidden = true;
    thread.panel.replaceChildren();
    if (restoreFocus && thread.button.isConnected) thread.button.focus({ preventScroll: true });
  };
  const open = async (activityId, { focusComments = false } = {}) => {
    if (controller.signal.aborted) return;
    const button = buttons.find(item => item.dataset.inlineComments === activityId);
    const activity = activities.find(item => item.id === activityId);
    const panel = button?.closest('[data-inline-activity]')?.querySelector('[data-inline-panel]');
    if (!button || !activity || !panel) return;
    if (openThread?.button === button) {
      if (focusComments) panel.querySelector('#comment-body')?.focus();
      return;
    }
    close(openThread);
    const thread = { owner, button, panel };
    openThread = thread;
    button.setAttribute('aria-expanded', 'true');
    panel.hidden = false;
    panel.innerHTML = '<p class="hint compact-copy" role="status">Loading comments…</p>';
    try {
      await renderComments(panel, {
        ...ctx,
        params: { ...ctx.params, activityId, from, focusComments },
        requireAuth: () => ctx.requireAuth(from, { inlineActivityId: activityId }),
        onCommentCountChange: ({ loaded, hasEarlier }) => {
          if (openThread !== thread) return;
          const count = hasEarlier ? Math.max(loaded, Number(activity.comment_count) || 0) : loaded;
          activity.comment_count = count;
          const label = button.querySelector('[data-conversation-count]');
          if (label) label.textContent = button.dataset.compactComments === 'true' ? String(count) : (count ? String(count) : '');
        },
      }, { inline: true, activity });
    } catch (error) {
      if (openThread !== thread || controller.signal.aborted) return;
      panel.innerHTML = `<p class="hint comments-error" role="alert">${escapeHtml(error.message || 'Could not load comments.')}</p><button type="button" class="btn btn-outline btn-sm" data-inline-retry>Try again</button>`;
      panel.querySelector('[data-inline-retry]').onclick = () => { close(thread); open(activityId, { focusComments }); };
    }
  };
  buttons.forEach(button => button.addEventListener('click', event => {
    event.preventDefault();
    event.stopPropagation();
    if (openThread?.button === button) close(openThread);
    else open(button.dataset.inlineComments);
  }, { signal: controller.signal }));
  return {
    open,
    isOpen: () => openThread?.owner === owner,
    cleanup() {
      controller.abort();
      if (openThread?.owner === owner) close(openThread);
    },
  };
}
