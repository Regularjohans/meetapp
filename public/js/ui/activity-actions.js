import { escapeHtml } from '../constants.js';
import { store } from '../store.js';

export function renderActivityOwnerActions(activity, userId) {
  if (!userId || activity.creator_id !== userId) return '';
  return `<button type="button" class="btn btn-outline btn-sm" data-edit-activity="${escapeHtml(activity.id)}">Edit</button>
    <button type="button" class="btn btn-danger-outline btn-sm" data-delete-activity="${escapeHtml(activity.id)}">Delete</button>`;
}

export function bindActivityOwnerActions(container, activities, user, ctx, { from = 'explore', onDeleted } = {}) {
  const owned = id => user?.id && activities.find(activity => activity.id === id && activity.creator_id === user.id);
  container.querySelectorAll('[data-edit-activity]').forEach(button => {
    button.onclick = () => {
      if (owned(button.dataset.editActivity)) ctx.navigate('post', { activityId: button.dataset.editActivity, from });
    };
  });
  container.querySelectorAll('[data-delete-activity]').forEach(button => {
    button.onclick = () => {
      const activity = owned(button.dataset.deleteActivity);
      if (!activity || !button.isConnected) return;
      ctx.showModal(`<div class="stack-md" id="delete-activity-dialog">
        <h3 class="modal-title">Delete activity?</h3>
        <p class="compact-copy">This removes the activity from Activities and Meetups. Shared posts stay in Posts.</p>
        <p class="card-danger compact-copy hidden" role="alert" data-delete-error></p>
        <div class="row-wrap">
          <button type="button" class="btn btn-outline" data-delete-cancel>Cancel</button>
          <button type="button" class="btn btn-danger" data-delete-confirm>Delete activity</button>
        </div>
      </div>`);
      const dialog = document.getElementById('delete-activity-dialog');
      const confirm = dialog.querySelector('[data-delete-confirm]');
      const cancel = dialog.querySelector('[data-delete-cancel]');
      const error = dialog.querySelector('[data-delete-error]');
      cancel.onclick = ctx.closeModal;
      let deleting = false;
      confirm.onclick = async () => {
        if (deleting) return;
        deleting = true;
        confirm.disabled = cancel.disabled = true;
        confirm.textContent = 'Deleting…';
        error.classList.add('hidden');
        try {
          await store.deleteActivity(activity.id);
        } catch (err) {
          if (!dialog.isConnected) return;
          error.textContent = err.message || 'Could not delete the activity. Try again.';
          error.classList.remove('hidden');
          deleting = false;
          confirm.disabled = cancel.disabled = false;
          confirm.textContent = 'Delete activity';
          return;
        }
        if (dialog.isConnected) ctx.closeModal();
        Promise.resolve(ctx.refreshNotifications?.()).catch(() => {});
        // A slow request must never replace a screen the person opened meanwhile.
        if (!button.isConnected) return;
        ctx.showToast('Activity deleted.');
        try { await (onDeleted ? onDeleted(activity.id) : ctx.navigate(from)); }
        catch { ctx.showToast('Activity deleted. Reopen the list to refresh it.'); }
      };
    };
  });
}
