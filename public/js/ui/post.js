import { CATEGORIES, escapeHtml, localDateISO } from '../constants.js';
import { store } from '../store.js';

export async function renderPost(container, ctx) {
  const user = await store.getSessionUser();
  if (!store.isDemoMode() && !user) {
    container.innerHTML = `
      <div>
        <h1 class="section-heading">Post an Activity</h1>
        <p class="section-sub">Keep it concrete, calm, and time-boxed.</p>
      </div>
      <div class="card stack-md">
        <div>
          <h2 class="activity-title">Sign in to post an activity</h2>
          <p class="hint" style="margin:4px 0 0;">
            Verified email sign-in keeps meetups accountable and links activities to your display name and Safety Handshake.
          </p>
        </div>
        <button type="button" class="btn btn-primary btn-full" id="post-auth-gate-btn">
          Sign in with Email
        </button>
      </div>
    `;
    container.querySelector('#post-auth-gate-btn').addEventListener('click', () => {
      ctx.requireAuth('post');
    });
    return;
  }

  const profile = await store.getProfile();
  const defaultCity = profile?.home_city || 'Oslo';
  const today = localDateISO(0);
  const tomorrow = localDateISO(1);
  const prefillTitle = ctx.params?.prefillTitle || '';
  const selectedCategories = new Set(['Walk']);

  container.innerHTML = `
    <div>
      <h1 class="section-heading">Post an Activity</h1>
      <p class="section-sub">Pick a time, add tags, and see who says yes.</p>
    </div>

    <form id="post-activity-form" class="card stack-md">
      <div class="field">
        <label class="label" for="post-title">Activity</label>
        <input
          id="post-title"
          class="input"
          name="title"
          type="text"
          maxlength="90"
          required
          value="${escapeHtml(prefillTitle)}"
          placeholder="e.g. Take a walk around Sagene"
        />
      </div>

      <div class="field">
        <span class="label">Categories (pick 1 or more)</span>
        <div class="cat-pill-grid" id="post-cat-grid" role="group" aria-label="Activity categories">
          ${CATEGORIES.map(
            (c) =>
              `<button type="button" class="cat-toggle-pill ${selectedCategories.has(c) ? 'is-selected' : ''}" data-cat-pill="${escapeHtml(c)}">${escapeHtml(c)}</button>`
          ).join('')}
        </div>
      </div>

      <div class="toggle-row">
        <div>
          <label class="label" for="post-phone-toggle">Phone call only</label>
          <div class="hint">Works across any city and skips GPS/camera check-in.</div>
        </div>
        <span class="switch">
          <input id="post-phone-toggle" type="checkbox" />
          <span class="slider" aria-hidden="true"></span>
        </span>
      </div>

      <div id="in-person-fields" class="stack-sm">
        <div class="field-grid">
          <div class="field">
            <label class="label" for="post-city">City</label>
            <input
              id="post-city"
              class="input"
              name="city"
              type="text"
              maxlength="50"
              value="${escapeHtml(defaultCity)}"
              required
              placeholder="Oslo"
            />
          </div>
          <div class="field">
            <label class="label" for="post-max">Max (2–12)</label>
            <input
              id="post-max"
              class="input"
              name="max_people"
              type="number"
              min="2"
              max="12"
              value="2"
              required
            />
          </div>
        </div>

        <div class="field">
          <label class="label" for="post-spot">Public meeting spot</label>
          <input
            id="post-spot"
            class="input"
            name="meeting_spot"
            type="text"
            maxlength="120"
            required
            placeholder="e.g. Library steps, park entrance"
          />
        </div>
      </div>

      <div class="field">
        <label class="label" for="post-date">Day</label>
        <div class="row-wrap" style="gap:6px;">
          <button type="button" class="chip is-active" data-quick-date="${today}">Today</button>
          <button type="button" class="chip" data-quick-date="${tomorrow}">Tomorrow</button>
        </div>
        <input
          id="post-date"
          class="input"
          name="activity_date"
          type="date"
          min="${today}"
          value="${today}"
          required
        />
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

      <div id="phone-max-wrap" class="field hidden">
        <label class="label" for="post-phone-max">Max people (2–12)</label>
        <input
          id="post-phone-max"
          class="input"
          type="number"
          min="2"
          max="12"
          value="2"
        />
      </div>

      <button id="post-submit-btn" type="submit" class="btn btn-primary btn-full">
        Post to Booking Strip
      </button>
    </form>
  `;

  const form = container.querySelector('#post-activity-form');
  const phoneToggle = container.querySelector('#post-phone-toggle');
  const inPersonFields = container.querySelector('#in-person-fields');
  const phoneMaxWrap = container.querySelector('#phone-max-wrap');
  const cityInput = container.querySelector('#post-city');
  const spotInput = container.querySelector('#post-spot');
  const maxInput = container.querySelector('#post-max');
  const phoneMaxInput = container.querySelector('#post-phone-max');
  const dateInput = container.querySelector('#post-date');
  const submitBtn = container.querySelector('#post-submit-btn');

  function syncCatPills() {
    container.querySelectorAll('[data-cat-pill]').forEach((btn) => {
      const cat = btn.getAttribute('data-cat-pill');
      btn.classList.toggle('is-selected', selectedCategories.has(cat));
    });
  }

  function syncPhoneState(isPhone) {
    phoneToggle.checked = isPhone;
    inPersonFields.classList.toggle('hidden', isPhone);
    phoneMaxWrap.classList.toggle('hidden', !isPhone);
    cityInput.required = !isPhone;
    spotInput.required = !isPhone;
    if (isPhone) {
      selectedCategories.add('Phone Call');
    } else if (selectedCategories.size === 1 && selectedCategories.has('Phone Call')) {
      selectedCategories.delete('Phone Call');
      selectedCategories.add('Walk');
    }
    syncCatPills();
  }

  function syncQuickDateChips() {
    container.querySelectorAll('[data-quick-date]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.getAttribute('data-quick-date') === dateInput.value);
    });
  }

  container.querySelectorAll('[data-cat-pill]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cat = btn.getAttribute('data-cat-pill');
      if (selectedCategories.has(cat)) {
        if (selectedCategories.size > 1) {
          selectedCategories.delete(cat);
        }
      } else {
        selectedCategories.add(cat);
      }
      if (selectedCategories.size === 1 && selectedCategories.has('Phone Call')) {
        syncPhoneState(true);
      } else if (!selectedCategories.has('Phone Call') && phoneToggle.checked) {
        syncPhoneState(false);
      } else {
        syncCatPills();
      }
    });
  });

  container.querySelectorAll('[data-quick-date]').forEach((btn) => {
    btn.addEventListener('click', () => {
      dateInput.value = btn.getAttribute('data-quick-date');
      syncQuickDateChips();
    });
  });

  dateInput.addEventListener('input', syncQuickDateChips);

  phoneToggle.addEventListener('change', () => {
    syncPhoneState(phoneToggle.checked);
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const start = form.start_time.value;
    const end = form.end_time.value;
    if (end <= start) {
      ctx.showToast('End time must be after start time.', true);
      return;
    }

    const categories = Array.from(selectedCategories);
    if (categories.length === 0) {
      ctx.showToast('Pick at least one category.', true);
      return;
    }

    const maxPeople = Number(phoneToggle.checked ? phoneMaxInput.value : maxInput.value);
    if (Number.isNaN(maxPeople) || maxPeople < 2 || maxPeople > 12) {
      ctx.showToast('Max people must be between 2 and 12.', true);
      return;
    }

    const chosenDate = form.activity_date.value;
    submitBtn.disabled = true;
    try {
      await store.createActivity({
        title: form.title.value,
        category: categories[0],
        categories,
        is_phone_call: phoneToggle.checked,
        city: cityInput.value,
        meeting_spot: spotInput.value,
        activity_date: chosenDate,
        start_time: start,
        end_time: end,
        max_people: maxPeople,
      });
      ctx.showToast('Posted! Live on the booking strip.');
      ctx.navigate('explore', { selectedDate: chosenDate });
    } catch (err) {
      ctx.showToast(err.message || 'Could not post activity.', true);
      submitBtn.disabled = false;
    }
  });
}
