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

  container.innerHTML = `
    <div>
      <h1 class="section-heading">Post an Activity</h1>
      <p class="section-sub">Keep it concrete, calm, and time-boxed.</p>
    </div>

    <form id="post-activity-form" class="card stack-md">
      <div class="field">
        <label class="label" for="post-title">What are you doing?</label>
        <input
          id="post-title"
          class="input"
          name="title"
          type="text"
          maxlength="90"
          required
          placeholder="e.g. 45-min walk along the river"
        />
      </div>

      <div class="field">
        <label class="label" for="post-category">Category</label>
        <select id="post-category" class="select" name="category" required>
          ${CATEGORIES.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('')}
        </select>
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

      <div id="in-person-fields" class="stack-md">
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
            placeholder="e.g. Oslo"
          />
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
            placeholder="e.g. Main library steps, Central Station clock"
          />
          <span class="hint">Choose a bright, public landmark.</span>
        </div>
      </div>

      <div class="field">
        <label class="label" for="post-date">Date</label>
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

      <div class="field">
        <label class="label" for="post-max">Max people (2–12)</label>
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

      <button id="post-submit-btn" type="submit" class="btn btn-primary btn-full">
        Publish Activity
      </button>
    </form>
  `;

  const form = container.querySelector('#post-activity-form');
  const categorySelect = container.querySelector('#post-category');
  const phoneToggle = container.querySelector('#post-phone-toggle');
  const inPersonFields = container.querySelector('#in-person-fields');
  const cityInput = container.querySelector('#post-city');
  const spotInput = container.querySelector('#post-spot');
  const submitBtn = container.querySelector('#post-submit-btn');

  function syncPhoneState(isPhone) {
    phoneToggle.checked = isPhone;
    inPersonFields.classList.toggle('hidden', isPhone);
    cityInput.required = !isPhone;
    spotInput.required = !isPhone;
  }

  phoneToggle.addEventListener('change', () => {
    const isPhone = phoneToggle.checked;
    if (isPhone) {
      categorySelect.value = 'Phone Call';
    } else if (categorySelect.value === 'Phone Call') {
      categorySelect.value = 'Walk';
    }
    syncPhoneState(isPhone);
  });

  categorySelect.addEventListener('change', () => {
    syncPhoneState(categorySelect.value === 'Phone Call');
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const start = form.start_time.value;
    const end = form.end_time.value;
    if (end <= start) {
      ctx.showToast('End time must be after start time.', true);
      return;
    }

    const maxPeople = Number(form.max_people.value);
    if (Number.isNaN(maxPeople) || maxPeople < 2 || maxPeople > 12) {
      ctx.showToast('Max people must be between 2 and 12.', true);
      return;
    }

    submitBtn.disabled = true;
    try {
      await store.createActivity({
        title: form.title.value,
        category: categorySelect.value,
        is_phone_call: phoneToggle.checked,
        city: cityInput.value,
        meeting_spot: spotInput.value,
        activity_date: form.activity_date.value,
        start_time: start,
        end_time: end,
        max_people: maxPeople,
      });
      ctx.showToast('Activity posted! Manage it in Active / Check-In.');
      ctx.navigate('active');
    } catch (err) {
      ctx.showToast(err.message || 'Could not post activity.', true);
      submitBtn.disabled = false;
    }
  });
}

