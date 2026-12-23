import { REPORT_REASONS, escapeHtml } from '../constants.js';
import { store } from '../store.js';

/**
 * Shared Report Content & Block User modal for Apple Guideline 1.2 / Google Play UGC compliance.
 */
export function openModerationModal(ctx, { targetType, targetId, targetLabel, authorId, authorName, onDone, onBlock }) {
  const safeAuthor = escapeHtml(authorName || 'this user');
  const safeLabel = escapeHtml(targetLabel || targetType);

  ctx.showModal(`
    <h3 class="modal-title">Report or Block</h3>
    <p class="section-sub">
      Wanna Join? has zero tolerance for harassment or unsafe content. Reports are sent for review. For urgent support: wannajoinsupport@gmail.com.
    </p>

    <form id="moderation-report-form" class="stack-md" style="margin-top:12px;">
      <div class="field">
        <label class="label" for="report-reason">Report ${safeLabel}</label>
        <select id="report-reason" class="select" name="reason" required>
          ${REPORT_REASONS.map((r) => `<option value="${escapeHtml(r)}">${escapeHtml(r)}</option>`).join('')}
        </select>
      </div>

      <div class="field">
        <label class="label" for="report-details">Optional details</label>
        <textarea
          id="report-details"
          class="textarea"
          name="details"
          maxlength="500"
          placeholder="Describe what happened..."
        ></textarea>
      </div>

      <div class="row-between">
        <button type="button" class="btn btn-outline btn-sm" id="mod-cancel">Cancel</button>
        <button type="submit" class="btn btn-primary btn-sm">Submit Report</button>
      </div>
    </form>

    ${
      authorId
        ? `
      <div style="margin-top:16px;padding-top:14px;border-top:1px solid var(--border);" class="stack-sm">
        <div class="hint" style="margin:0;">
          Want to hide everything from <strong>${safeAuthor}</strong> immediately?
          ${onBlock ? 'Blocking also ends this meetup for everyone.' : ''}
        </div>
        <button type="button" class="btn btn-danger-outline btn-sm btn-full" id="mod-block-user">
          Block ${safeAuthor}
        </button>
      </div>`
        : ''
    }
  `);

  document.getElementById('mod-cancel').onclick = () => ctx.closeModal();

  document.getElementById('moderation-report-form').onsubmit = async (e) => {
    e.preventDefault();
    const form = e.target;
    const submitBtn = form.querySelector('button[type="submit"]');
    submitBtn.disabled = true;
    try {
      await store.reportContent({
        targetType,
        targetId,
        reason: form.reason.value,
        details: form.details.value,
      });
      ctx.closeModal();
      ctx.showToast('Report submitted. Thank you for keeping Wanna Join? safe.');
      if (onDone) onDone();
    } catch (err) {
      ctx.showToast(err.message || 'Could not submit report.', true);
      submitBtn.disabled = false;
    }
  };

  const blockBtn = document.getElementById('mod-block-user');
  if (blockBtn && authorId) {
    blockBtn.onclick = async () => {
      blockBtn.disabled = true;
      try {
        await store.blockUser(authorId, authorName || 'Human');
        if (onBlock) await onBlock();
        ctx.closeModal();
        ctx.showToast(`Blocked ${authorName || 'user'}. Their content is now hidden.`);
        if (onDone) onDone();
      } catch (err) {
        ctx.showToast(err.message || 'Could not block user.', true);
        blockBtn.disabled = false;
      }
    };
  }
}

