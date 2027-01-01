import { MAX_ACTIVITY_CATEGORIES, MAX_CATEGORY_LENGTH, escapeHtml, formatFriendlyDate, localDateISO } from '../constants.js';
import { FLEX_DAY_TIMES, FLEX_MONTH_TIMES, FLEX_START_TIMES, FLEX_TODAY_TIMES, FLEX_WEEK_TIMES, FLEX_WEEKEND_TIMES, UNLIMITED_GROUP_SIZE, defaultMeetupSlot, formatActivitySchedule, getFlexibleTimeMode, getMonthEndDateISO, getWeekendEndDateISO, isUnlimitedGroupSize } from '../activity-order.js';
import { mountCategoryPicker, cleanupCategoryPickers } from './category-picker.js';
import { getCardToneMeta, getCategoryTone, normalizeCategoryTag } from '../categories.js';
import { CALENDAR_PLUS_ICON, MAP_PIN_ICON, SHARE_ICON, buildActivityIcs, downloadActivityIcs, shareActivity } from './activity-actions.js';
import { attachAddressAutocomplete } from '../address-search.js';
import { cityCoordinates, getAreaFilter } from '../distance-filter.js';
import { store } from '../store.js';
import { HELP_REQUEST_TAG, isHelpRequest, supportsHelpRequest, visibleActivityCategories, withHelpRequest, getActivityIntentLabels } from '../activity-intent.js';

const BACK_ICON = '<svg class="back-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5"/><path d="M11 6l-6 6 6 6"/></svg>';
const CHECK_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
const CHEVRON_LEFT_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>';
const CHEVRON_RIGHT_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>';
let postWheelAbort = null;
const LAST_CITY_STORAGE_KEY = 'wannajoin_last_city_v1';
const QUICK_GROUP_SIZES = [2, 4, 6, 8, 12];
const QUICK_HELPER_SIZES = [1, 2, 3, 5, 11];

export function postGroupSizeValue(capacity, requested = false) {
  return isUnlimitedGroupSize(capacity) ? UNLIMITED_GROUP_SIZE : Number(capacity) - (requested ? 1 : 0);
}

export function postGroupCapacity(value, limited, requested = false) {
  if (!limited) return UNLIMITED_GROUP_SIZE;
  const size = Number(value);
  const minimum = requested ? 1 : 2;
  const maximum = requested ? 11 : 12;
  if (!Number.isInteger(size) || size < minimum || size > maximum) {
    throw new Error(requested ? 'Choose between 1 and 11 helpers.' : 'Choose between 2 and 12 people, including you.');
  }
  return size + (requested ? 1 : 0);
}

export function postActivityCategories(categories, requested = false) {
  const visible = visibleActivityCategories({ categories });
  return withHelpRequest(visible.length ? visible : ['Other'], requested);
}
const QUICK_STARTER_CATS = [
  'Coffee walk', 'Walk', 'Cold plunge', 'Bathing', 'Sauna', 'Hiking', 'Sunset watching', 'Bonfire',
  'Scavenger hunt', 'Sunrise swim', 'Padel', 'Badminton', 'Climbing', 'Bouldering', 'Running', 'Yoga',
  'Ice skating', 'Kayaking', 'Step challenge', 'Board games', 'Book club', 'Study', 'Blind book swap', 'Bowling',
  'Coffee crawl', 'Food challenge', 'Cooking', 'Waffles', 'Picnic', 'Challenge', 'Dare', 'Bucket list',
  'Try something new', 'Thrift challenge', 'Pub quiz', 'Live music', 'Language exchange', 'Photo challenge',
  'Skill swap', 'Pottery', 'Dog walk', 'Horse care', 'Moving help', 'Bike repair',
];
function shuffleArray(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
const TITLE_PLACEHOLDERS = {
  Walk: 'e.g. Evening walk by the river',
  'Drink / Coffee': 'e.g. Coffee and a quick chat',
  Sauna: 'e.g. Sauna & dip by the fjord',
  'Dog walk': 'e.g. Dog walk in the park',
  Rave: 'e.g. Late-night rave downtown',
  Party: 'e.g. Friday night hangout & party',
  Bingo: 'e.g. Casual bingo night',
  Lottery: 'e.g. Lottery draw & coffee',
  'Board games': 'e.g. Board games evening',
  Padel: 'e.g. Casual padel match',
  Tennis: 'e.g. Tennis match at the courts',
  Running: 'e.g. Easy 5k jog together',
  Hiking: 'e.g. Morning hike in the woods',
  Bouldering: 'e.g. Bouldering session',
  Food: 'e.g. Grabbing dinner together',
  Dinner: 'e.g. Shared dinner downtown',
  'Urgent help': 'e.g. Need a hand today',
  'Moving help': 'e.g. Help carry a couch',
  'Coffee walk': 'e.g. Coffee & walk around town',
  Bonfire: 'e.g. Bonfire & warm drinks',
  'Pub quiz': 'e.g. Pub quiz team tonight',
  'Movie marathon': 'e.g. Cozy movie night',
  'Cold plunge': 'e.g. Quick cold plunge at Sørenga',
  Bathing: 'e.g. Fjord dip & warm drink',
  Challenge: 'e.g. 5k run or 2-min ice bath challenge',
  Dare: 'e.g. Playful city dare & coffee',
  'Photo challenge': 'e.g. Street photo challenge in Grünerløkka',
  'Thrift challenge': 'e.g. Best thrift outfit under 150 NOK',
  'Coffee crawl': 'e.g. Try 3 cozy cafés in 2 hours',
  'Scavenger hunt': 'e.g. Afternoon scavenger hunt downtown',
  'Skill swap': 'e.g. Guitar for Norwegian skill swap',
};

function getLastCity() {
  try { return globalThis.localStorage?.getItem(LAST_CITY_STORAGE_KEY) || ''; } catch { return ''; }
}
function saveLastCity(city) {
  const trimmed = String(city || '').trim();
  if (!trimmed) return;
  try { globalThis.localStorage?.setItem(LAST_CITY_STORAGE_KEY, trimmed); } catch {}
}

function minutes(time) {
  const [hours, mins] = String(time || '').split(':').map(Number);
  return Number.isFinite(hours) && Number.isFinite(mins) ? hours * 60 + mins : NaN;
}
function clock(value) { return `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`; }
function durationOptions(count, selected) {
  return Array.from({ length: count }, (_, value) => `<option value="${value}" ${value === selected ? 'selected' : ''}>${String(value).padStart(2, '0')}</option>`).join('');
}

export async function renderPost(container, ctx) {
  cleanupCategoryPickers();
  postWheelAbort?.abort();
  postWheelAbort = new AbortController();
  const wheelSignal = postWheelAbort.signal;
  const shuffledStarters = shuffleArray(QUICK_STARTER_CATS);
  const user = await store.getSessionUser();
  const activityId = ctx.params?.activityId;
  const editing = Boolean(activityId);
  const back = () => editing ? ctx.navigate('comments', { activityId, from: ctx.params?.from || 'active' }) : ctx.navigate(ctx.params?.from === 'active' ? 'active' : 'explore');
  if (!store.isDemoMode() && !user) {
    container.innerHTML = `<h1 class="section-heading">${editing ? 'Edit' : 'Create'} activity</h1>
      <div class="card stack-md"><p class="compact-copy">Sign in with Google or Apple to ${editing ? 'edit your activity' : 'make a plan'}.</p>
        <button type="button" class="btn btn-primary btn-full" id="post-auth-gate-btn">Sign in to continue</button></div>`;
    container.querySelector('#post-auth-gate-btn').onclick = () => ctx.requireAuth('post', ctx.params);
    return;
  }
  const [profile, activities] = await Promise.all([store.getProfile(), editing ? store.listActivities() : []]);
  const existing = editing ? activities.find(activity => activity.id === activityId) : null;
  if (editing && (!existing || existing.creator_id !== user?.id)) {
    container.innerHTML = `<button type="button" id="post-back" class="back-btn">${BACK_ICON}<span>Activity</span></button><p class="card">${existing ? 'Only the host can edit this activity.' : 'This activity is no longer available.'}</p>`;
    container.querySelector('#post-back').onclick = back;
    return;
  }
  const today = localDateISO();
  const tomorrow = localDateISO(1);
  const nextWeek = localDateISO(7);
  const initialCategories = existing?.categories || (existing?.category ? [existing.category] : ctx.params?.prefillCategories?.length ? ctx.params.prefillCategories : ctx.params?.prefillCategory ? [ctx.params.prefillCategory] : []);
  let helpRequested = isHelpRequest({ categories: initialCategories });
  const selectedCategories = new Set(visibleActivityCategories({ categories: initialCategories }));
  const slot = defaultMeetupSlot();
  const date = existing?.activity_date || ctx.params?.prefillDate || slot.date;
  const start = String(existing?.start_time || ctx.params?.prefillStart || slot.start).slice(0, 5);
  const prefillEnd = !existing && ctx.params?.prefillStart
    ? clock(Math.min(minutes(start) + 60, 23 * 60 + 59))
    : null;
  const end = String(existing?.end_time || ctx.params?.prefillEnd || prefillEnd || slot.end).slice(0, 5);
  const duration = Math.max(15, minutes(end) - minutes(start));
  const rawInitialMax = existing?.max_people ?? ctx.params?.prefillMaxPeople ?? null;
  const initialLimited = rawInitialMax != null && !isUnlimitedGroupSize(rawInitialMax);
  const maxPeople = initialLimited ? Number(rawInitialMax) : 4;
  const initialGroupValue = postGroupSizeValue(maxPeople, helpRequested);
  const expectedUpdatedAt = existing?.updated_at;
  const initialFlex = existing ? getFlexibleTimeMode(existing) : (ctx.params?.prefillFlexWindow || null);
  let whenTab = initialFlex ? 'flex' : 'exact';
  let flexWindow = initialFlex || 'today';
  const initialFlexDate = initialFlex === 'day' ? date : tomorrow;
  let meetingPin = existing?.meeting_lat != null && existing?.meeting_lng != null
    ? { lat: Number(existing.meeting_lat), lng: Number(existing.meeting_lng) }
    : (ctx.params?.prefillPin && Number.isFinite(ctx.params.prefillPin.lat) && Number.isFinite(ctx.params.prefillPin.lng)
      ? { lat: Number(ctx.params.prefillPin.lat), lng: Number(ctx.params.prefillPin.lng) }
      : null);

  container.innerHTML = `
    <button type="button" id="post-back" class="back-btn">${BACK_ICON}<span>${editing ? helpRequested ? 'Request' : 'Activity' : ctx.params?.from === 'active' ? 'Meetups' : 'Activities'}</span></button>
    <div><h1 class="section-heading" id="post-heading">${editing ? helpRequested ? 'Edit request' : 'Edit activity' : helpRequested ? 'Looking for help' : 'What’s the plan?'}</h1>
      ${editing ? '' : `<p class="section-sub" id="post-intro">${helpRequested ? 'Say what you need, where, and when.' : 'Say what, where, and when. Someone can join.'}</p>`}</div>
    ${!editing && ctx.params?.isHostAgain ? '<p class="host-again-banner">Prefilled from your past meetup — just confirm the day &amp; time.</p>' : ''}
    <form id="post-activity-form" class="card stack-md post-live-card">
      <div class="field post-category-section">
        <span class="label">Category</span>
        <div id="post-category-picker"></div>
        ${!editing ? `<div class="post-quick-wrap" id="post-quick-starters" aria-label="Quick pick categories">
          <span class="post-quick-label">Quick pick</span>
          <div class="quick-vibe-bar post-quick-bar">
            <button type="button" class="vibe-chip vibe-tone-rainbow vibe-pinned-all" id="post-custom-pill-btn" aria-expanded="false" aria-controls="post-custom-inline"><span class="vibe-dot" aria-hidden="true"></span><span>Custom</span></button>
            <div class="quick-vibe-scroll-wrap" id="post-quick-scroll-wrap">
              <button type="button" class="vibe-nav-btn vibe-nav-left" id="post-quick-left" aria-label="Scroll quick picks left">${CHEVRON_LEFT_ICON}</button>
              <div class="quick-vibe-strip" id="post-quick-scroll">
                ${[0, 1, 2].map((copyIdx) => shuffledStarters.map((cat) => {
                  const tone = getCategoryTone(cat);
                  const active = selectedCategories.has(cat);
                  const tabAttr = copyIdx === 1 ? '' : ' tabindex="-1"';
                  return `<button type="button" class="vibe-chip vibe-tone-${tone}${active ? ' is-active' : ''}" data-starter-cat="${escapeHtml(cat)}" aria-pressed="${active}"${tabAttr}><span class="vibe-dot" aria-hidden="true"></span><span>${escapeHtml(cat)}</span></button>`;
                }).join('')).join('')}
              </div>
              <button type="button" class="vibe-nav-btn vibe-nav-right" id="post-quick-right" aria-label="Scroll quick picks right">${CHEVRON_RIGHT_ICON}</button>
            </div>
          </div>
          <div class="post-custom-inline hidden" id="post-custom-inline">
            <div class="post-custom-pill-editor">
              <span class="vibe-dot post-custom-dot" aria-hidden="true"></span>
              <input type="text" id="post-custom-pill-input" class="post-custom-input" maxlength="${MAX_CATEGORY_LENGTH}" placeholder="Name your pill…" autocomplete="off" aria-label="Custom category name" />
              <button type="button" class="post-custom-confirm" id="post-custom-pill-add">Add</button>
              <button type="button" class="post-custom-cancel" id="post-custom-pill-cancel" aria-label="Cancel custom category">×</button>
            </div>
            <p class="hint compact-copy hidden" id="post-custom-pill-error" role="alert"></p>
          </div>
        </div>` : ''}
      </div>
      <div id="post-help-choice" class="help-request-choice${helpRequested || supportsHelpRequest([...selectedCategories]) ? '' : ' hidden'}">
        <label class="help-request-toggle" for="post-looking-for-help">
          <input type="checkbox" id="post-looking-for-help" ${helpRequested ? 'checked' : ''} aria-describedby="post-help-hint post-help-error" />
          <span>Looking for help</span>
        </label>
        <p class="hint compact-copy" id="post-help-hint">People can respond with “I can help”.</p>
        <p class="hint comments-error compact-copy hidden" id="post-help-error" role="alert"></p>
      </div>
      <div class="field"><label class="label" id="post-title-label" for="post-title">${helpRequested ? 'Help needed' : 'Activity'}</label>
        <input id="post-title" class="input" name="title" type="text" maxlength="90" required
          value="${escapeHtml(existing?.title || ctx.params?.prefillTitle || '')}" placeholder="e.g. A walk by the river" /></div>
      <div class="field"><label class="label" for="post-description">Description <span class="hint">optional</span></label>
        <textarea id="post-description" class="textarea" name="description" maxlength="2000" rows="3" placeholder="What’s the plan? For example: what you’ll do, what to bring, and any cost.">${escapeHtml(existing?.description || ctx.params?.prefillDescription || '')}</textarea></div>
      <div id="in-person-fields" class="stack-sm post-form-section">
        <div class="field"><label class="label" for="post-city">City</label>
          <div class="address-input-wrap">
            <input id="post-city" class="input" name="city" type="text" maxlength="120" required
              value="${escapeHtml(existing?.city || ctx.params?.prefillCity || getLastCity() || profile?.home_city || '')}" placeholder="e.g. Oslo" />
          </div></div>
        <div class="field"><label class="label" for="post-spot">Meeting place</label>
          <div class="address-input-wrap">
            <input id="post-spot" class="input" name="meeting_spot" type="text" maxlength="300" required
              value="${escapeHtml(existing?.meeting_spot || ctx.params?.prefillSpot || '')}" placeholder="Search address or meeting place…" />
          </div></div>
        <div class="stack-sm">
          <div class="row-wrap"><button type="button" id="post-pin-location" class="btn btn-outline btn-sm inline-icon-btn">${MAP_PIN_ICON}<span>Choose on map</span></button><span id="post-pin-status" class="hint hidden">Pin selected</span><button type="button" id="post-remove-pin" class="btn-link hidden">Remove pin</button></div>
          <p id="post-pin-error" class="hint comments-error hidden" role="alert"></p>
        </div>
      </div>
      <div class="field post-form-section stack-sm">
        <span class="label">When</span>
        <div class="post-when-tabs" role="group" aria-label="When">
          <button type="button" class="post-when-tab ${whenTab === 'exact' ? 'is-active' : ''}" data-when-tab="exact" aria-pressed="${whenTab === 'exact'}">Set date &amp; time</button>
          <button type="button" class="post-when-tab ${whenTab === 'flex' ? 'is-active' : ''}" data-when-tab="flex" aria-pressed="${whenTab === 'flex'}">Flexible</button>
        </div>
        <div id="post-exact-panel" class="stack-sm ${whenTab === 'exact' ? '' : 'hidden'}">
          <div class="field"><label class="label" for="post-date">Day</label>
            <div class="row-wrap" role="group" aria-label="Quick day">
              <button type="button" class="chip ${date === today ? 'is-active' : ''}" data-quick-date="${today}" aria-pressed="${date === today}">Today</button>
              <button type="button" class="chip ${date === tomorrow ? 'is-active' : ''}" data-quick-date="${tomorrow}" aria-pressed="${date === tomorrow}">Tomorrow</button>
              <button type="button" class="chip ${date === nextWeek ? 'is-active' : ''}" data-quick-date="${nextWeek}" aria-pressed="${date === nextWeek}">Next week</button>
            </div>
            <input id="post-date" class="input" name="activity_date" type="date" ${editing ? '' : `min="${today}"`} value="${escapeHtml(date)}" ${whenTab === 'exact' ? 'required' : ''} />
          </div>
          <div class="field-grid post-time-fields">
            <div class="field"><label class="label" for="post-start">Meetup time</label>
              <input id="post-start" class="input" name="start_time" type="time" value="${escapeHtml(start)}" ${whenTab === 'exact' ? 'required' : ''} /></div>
            <div class="field"><span id="post-duration-label" class="label">Duration</span>
              <div class="row-wrap duration-chips" role="group" aria-label="Quick duration">
                <button type="button" class="chip chip-sm" data-quick-duration="30" aria-pressed="false">30m</button>
                <button type="button" class="chip chip-sm" data-quick-duration="60" aria-pressed="false">1h</button>
                <button type="button" class="chip chip-sm" data-quick-duration="120" aria-pressed="false">2h</button>
              </div>
              <div class="duration-clock" role="group" aria-labelledby="post-duration-label">
                <label class="sr-only" for="post-duration-hours">Hours</label>
                <select id="post-duration-hours" class="select" name="duration_hours" required>${durationOptions(24, Math.floor(duration / 60))}</select>
                <span aria-hidden="true">:</span>
                <label class="sr-only" for="post-duration-minutes">Minutes</label>
                <select id="post-duration-minutes" class="select" name="duration_minutes" aria-describedby="post-end-label" required>${durationOptions(60, duration % 60)}</select>
              </div></div>
          </div>
          <input id="post-end" name="end_time" type="hidden" value="${escapeHtml(end)}" />
          <p id="post-end-label" class="hint compact-copy" aria-live="polite">Ends at ${escapeHtml(end)}</p>
        </div>
        <div id="post-flex-panel" class="stack-sm ${whenTab === 'flex' ? '' : 'hidden'}">
          <div class="row-wrap" role="group" aria-label="Flexible window">
            <button type="button" class="chip ${flexWindow === 'today' ? 'is-active' : ''}" data-flex-window="today" aria-pressed="${flexWindow === 'today'}">Any time today</button>
            <button type="button" class="chip ${flexWindow === 'day' ? 'is-active' : ''}" data-flex-window="day" aria-pressed="${flexWindow === 'day'}">Pick a day</button>
            <button type="button" class="chip ${flexWindow === 'weekend' ? 'is-active' : ''}" data-flex-window="weekend" aria-pressed="${flexWindow === 'weekend'}">This weekend</button>
            <button type="button" class="chip ${flexWindow === 'week' ? 'is-active' : ''}" data-flex-window="week" aria-pressed="${flexWindow === 'week'}">This week</button>
            <button type="button" class="chip ${flexWindow === 'month' ? 'is-active' : ''}" data-flex-window="month" aria-pressed="${flexWindow === 'month'}">This month</button>
          </div>
          <div id="post-flex-day-field" class="field ${flexWindow === 'day' ? '' : 'hidden'}">
            <label class="label" for="post-flex-date">Which day?</label>
            <input id="post-flex-date" class="input" type="date" ${editing ? '' : `min="${today}"`} value="${escapeHtml(initialFlexDate)}" ${whenTab === 'flex' && flexWindow === 'day' ? 'required' : ''} />
          </div>
          <div id="post-flex-note" class="post-flex-note"></div>
        </div>
      </div>
      <div class="group-size-card stack-sm" id="post-group-size-card">
        <label class="group-size-toggle" for="post-limit-group-size">
          <span class="group-size-toggle-left">
            <input id="post-limit-group-size" class="group-size-checkbox" type="checkbox" ${initialLimited ? 'checked' : ''} />
            <span class="group-size-toggle-title" id="post-group-size-title">${helpRequested ? 'Limit helpers' : 'Limit group size'}</span>
          </span>
          <span class="hint compact-copy" id="post-group-size-hint">${initialLimited ? `Up to ${initialGroupValue} ${helpRequested ? initialGroupValue === 1 ? 'helper' : 'helpers' : 'people'}` : 'Optional · no limit'}</span>
        </label>
        <div id="post-group-size-controls" class="stack-sm ${initialLimited ? '' : 'hidden'}">
          <div class="row-wrap" role="group" id="post-quick-group-size" aria-label="${helpRequested ? 'Quick helper count' : 'Quick group size'}">
            ${(helpRequested ? QUICK_HELPER_SIZES : QUICK_GROUP_SIZES).map(n => `<button type="button" class="chip chip-sm ${initialGroupValue === n ? 'is-active' : ''}" data-quick-people="${n}" aria-pressed="${initialGroupValue === n}">${n}</button>`).join('')}
          </div>
          <div class="group-size-custom-row">
            <label class="hint compact-copy" id="post-max-label" for="post-max">${helpRequested ? 'Helpers needed (1–11)' : 'Custom (2–12, including you)'}</label>
            <input id="post-max" class="input group-size-number" name="max_people" type="number" min="${helpRequested ? 1 : 2}" max="${helpRequested ? 11 : 12}" value="${initialGroupValue}" ${initialLimited ? 'required' : ''} />
          </div>
        </div>
      </div>
      <p id="post-summary" class="post-live-summary" aria-live="polite"></p>
      <div id="post-error" class="stack-sm hidden"><p class="hint comments-error compact-copy" id="post-error-message" role="alert"></p><button type="button" class="btn btn-outline btn-sm hidden" id="post-reload">Reload latest version</button></div>
      <button id="post-submit-btn" type="submit" class="btn btn-primary btn-full">${editing ? helpRequested ? 'Save request' : 'Save changes' : helpRequested ? 'Post request' : 'Post activity'}</button>
    </form>`;

  container.querySelector('#post-back').onclick = back;
  const form = container.querySelector('#post-activity-form');
  const titleInput = container.querySelector('#post-title');
  const syncTitlePlaceholder = () => {
    const firstCat = [...selectedCategories][0];
    if (!firstCat) titleInput.placeholder = 'e.g. A walk by the river';
    else titleInput.placeholder = TITLE_PLACEHOLDERS[firstCat] || `e.g. ${firstCat} together`;
  };
  const quickStartersEl = container.querySelector('#post-quick-starters');
  const syncStarterChips = () => {
    quickStartersEl?.querySelectorAll('[data-starter-cat]').forEach(chip => {
      const active = selectedCategories.has(chip.dataset.starterCat);
      chip.classList.toggle('is-active', active);
      chip.setAttribute('aria-pressed', String(active));
    });
  };
  const syncFormTone = () => {
    if (selectedCategories.size > 0) {
      const { primaryTone, stripeTones, stripeStyle } = getCardToneMeta({ categories: [...selectedCategories] });
      form.className = `card stack-md post-live-card card-tone-${primaryTone}`;
      form.dataset.stripeCount = String(stripeTones.length);
      form.setAttribute('style', stripeStyle);
    } else {
      form.className = 'card stack-md post-live-card';
      delete form.dataset.stripeCount;
      form.removeAttribute('style');
    }
    syncStarterChips();
    syncTitlePlaceholder();
  };
  const categoryPicker = mountCategoryPicker(container.querySelector('#post-category-picker'), {
    id: 'post-categories', selected: selectedCategories,
    label: 'Choose or add a category', exclude: [HELP_REQUEST_TAG],
    limit: () => MAX_ACTIVITY_CATEGORIES - (helpRequested ? 1 : 0), allowCustom: true,
    onChange: () => {
      // Custom entry can use any casing. Reserve the intent tag rather than displaying it as a category.
      const enteredIntent = isHelpRequest({ categories: [...selectedCategories] });
      for (const category of selectedCategories) {
        if (isHelpRequest({ categories: [category] })) selectedCategories.delete(category);
      }
      const eligible = supportsHelpRequest([...selectedCategories]);
      if (enteredIntent) {
        if (eligible) setHelpRequested(true);
        else ctx.showToast('Choose a help-related category first.', true);
      }
      if (helpRequested && !eligible) {
        setHelpRequested(false);
        ctx.showToast('Looking for help turned off. Choose a help-related category to use it again.');
      }
      syncFormTone();
      syncHelpUI();
      categoryPicker.refresh();
    },
  });
  const quickScrollWrap = container.querySelector('#post-quick-scroll-wrap');
  const quickScroll = container.querySelector('#post-quick-scroll');
  let suppressStarterClick = false;
  if (quickScroll && quickScrollWrap) {
    const leftBtn = container.querySelector('#post-quick-left');
    const rightBtn = container.querySelector('#post-quick-right');
    const litTimers = new WeakMap();
    const pulseBtn = (btn) => {
      if (!btn) return;
      btn.classList.add('is-lit');
      clearTimeout(litTimers.get(btn));
      litTimers.set(btn, setTimeout(() => { btn.classList.remove('is-lit'); }, 260));
    };
    const getSetWidth = () => quickScroll.scrollWidth / 3;
    let lastScrollLeft = 0;
    let momentumRaf = null;
    let velocity = 0;
    let startScroll = 0;
    let dragging = false;
    let startX = 0;
    let lastX = 0;
    let lastTime = 0;
    let dragVelocity = 0;
    let moved = false;
    const stopMomentum = () => {
      if (momentumRaf !== null) { cancelAnimationFrame(momentumRaf); momentumRaf = null; }
      velocity = 0;
    };
    const wrapLoop = () => {
      const w = getSetWidth();
      if (!w) return;
      if (quickScroll.scrollLeft < w * 0.5) {
        quickScroll.scrollLeft += w;
        lastScrollLeft += w;
        if (dragging) startScroll += w;
      } else if (quickScroll.scrollLeft >= w * 1.5) {
        quickScroll.scrollLeft -= w;
        lastScrollLeft -= w;
        if (dragging) startScroll -= w;
      }
    };
    const syncScrollFades = (fromScroll = false) => {
      const overflows = quickScroll.scrollWidth > quickScroll.clientWidth + 4;
      quickScrollWrap.classList.toggle('can-scroll-left', overflows);
      quickScrollWrap.classList.toggle('can-scroll-right', overflows);
      if (leftBtn) leftBtn.disabled = !overflows;
      if (rightBtn) rightBtn.disabled = !overflows;
      if (fromScroll) {
        wrapLoop();
        if (quickScroll.scrollLeft < lastScrollLeft - 2) pulseBtn(leftBtn);
        else if (quickScroll.scrollLeft > lastScrollLeft + 2) pulseBtn(rightBtn);
      }
      lastScrollLeft = quickScroll.scrollLeft;
    };
    const startMomentum = (initialVelocity) => {
      stopMomentum();
      velocity = Math.max(-3.2, Math.min(3.2, initialVelocity));
      let prevTime = performance.now();
      const step = (now) => {
        if (wheelSignal.aborted || !quickScroll.isConnected) { momentumRaf = null; return; }
        const dt = Math.min(32, Math.max(1, now - prevTime));
        prevTime = now;
        quickScroll.scrollLeft += velocity * dt;
        wrapLoop();
        velocity *= Math.pow(0.94, dt / 16.67);
        if (Math.abs(velocity) < 0.025) { momentumRaf = null; velocity = 0; return; }
        momentumRaf = requestAnimationFrame(step);
      };
      momentumRaf = requestAnimationFrame(step);
    };
    requestAnimationFrame(() => {
      const w = getSetWidth();
      if (w) { quickScroll.scrollLeft = w; lastScrollLeft = w; }
      syncScrollFades(false);
    });
    syncScrollFades(false);
    quickScroll.addEventListener('scroll', () => syncScrollFades(true), { signal: wheelSignal, passive: true });
    quickScroll.addEventListener('touchstart', stopMomentum, { signal: wheelSignal, passive: true });
    window.addEventListener('resize', () => { if (quickScroll.isConnected) syncScrollFades(false); }, { signal: wheelSignal, passive: true });
    wheelSignal.addEventListener('abort', stopMomentum);
    leftBtn?.addEventListener('click', () => { pulseBtn(leftBtn); startMomentum(Math.min(-1.05, velocity - 0.65)); }, { signal: wheelSignal });
    rightBtn?.addEventListener('click', () => { pulseBtn(rightBtn); startMomentum(Math.max(1.05, velocity + 0.65)); }, { signal: wheelSignal });
    quickScroll.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch' || e.button !== 0) return;
      stopMomentum(); dragging = true; moved = false;
      startX = e.clientX; lastX = e.clientX; lastTime = performance.now();
      dragVelocity = 0; startScroll = quickScroll.scrollLeft;
    }, { signal: wheelSignal });
    window.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const now = performance.now();
      const dt = Math.max(1, now - lastTime);
      dragVelocity = dragVelocity * 0.4 + ((lastX - e.clientX) / dt) * 0.6;
      lastX = e.clientX; lastTime = now;
      const dx = e.clientX - startX;
      if (!moved && Math.abs(dx) > 6) { moved = true; quickScroll.classList.add('is-dragging'); }
      if (moved) { quickScroll.scrollLeft = startScroll - dx; wrapLoop(); }
    }, { signal: wheelSignal });
    const endDrag = () => {
      if (!dragging) return;
      dragging = false; quickScroll.classList.remove('is-dragging');
      if (moved) {
        suppressStarterClick = true;
        setTimeout(() => { suppressStarterClick = false; }, 0);
        if (Math.abs(dragVelocity) > 0.08) startMomentum(dragVelocity);
      }
    };
    window.addEventListener('pointerup', endDrag, { signal: wheelSignal });
    window.addEventListener('pointercancel', endDrag, { signal: wheelSignal });
    quickScroll.addEventListener('wheel', (e) => {
      if (quickScroll.scrollWidth > quickScroll.clientWidth) {
        stopMomentum();
        const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
        e.preventDefault();
        quickScroll.scrollLeft += delta;
        wrapLoop();
      }
    }, { signal: wheelSignal, passive: false });
  }
  quickStartersEl?.querySelectorAll('[data-starter-cat]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      if (suppressStarterClick) { e.preventDefault(); e.stopPropagation(); return; }
      categoryPicker.toggle(btn.dataset.starterCat);
      if (quickScroll?.contains(btn)) btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }, { signal: wheelSignal });
  });
  const customPillBtn = container.querySelector('#post-custom-pill-btn');
  const customInline = container.querySelector('#post-custom-inline');
  const customInput = container.querySelector('#post-custom-pill-input');
  const customAddBtn = container.querySelector('#post-custom-pill-add');
  const customCancelBtn = container.querySelector('#post-custom-pill-cancel');
  const customError = container.querySelector('#post-custom-pill-error');
  const closeCustomEditor = (returnFocus = false) => {
    if (!customInline || !customPillBtn) return;
    customInline.classList.add('hidden');
    customPillBtn.setAttribute('aria-expanded', 'false');
    customPillBtn.classList.remove('is-active');
    if (customError) { customError.textContent = ''; customError.classList.add('hidden'); }
    if (returnFocus) customPillBtn.focus({ preventScroll: true });
  };
  const openCustomEditor = () => {
    if (!customInline || !customPillBtn || !customInput) return;
    customInline.classList.remove('hidden');
    customPillBtn.setAttribute('aria-expanded', 'true');
    customPillBtn.classList.add('is-active');
    if (customError) { customError.textContent = ''; customError.classList.add('hidden'); }
    customInput.focus({ preventScroll: true });
  };
  const commitCustomPill = () => {
    if (!customInput) return;
    const raw = customInput.value.replace(/\s+/g, ' ').trim();
    const stripped = raw.replace(/^#+/, '').trim();
    const tag = normalizeCategoryTag(stripped);
    if (!tag) {
      if (customError) {
        customError.textContent = stripped.includes('#')
          ? 'Leave out # in custom categories.'
          : `Name your pill (max ${MAX_CATEGORY_LENGTH} characters).`;
        customError.classList.remove('hidden');
      }
      customInput.focus({ preventScroll: true });
      return;
    }
    if (isHelpRequest({ categories: [tag] })) {
      if (supportsHelpRequest([...selectedCategories])) {
        setHelpRequested(true);
        customInput.value = '';
        closeCustomEditor();
      } else {
        customError.textContent = 'Choose a help-related category first.';
        customError.classList.remove('hidden');
        customInput.focus({ preventScroll: true });
      }
      return;
    }
    const categoryLimit = MAX_ACTIVITY_CATEGORIES - (helpRequested ? 1 : 0);
    if (selectedCategories.size >= categoryLimit) {
      ctx.showToast(`Choose up to ${categoryLimit} categories.`, true);
      closeCustomEditor();
      return;
    }
    const already = [...selectedCategories].some(c => c.toLowerCase() === tag.toLowerCase());
    if (already) {
      ctx.showToast(`${tag} is already added.`);
      customInput.value = '';
      closeCustomEditor();
      return;
    }
    categoryPicker.toggle(tag);
    customInput.value = '';
    closeCustomEditor();
    ctx.showToast(`Added “${tag}”.`);
  };
  customPillBtn?.addEventListener('click', () => {
    if (customInline?.classList.contains('hidden')) openCustomEditor();
    else closeCustomEditor();
  }, { signal: wheelSignal });
  customInput?.addEventListener('input', () => {
    if (customError && !customError.classList.contains('hidden')) {
      customError.textContent = '';
      customError.classList.add('hidden');
    }
  }, { signal: wheelSignal });
  customInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      commitCustomPill();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeCustomEditor(true);
    }
  }, { signal: wheelSignal });
  customAddBtn?.addEventListener('click', commitCustomPill, { signal: wheelSignal });
  customCancelBtn?.addEventListener('click', () => {
    if (customInput) customInput.value = '';
    closeCustomEditor(true);
  }, { signal: wheelSignal });
  const cityInput = container.querySelector('#post-city');
  const spotInput = container.querySelector('#post-spot');
  const limitCheckbox = container.querySelector('#post-limit-group-size');
  const groupControls = container.querySelector('#post-group-size-controls');
  const groupHint = container.querySelector('#post-group-size-hint');
  const maxInput = container.querySelector('#post-max');
  const dateInput = container.querySelector('#post-date');
  const startInput = container.querySelector('#post-start');
  const durationHoursInput = container.querySelector('#post-duration-hours');
  const durationMinutesInput = container.querySelector('#post-duration-minutes');
  const endInput = container.querySelector('#post-end');
  const submitBtn = container.querySelector('#post-submit-btn');
  const errorBox = container.querySelector('#post-error');
  const reloadButton = container.querySelector('#post-reload');
  let saving = false;
  let locating = false;
  const pinButton = container.querySelector('#post-pin-location');
  const removePin = container.querySelector('#post-remove-pin');
  const pinStatus = container.querySelector('#post-pin-status');
  const pinError = container.querySelector('#post-pin-error');
  let pinSourceLabel = 'Pin selected';
  let cityBias = null;
  const syncPin = () => {
    pinButton.innerHTML = `${MAP_PIN_ICON}<span>${meetingPin ? 'Change pin' : 'Choose on map'}</span>`;
    removePin.classList.toggle('hidden', !meetingPin);
    pinStatus.textContent = pinSourceLabel;
    pinStatus.classList.toggle('hidden', !meetingPin);
    spotInput.required = !meetingPin;
  };
  syncPin();
  const getSearchBias = () => {
    if (meetingPin) return meetingPin;
    if (cityBias) return cityBias;
    const knownCity = cityCoordinates(cityInput.value);
    if (knownCity) return knownCity;
    const savedArea = getAreaFilter();
    if (savedArea?.lat != null && savedArea?.lng != null && Number.isFinite(Number(savedArea.lat)) && Number.isFinite(Number(savedArea.lng))) {
      return { lat: Number(savedArea.lat), lng: Number(savedArea.lng) };
    }
    return { lat: 59.9139, lng: 10.7522 };
  };
  attachAddressAutocomplete(cityInput, {
    mode: 'city',
    getBias: getSearchBias,
    signal: wheelSignal,
    onSelect: (item) => {
      cityInput.value = item.spotLabel;
      cityBias = { lat: item.lat, lng: item.lng };
    },
  });
  attachAddressAutocomplete(spotInput, {
    mode: 'place',
    getBias: getSearchBias,
    signal: wheelSignal,
    onSelect: (item) => {
      spotInput.value = item.spotLabel;
      if (item.city) {
        cityInput.value = item.city;
        cityBias = { lat: item.lat, lng: item.lng };
      }
      meetingPin = { lat: item.lat, lng: item.lng };
      pinSourceLabel = 'Pin matched from address';
      pinError.classList.add('hidden');
      syncPin();
    },
  });
  pinButton.onclick = async () => {
    if (locating) return;
    locating = true; pinButton.disabled = true; removePin.disabled = true; submitBtn.disabled = true;
    pinButton.innerHTML = `${MAP_PIN_ICON}<span>Opening map…</span>`; pinError.classList.add('hidden');
    try {
      const { chooseMeetingPoint } = await import('./meeting-map.js');
      if (!form.isConnected) return;
      const point = await chooseMeetingPoint({ initialPin: meetingPin, ctx, isCurrent: () => form.isConnected });
      if (point && form.isConnected) {
        meetingPin = { lat: point.lat, lng: point.lng };
        pinSourceLabel = point.label ? 'Pin matched from address' : 'Pin selected';
        if (point.label && !spotInput.value.trim()) spotInput.value = point.label;
        if (point.city && !cityInput.value.trim()) cityInput.value = point.city;
      }
    } catch (err) {
      pinError.textContent = err.message || 'Could not open the map. Please try again.';
      pinError.classList.remove('hidden');
    } finally {
      locating = false; pinButton.disabled = false; removePin.disabled = false; submitBtn.disabled = saving; syncPin();
      if (form.isConnected) pinButton.focus({ preventScroll: true });
    }
  };
  removePin.onclick = () => { meetingPin = null; pinSourceLabel = 'Pin selected'; pinError.classList.add('hidden'); syncPin(); };

  let updateSummary = () => {};
  const syncDuration = () => {
    const hours = Number(durationHoursInput.value);
    const mins = Number(durationMinutesInput.value);
    const length = hours * 60 + mins;
    const ending = minutes(startInput.value) + length;
    const validLength = Number.isInteger(hours) && hours >= 0 && hours <= 23 && Number.isInteger(mins) && mins >= 0 && mins <= 59 && length > 0;
    const valid = validLength && Number.isFinite(ending) && ending < 1440;
    const error = !validLength ? 'Choose a duration longer than zero.' : !Number.isFinite(ending) ? 'Choose a meetup time.' : 'The activity must end before midnight.';
    durationMinutesInput.setCustomValidity(valid ? '' : error);
    endInput.value = valid ? clock(ending) : '';
    container.querySelector('#post-end-label').textContent = valid ? `Ends at ${endInput.value}` : error;
    container.querySelectorAll('[data-quick-duration]').forEach(button => {
      const selected = Number(button.dataset.quickDuration) === length;
      button.classList.toggle('is-active', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
    updateSummary();
    return valid;
  };
  container.querySelectorAll('[data-quick-duration]').forEach(button => {
    button.onclick = () => {
      const total = Number(button.dataset.quickDuration);
      durationHoursInput.value = String(Math.floor(total / 60));
      durationMinutesInput.value = String(total % 60);
      syncDuration();
    };
  });
  for (const input of [startInput, durationHoursInput, durationMinutesInput]) {
    input.addEventListener('input', syncDuration);
    input.addEventListener('change', syncDuration);
  }
  const syncPeopleChips = () => {
    const val = Number(maxInput.value);
    container.querySelectorAll('[data-quick-people]').forEach(button => {
      const selected = Number(button.dataset.quickPeople) === val;
      button.classList.toggle('is-active', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
  };
  const exactPanel = container.querySelector('#post-exact-panel');
  const flexPanel = container.querySelector('#post-flex-panel');
  const flexDayField = container.querySelector('#post-flex-day-field');
  const flexDateInput = container.querySelector('#post-flex-date');
  const flexNoteEl = container.querySelector('#post-flex-note');
  const getFlexSummaryPart = () => {
    if (flexWindow === 'today') return 'Any time today';
    if (flexWindow === 'weekend') return 'This weekend';
    if (flexWindow === 'week') return 'Any time this week';
    if (flexWindow === 'month') return 'Any time this month';
    if (flexDateInput?.value === today) return 'Any time today';
    if (flexDateInput?.value === tomorrow) return 'Any time tomorrow';
    return flexDateInput?.value ? `Any time on ${formatFriendlyDate(flexDateInput.value)}` : 'Pick a day';
  };
  const syncGroupSizeUI = () => {
    const limited = Boolean(limitCheckbox?.checked);
    groupControls?.classList.toggle('hidden', !limited);
    if (maxInput) maxInput.required = limited;
    const count = maxInput.value || '—';
    const noun = helpRequested ? Number(count) === 1 ? 'helper' : 'helpers' : 'people';
    if (groupHint) groupHint.textContent = limited ? `Up to ${count} ${noun}` : 'Optional · no limit';
  };
  updateSummary = () => {
    const limited = Boolean(limitCheckbox?.checked);
    const count = maxInput.value || '—';
    const peoplePart = helpRequested
      ? limited ? `${count} helper${Number(count) === 1 ? '' : 's'} needed` : 'Helpers welcome · no limit'
      : limited ? `Up to ${count} people (including you)` : 'Open group';
    const summaryEl = container.querySelector('#post-summary');
    if (whenTab === 'flex') {
      if (summaryEl) summaryEl.textContent = `Flexible · ${getFlexSummaryPart()} · ${peoplePart}`;
    } else {
      const dayPart = dateInput.value ? formatFriendlyDate(dateInput.value) : '';
      const timePart = startInput.value && endInput.value ? `${startInput.value.slice(0, 5)}–${endInput.value.slice(0, 5)}` : '';
      if (summaryEl) summaryEl.textContent = [dayPart, timePart, peoplePart].filter(Boolean).join(' · ');
    }
    syncGroupSizeUI();
    syncPeopleChips();
  };
  const helpChoice = container.querySelector('#post-help-choice');
  const helpToggle = container.querySelector('#post-looking-for-help');
  const helpError = container.querySelector('#post-help-error');
  const quickPeople = container.querySelector('#post-quick-group-size');
  const syncHelpUI = () => {
    helpChoice.classList.toggle('hidden', !helpRequested && !supportsHelpRequest([...selectedCategories]));
    helpToggle.checked = helpRequested;
    const error = helpRequested && selectedCategories.size >= MAX_ACTIVITY_CATEGORIES
      ? 'Choose up to 11 categories for a help request. Remove a category or turn off Looking for help.' : '';
    helpError.textContent = error;
    helpError.classList.toggle('hidden', !error);
    helpToggle.setCustomValidity(error);
    container.querySelector('#post-heading').textContent = editing
      ? helpRequested ? 'Edit request' : 'Edit activity'
      : helpRequested ? 'Looking for help' : 'What’s the plan?';
    const intro = container.querySelector('#post-intro');
    if (intro) intro.textContent = helpRequested ? 'Say what you need, where, and when.' : 'Say what, where, and when. Someone can join.';
    if (editing) container.querySelector('#post-back span').textContent = helpRequested ? 'Request' : 'Activity';
    container.querySelector('#post-title-label').textContent = helpRequested ? 'Help needed' : 'Activity';
    container.querySelector('#post-description').placeholder = helpRequested
      ? 'What help do you need? Mention roughly how long it will take and anything to bring.'
      : 'What’s the plan? For example: what you’ll do, what to bring, and any cost.';
    container.querySelector('#post-group-size-title').textContent = helpRequested ? 'Limit helpers' : 'Limit group size';
    container.querySelector('#post-max-label').textContent = helpRequested ? 'Helpers needed (1–11)' : 'Custom (2–12, including you)';
    maxInput.min = helpRequested ? '1' : '2';
    maxInput.max = helpRequested ? '11' : '12';
    quickPeople.setAttribute('aria-label', helpRequested ? 'Quick helper count' : 'Quick group size');
    const quickSizes = helpRequested ? QUICK_HELPER_SIZES : QUICK_GROUP_SIZES;
    quickPeople.querySelectorAll('[data-quick-people]').forEach((button, index) => {
      button.dataset.quickPeople = String(quickSizes[index]);
      button.textContent = String(quickSizes[index]);
    });
    if (!saving) submitBtn.textContent = editing ? helpRequested ? 'Save request' : 'Save changes' : helpRequested ? 'Post request' : 'Post activity';
    updateSummary();
  };
  const setHelpRequested = requested => {
    if (helpRequested !== requested) {
      // Keep the actual capacity, including the creator, stable across mode changes.
      const previousValue = maxInput.value;
      const capacity = Number(previousValue) + (helpRequested ? 1 : 0);
      helpRequested = requested;
      if (previousValue !== '' && Number.isFinite(capacity)) maxInput.value = String(postGroupSizeValue(capacity, requested));
    }
    syncHelpUI();
    categoryPicker.refresh();
  };
  helpToggle.addEventListener('change', () => setHelpRequested(helpToggle.checked), { signal: wheelSignal });
  const syncScheduleUI = () => {
    const isExact = whenTab === 'exact';
    container.querySelectorAll('[data-when-tab]').forEach(btn => {
      const active = btn.dataset.whenTab === whenTab;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    exactPanel?.classList.toggle('hidden', !isExact);
    flexPanel?.classList.toggle('hidden', isExact);
    container.querySelectorAll('[data-quick-date]').forEach(button => {
      const selected = button.dataset.quickDate === dateInput.value;
      button.classList.toggle('is-active', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
    container.querySelectorAll('[data-flex-window]').forEach(btn => {
      const active = btn.dataset.flexWindow === flexWindow;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    flexDayField?.classList.toggle('hidden', flexWindow !== 'day');
    if (flexDateInput) flexDateInput.required = !isExact && flexWindow === 'day';
    dateInput.required = isExact;
    startInput.required = isExact;
    if (!isExact) {
      durationMinutesInput.setCustomValidity('');
      if (flexNoteEl) {
        const windowDesc = flexWindow === 'today'
          ? 'any time today'
          : flexWindow === 'weekend'
            ? 'any day this weekend'
            : flexWindow === 'week'
              ? 'any day this week (open 7 days)'
              : flexWindow === 'month'
                ? 'any day this month'
                : flexDateInput?.value === today
                  ? 'any time today'
                  : flexDateInput?.value === tomorrow
                    ? 'any time tomorrow'
                    : flexDateInput?.value
                      ? `any time on ${formatFriendlyDate(flexDateInput.value)}`
                      : 'on your chosen day';
        flexNoteEl.textContent = `Flexible — ${windowDesc}. Joiners settle the exact time in comments; tap Edit anytime to lock it in.`;
      }
    }
    updateSummary();
  };
  container.querySelectorAll('[data-when-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      whenTab = btn.dataset.whenTab;
      if (whenTab === 'exact' && FLEX_START_TIMES.has(startInput.value)) {
        const freshSlot = defaultMeetupSlot();
        dateInput.value = freshSlot.date;
        startInput.value = freshSlot.start;
        durationHoursInput.value = '1';
        durationMinutesInput.value = '0';
        syncDuration();
      }
      syncScheduleUI();
    }, { signal: wheelSignal });
  });
  container.querySelectorAll('[data-flex-window]').forEach(btn => {
    btn.addEventListener('click', () => {
      flexWindow = btn.dataset.flexWindow;
      syncScheduleUI();
    }, { signal: wheelSignal });
  });
  flexDateInput?.addEventListener('input', syncScheduleUI, { signal: wheelSignal });
  syncFormTone();
  syncHelpUI();
  syncDuration();
  syncScheduleUI();
  container.querySelectorAll('[data-quick-people]').forEach(button => {
    button.onclick = () => {
      maxInput.value = button.dataset.quickPeople;
      updateSummary();
    };
  });
  limitCheckbox?.addEventListener('change', updateSummary);
  updateSummary();
  maxInput.addEventListener('input', updateSummary);
  container.querySelectorAll('[data-quick-date]').forEach(button => {
    button.onclick = () => {
      dateInput.value = button.dataset.quickDate;
      syncScheduleUI();
    };
  });
  dateInput.addEventListener('input', syncScheduleUI);
  reloadButton.onclick = () => {
    ctx.showModal('<h3 class="modal-title">Reload activity?</h3><p>Your unsaved edits will be replaced by the latest version.</p><div class="row-between"><button type="button" class="btn btn-outline" id="reload-cancel">Keep editing</button><button type="button" class="btn btn-primary" id="reload-confirm">Reload</button></div>');
    document.getElementById('reload-cancel').onclick = ctx.closeModal;
    document.getElementById('reload-confirm').onclick = () => { ctx.closeModal(); ctx.navigate('post', ctx.params); };
  };
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (saving || locating || (whenTab === 'exact' && !syncDuration()) || !form.checkValidity()) return;
    const fields = form.elements;
    const limited = Boolean(limitCheckbox?.checked);
    let people;
    let categories;
    try {
      people = postGroupCapacity(maxInput.value, limited, helpRequested);
      categories = postActivityCategories([...selectedCategories], helpRequested);
    } catch (error) {
      ctx.showToast(error.message, true);
      return;
    }
    let actDate = dateInput.value;
    let actStart = startInput.value;
    let actEnd = endInput.value;
    if (whenTab === 'flex') {
      if (flexWindow === 'today') {
        actDate = localDateISO(0);
        actStart = FLEX_TODAY_TIMES.start;
        actEnd = FLEX_TODAY_TIMES.end;
      } else if (flexWindow === 'day') {
        actDate = flexDateInput.value;
        actStart = FLEX_DAY_TIMES.start;
        actEnd = FLEX_DAY_TIMES.end;
      } else if (flexWindow === 'weekend') {
        actDate = getWeekendEndDateISO();
        actStart = FLEX_WEEKEND_TIMES.start;
        actEnd = FLEX_WEEKEND_TIMES.end;
      } else if (flexWindow === 'week') {
        actDate = localDateISO(6);
        actStart = FLEX_WEEK_TIMES.start;
        actEnd = FLEX_WEEK_TIMES.end;
      } else if (flexWindow === 'month') {
        actDate = getMonthEndDateISO();
        actStart = FLEX_MONTH_TIMES.start;
        actEnd = FLEX_MONTH_TIMES.end;
      }
    }
    const payload = {
      title: fields.title.value, description: fields.description.value,
      category: categories[0], categories, is_phone_call: false,
      city: cityInput.value, meeting_spot: spotInput.value,
      meeting_lat: meetingPin ? meetingPin.lat : null,
      meeting_lng: meetingPin ? meetingPin.lng : null,
      activity_date: actDate, start_time: actStart, end_time: actEnd, max_people: people,
    };
    saving = true; submitBtn.disabled = true;
    submitBtn.textContent = editing ? 'Saving…' : 'Posting…';
    errorBox.classList.add('hidden');
    try {
      const activity = editing ? await store.updateActivity(activityId, payload, expectedUpdatedAt) : await store.createActivity(payload);
      saveLastCity(payload.city);
      if (editing) {
        if (activity.changed !== false) ctx.showToast(helpRequested ? 'Request updated.' : 'Activity updated.');
        ctx.navigate('comments', { activityId, from: ctx.params?.from || 'active' });
      } else {
        const createdActivity = { ...payload, ...(activity || {}) };
        const intentLabels = getActivityIntentLabels(createdActivity);
        const toneMeta = getCardToneMeta(createdActivity);
        const whenLine = formatActivitySchedule(createdActivity, formatFriendlyDate);
        const whereLine = [createdActivity.meeting_spot, createdActivity.city].filter(Boolean).join(' · ');
        const canCal = Boolean(buildActivityIcs(createdActivity));
        Promise.resolve(ctx.onJoined?.()).catch(() => {});
        await ctx.navigate('active', { activityId: createdActivity?.id });
        ctx.showModal(`<div class="joined-modal" id="post-shared-dialog">
          <div class="joined-modal-badge booking-time tone-${toneMeta.primaryTone}" aria-hidden="true">${CHECK_ICON}</div>
          <h3 class="joined-modal-title">${intentLabels.createdTitle}</h3>
          <div class="joined-modal-ticket card-tone-${toneMeta.primaryTone}" data-stripe-count="${toneMeta.stripeTones.length}" style="${toneMeta.stripeStyle}">
            <div class="joined-modal-ticket-title">${escapeHtml(createdActivity.title)}</div>
            <div class="joined-modal-ticket-meta">${escapeHtml(whenLine)}${whereLine ? ` · ${escapeHtml(whereLine)}` : ''}</div>
          </div>
          <p class="joined-modal-copy">${intentLabels.isHelp ? 'Your request is live. Share the invite link so people can offer to help.' : 'Your activity is live. Share the invite link so people can join in one tap.'}</p>
          <div class="joined-modal-actions">
            <button type="button" class="btn btn-primary btn-full inline-icon-btn" id="post-share-invite">${SHARE_ICON}<span>Share invite</span></button>
            <div class="joined-modal-secondary">
              ${canCal ? `<button type="button" class="btn btn-outline inline-icon-btn joined-modal-cal" id="post-share-calendar">${CALENDAR_PLUS_ICON}<span>Add to phone calendar</span></button>` : ''}
              <button type="button" class="btn btn-ghost joined-modal-skip" id="post-share-done">Done</button>
            </div>
          </div>
        </div>`);
        const shareBtn = document.getElementById('post-share-invite');
        const calBtn = document.getElementById('post-share-calendar');
        const doneBtn = document.getElementById('post-share-done');
        if (shareBtn) shareBtn.onclick = async () => { await shareActivity(createdActivity, ctx); ctx.closeModal(); };
        if (calBtn) calBtn.onclick = () => downloadActivityIcs(createdActivity, ctx);
        if (doneBtn) doneBtn.onclick = () => ctx.closeModal();
      }
    } catch (err) {
      const conflict = String(err.code) === '40001' || /activity changed|conflict/i.test(err.message || '');
      container.querySelector('#post-error-message').textContent = conflict ? `This ${helpRequested ? 'request' : 'activity'} changed elsewhere. Your edits are still here.` : err.message || `Could not ${editing ? 'save' : 'post'} ${helpRequested ? 'request' : 'activity'}.`;
      reloadButton.classList.toggle('hidden', !conflict);
      errorBox.classList.remove('hidden');
    } finally {
      saving = false; submitBtn.disabled = false;
      submitBtn.textContent = editing ? helpRequested ? 'Save request' : 'Save changes' : helpRequested ? 'Post request' : 'Post activity';
    }
  });
}
