import { escapeHtml } from './constants.js';

export const CANCELLATION_MESSAGE_MAX = 1000;

export function isCancelledActivity(activity) {
  return activity?.status === 'ended_early' && Boolean(activity.cancelled_at);
}

export function normalizeCancellationMessage(message = '') {
  const text = String(message ?? '').trim();
  if (text.length > CANCELLATION_MESSAGE_MAX) throw new Error('Keep your message to 1,000 characters or fewer.');
  return text;
}

export function cancellationCommentBody(message = '') {
  const text = normalizeCancellationMessage(message);
  return `Activity cancelled by the host.${text ? `\n\n${text}` : ''}`;
}

export function renderCancellationNotice(activity) {
  if (!isCancelledActivity(activity)) return '';
  const message = String(activity.cancellation_message || '').trim();
  return `<section class="cancellation-notice stack-sm" aria-label="Activity cancelled"><strong>Cancelled by the host</strong>${message ? `<p class="comment-body">${escapeHtml(message)}</p>` : ''}</section>`;
}
