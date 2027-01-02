import { MAX_ACTIVITY_CATEGORIES, MAX_CATEGORY_LENGTH } from './constants.js';
import { UNLIMITED_GROUP_SIZE } from './activity-order.js';
import { canonicalizeCategories, normalizeCategoryTag } from './categories.js';

export const ACTIVITY_EDIT_FIELDS = [
  'title', 'description', 'city', 'meeting_spot', 'meeting_lat', 'meeting_lng', 'venue_tag', 'external_url',
  'activity_date', 'start_time', 'end_time', 'categories', 'category', 'is_phone_call', 'max_people',
];

export function normalizeVenueTag(raw) {
  const cleaned = String(raw ?? '').trim().replace(/^@+/, '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return null;
  if (cleaned.length > 80) throw new Error('Keep the @Place name within 80 characters.');
  return cleaned;
}

export function normalizeExternalUrl(raw) {
  let text = String(raw ?? '').trim();
  if (!text) return null;
  if (/\s/.test(text)) throw new Error('Enter a valid https:// link without spaces.');
  if (!/^[a-z][a-z0-9+.-]*:/i.test(text) && /^[a-z0-9-]+(\.[a-z0-9-]+)+([/?#].*)?$/i.test(text)) {
    text = `https://${text}`;
  }
  let parsed;
  try { parsed = new URL(text); }
  catch { throw new Error('Enter a valid https:// link (for example https://sats.no).'); }
  if (parsed.protocol !== 'https:' || !parsed.hostname || !parsed.hostname.includes('.')) {
    throw new Error('Links must start with https:// and include a valid website.');
  }
  const href = parsed.href;
  if (href.length > 500) throw new Error('Keep the link within 500 characters.');
  return href;
}

export function formatExternalUrlDomain(raw) {
  const text = String(raw ?? '').trim();
  if (!text) return '';
  try {
    const parsed = new URL(text);
    if (parsed.protocol !== 'https:') return '';
    return parsed.hostname.replace(/^www\./i, '');
  } catch {
    return '';
  }
}

export function activityChanges(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Invalid activity changes.');
  if (Object.keys(input).some(key => !ACTIVITY_EDIT_FIELDS.includes(key))) throw new Error('Only activity details can be changed.');
  for (const [key, value] of Object.entries(input)) {
    if (['meeting_spot', 'meeting_lat', 'meeting_lng', 'venue_tag', 'external_url'].includes(key) && value === null) continue;
    const valid = key === 'categories' ? Array.isArray(value) && value.length >= 1 && value.length <= MAX_ACTIVITY_CATEGORIES && value.every(item => normalizeCategoryTag(item) !== null)
      : key === 'category' ? normalizeCategoryTag(value) !== null
      : ['max_people', 'meeting_lat', 'meeting_lng'].includes(key) ? typeof value === 'number' && Number.isFinite(value)
      : key === 'is_phone_call' ? typeof value === 'boolean' : typeof value === 'string';
    if (!valid) throw new Error(`Invalid value for ${key}.`);
  }
  return { ...input };
}

export function normalizeActivity(input) {
  const title = String(input.title || '').trim();
  const description = String(input.description || '').trim();
  const rawCategories = input.categories ?? [input.category || 'Other'];
  if (!Array.isArray(rawCategories) || !rawCategories.length || rawCategories.length > MAX_ACTIVITY_CATEGORIES || rawCategories.some(category => normalizeCategoryTag(category) === null)) {
    throw new Error(`Choose between 1 and ${MAX_ACTIVITY_CATEGORIES} valid categories (max ${MAX_CATEGORY_LENGTH} characters each).`);
  }
  const categories = canonicalizeCategories(rawCategories);
  if (!categories.length || categories.length > MAX_ACTIVITY_CATEGORIES) {
    throw new Error(`Choose between 1 and ${MAX_ACTIVITY_CATEGORIES} valid categories (max ${MAX_CATEGORY_LENGTH} characters each).`);
  }
  const isPhone = false;
  const city = String(input.city || '').trim();
  const meetingSpot = String(input.meeting_spot || '').trim() || null;
  const venueTag = normalizeVenueTag(input.venue_tag);
  const externalUrl = normalizeExternalUrl(input.external_url);
  const latitude = input.meeting_lat ?? null, longitude = input.meeting_lng ?? null;
  if ((latitude === null) !== (longitude === null) || (latitude !== null &&
    (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180))) {
    throw new Error('Choose a valid meeting location pin.');
  }
  const date = String(input.activity_date || '');
  const parsedDate = new Date(`${date}T00:00:00Z`);
  const time = value => {
    const text = String(value || '');
    if (!/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(text)) throw new Error('Choose a valid start and end time.');
    return text.length === 5 ? `${text}:00` : text;
  };
  const start = time(input.start_time), end = time(input.end_time);
  const maxPeople = Number(input.max_people);
  if (!title || title.length > 90) throw new Error('Write an activity title between 1 and 90 characters.');
  if (description.length > 2000) throw new Error('Keep the description within 2000 characters.');
  if (!city || city.length > 120) throw new Error('Write a city between 1 and 120 characters.');
  if (meetingSpot && meetingSpot.length > 300) throw new Error('Keep the meeting spot within 300 characters.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== date) throw new Error('Choose a valid activity date.');
  if (end === start) throw new Error('End time must be different from start time.');
  if (!Number.isInteger(maxPeople) || ((maxPeople < 2 || maxPeople > 12) && maxPeople !== UNLIMITED_GROUP_SIZE)) throw new Error('Choose between 2 and 12 people, including you.');
  return {
    title, description, city, meeting_spot: meetingSpot, meeting_lat: latitude, meeting_lng: longitude,
    venue_tag: venueTag, external_url: externalUrl, activity_date: date,
    start_time: start, end_time: end, categories, category: categories[0],
    is_phone_call: isPhone, max_people: maxPeople,
  };
}

export function normalizeNewActivity(input) {
  const changes = activityChanges(input);
  const rawCategories = changes.categories ?? [changes.category || 'Other'];
  return normalizeActivity({ ...changes, categories: rawCategories, is_phone_call: false });
}

export function changedActivityFields(before, after) {
  const canonicalBefore = normalizeActivity(before);
  return ACTIVITY_EDIT_FIELDS.filter(field => field !== 'category' && JSON.stringify(canonicalBefore[field]) !== JSON.stringify(after[field])).sort();
}

export function activityChangeSummary(fields = []) {
  const labels = {
    title: 'title', description: 'description', city: 'location', meeting_spot: 'location', meeting_lat: 'location', meeting_lng: 'location',
    venue_tag: 'venue', external_url: 'link',
    activity_date: 'date', start_time: 'time', end_time: 'duration',
    categories: 'categories', category: 'categories', is_phone_call: 'meetup type', max_people: 'group size',
  };
  const changed = [...new Set(Object.entries(labels).filter(([field]) => fields.includes(field)).map(([, label]) => label))];
  if (!changed.length) return 'Activity details updated';
  const last = changed.pop();
  return `Changed ${changed.length ? `${changed.join(', ')} and ` : ''}${last}`;
}

export function parseCreateLinkParams(search, todayISO = null) {
  const params = search instanceof URLSearchParams ? search : new URLSearchParams(search || '');
  const flag = String(params.get('create') || '').trim().toLowerCase();
  if (flag !== '1' && flag !== 'true') return null;

  const out = {};
  const rawCats = params.get('categories') || params.get('category') || '';
  if (rawCats) {
    const validTags = rawCats.split(',').map(part => normalizeCategoryTag(part)).filter(Boolean);
    const canonical = canonicalizeCategories(validTags).slice(0, MAX_ACTIVITY_CATEGORIES);
    if (canonical.length) out.prefillCategories = canonical;
  }
  const title = String(params.get('title') || '').trim().slice(0, 90);
  if (title) out.prefillTitle = title;
  const description = String(params.get('description') || '').trim().slice(0, 2000);
  if (description) out.prefillDescription = description;
  const city = String(params.get('city') || '').trim().slice(0, 120);
  if (city) out.prefillCity = city;
  const spot = String(params.get('spot') || params.get('meeting_spot') || '').trim().slice(0, 300);
  if (spot) out.prefillSpot = spot;

  const rawPeople = params.get('people') || params.get('max_people');
  if (rawPeople != null && rawPeople.trim() !== '') {
    const n = Number(rawPeople);
    if (Number.isInteger(n) && n >= 2 && n <= 12) out.prefillMaxPeople = n;
  }
  const rawDate = String(params.get('date') || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
    const parsedDate = new Date(`${rawDate}T00:00:00Z`);
    if (Number.isFinite(parsedDate.getTime()) && parsedDate.toISOString().slice(0, 10) === rawDate && (!todayISO || rawDate >= todayISO)) {
      out.prefillDate = rawDate;
    }
  }
  const rawTime = String(params.get('time') || params.get('start_time') || '').trim();
  if (/^([01]\d|2[0-3]):[0-5]\d$/.test(rawTime)) out.prefillStart = rawTime;
  return out;
}
