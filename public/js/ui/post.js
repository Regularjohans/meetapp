import { CATEGORIES, escapeHtml, localDateISO } from '../constants.js';
import { store } from '../store.js';

export async function renderPost(container, ctx) {
  const user = await store.getSessionUser();
  if (!store.isDemoMode() && !user) {
    container.innerHTML = `
      <h1 class="section-heading">Create activity</h1>
      <div class="card stack-md">
        <p class="compact-copy">Sign in with Google or Apple to make a plan.</p>
        <button type="button" class="btn btn-primary btn-full" id="post-auth-gate-btn">Sign in to continue</button>
      </div>`;
    container.querySelector('#post-auth-gate-btn').onclick = () => ctx.requireAuth('post');
    return;
  }

  const profile = await store.getProfile();
  const today = localDateISO();
  const tomorrow = localDateISO(1);
  const selectedCategories = new Set();

  container.innerHTML = `
    <button type="button" id="post-back" class="btn-link back-link">← Activities</button>
    <div>
      <h1 class="section-heading">What’s the plan?</h1>
      <p class="section-sub">Say what, where, and when. Someone can join.</p>
    </div>
    <form id="post-activity-form" class="card stack-md">
      <div class="field">
        <label class="label" for="post-title">Activity</label>
        <input id="post-title" class="input" name="title" type="text" maxlength="90" required
          value="${escapeHtml(ctx.params?.prefillTitle || '')}" placeholder="e.g. A walk by the river" />
      </div>
      <div id="in-person-fields" class="stack-sm">
        <div class="field">
          <label class="label" for="post-city">City</label>
          <input id="post-city" class="input" name="city" type="text" maxlength="50" required
            value="${escapeHtml(profile?.home_city || '')}" placeholder="e.g. Oslo" />
        </div>
        <div class="field">
          <label class="label" for="post-spot">Public meeting spot</label>
          <input id="post-spot" class="input" name="meeting_spot" type="text" maxlength="120" required
            placeholder="e.g. The park entrance" />
        </div>
      </div>
      <div class="field">
        <label class="label" for="post-date">Day</label>
        <div class="row-wrap">
          <button type="button" class="chip is-active" data-quick-date="${today}" aria-pressed="true">Today</button>
          <button type="button" class="chip" data-quick-date="${tomorrow}" aria-pressed="false">Tomorrow</button>
        </div>
        <input id="post-date" class="input" name="activity_date" type="date" min="${today}" value="${today}" required />
      </div>
      <div class="field-grid">
        <div class="field">
          <label class="label" for="post-start">Start time</label>
          <input id="post-start" class="input" name="start_time" type="time" value="18:00" required />
        </div>
        <div class="field">
          <label class="label" for="post-end">End time</label>
          <input id="post-end" class="input" name="end_time" type="time" value="19:00" required />
        </div>
      </div>
      <details class="disclosure" id="post-options">
        <summary>More options <span class="hint">Group size, categories, phone call</span></summary>
        <div class="stack-md disclosure-body">
          <div class="field">
            <label class="label" for="post-max">People, including you</label>
            <input id="post-max" class="input" name="max_people" type="number" min="2" max="12" value="2" required />
          </div>
          <div class="field">
            <span class="label">Categories · optional</span>
            <div class="cat-pill-grid" role="group" aria-label="Activity categories">
              ${CATEGORIES.filter(c => c !== 'Phone Call').map(c => `<button type="button" class="cat-toggle-pill" data-cat-pill="${escapeHtml(c)}" aria-pressed="false">${escapeHtml(c)}</button>`).join('')}
            </div>
          </div>
          <label class="toggle-row" for="post-phone-toggle">
            <span><span class="label">Phone call instead</span><br /><span class="hint">Join from anywhere.</span></span>
            <span class="switch"><input id="post-phone-toggle" type="checkbox" /><span class="slider" aria-hidden="true"></span></span>
          </label>
        </div>
      </details>
      <p id="post-summary" class="hint compact-copy">An in-person meetup for 2, including you.</p>
      <button id="post-submit-btn" type="submit" class="btn btn-primary btn-full">Post activity</button>
    </form>`;

  container.querySelector('#post-back').onclick = () => ctx.navigate('explore');

  const form = container.querySelector('#post-activity-form');
  const phoneToggle = container.querySelector('#post-phone-toggle');
  const cityInput = container.querySelector('#post-city');
  const spotInput = container.querySelector('#post-spot');
  const maxInput = container.querySelector('#post-max');
  const dateInput = container.querySelector('#post-date');
  const submitBtn = container.querySelector('#post-submit-btn');
  const options = container.querySelector('#post-options');

  const updateSummary = () => {
    container.querySelector('#post-summary').textContent = `${phoneToggle.checked ? 'A phone call' : 'An in-person meetup'} for ${maxInput.value || '2'}, including you.`;
  };
  maxInput.addEventListener('input', updateSummary);
  form.addEventListener('invalid', event => {
    if (options.contains(event.target)) options.open = true;
  }, true);
  phoneToggle.addEventListener('change', () => {
    container.querySelector('#in-person-fields').classList.toggle('hidden', phoneToggle.checked);
    cityInput.required = spotInput.required = !phoneToggle.checked;
    updateSummary();
  });
  container.querySelectorAll('[data-cat-pill]').forEach(button => {
    button.onclick = () => {
      const category = button.dataset.catPill;
      if (selectedCategories.has(category)) selectedCategories.delete(category);
      else selectedCategories.add(category);
      button.classList.toggle('is-selected', selectedCategories.has(category));
      button.setAttribute('aria-pressed', String(selectedCategories.has(category)));
    };
  });
  const syncDates = () => container.querySelectorAll('[data-quick-date]').forEach(button => {
    const selected = button.dataset.quickDate === dateInput.value;
    button.classList.toggle('is-active', selected);
    button.setAttribute('aria-pressed', String(selected));
  });
  container.querySelectorAll('[data-quick-date]').forEach(button => {
    button.onclick = () => { dateInput.value = button.dataset.quickDate; syncDates(); };
  });
  dateInput.addEventListener('input', syncDates);

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const fields = form.elements;
    if (fields.end_time.value <= fields.start_time.value) {
      ctx.showToast('End time must be after start time.', true);
      return;
    }
    const maxPeople = Number(maxInput.value);
    if (!Number.isInteger(maxPeople) || maxPeople < 2 || maxPeople > 12) {
      options.open = true;
      ctx.showToast('Choose between 2 and 12 people, including you.', true);
      return;
    }
    const categories = [...selectedCategories];
    if (phoneToggle.checked) categories.unshift('Phone Call');
    if (!categories.length) categories.push('Other');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Posting…';
    try {
      const activity = await store.createActivity({
        title: fields.title.value,
        category: categories[0], categories,
        is_phone_call: phoneToggle.checked,
        city: cityInput.value, meeting_spot: spotInput.value,
        activity_date: dateInput.value,
        start_time: fields.start_time.value, end_time: fields.end_time.value,
        max_people: maxPeople,
      });
      ctx.onJoined?.();
      ctx.showToast('Posted! Your activity is ready for people to join.');
      ctx.navigate('active', { activityId: activity?.id });
    } catch (err) {
      ctx.showToast(err.message || 'Could not post activity.', true);
      submitBtn.disabled = false;
      submitBtn.textContent = 'Post activity';
    }
  });
}
