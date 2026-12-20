import { CATEGORIES, MAX_ACTIVITY_CATEGORIES } from './constants.js';

export const ACTIVITY_EDIT_FIELDS = [
  'title', 'description', 'city', 'meeting_spot', 'meeting_lat', 'meeting_lng', 'activity_date',
  'start_time', 'end_time', 'categories', 'category', 'is_phone_call', 'max_people',
];

export function activityChanges(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Invalid activity changes.');
  if (Object.keys(input).some(key => !ACTIVITY_EDIT_FIELDS.includes(key))) throw new Error('Only activity details can be changed.');
  for (const [key, value] of Object.entries(input)) {
    if (['meeting_spot', 'meeting_lat', 'meeting_lng'].includes(key) && value === null) continue;
    const valid = key === 'categories' ? Array.isArray(value) && value.length >= 1 && value.length <= MAX_ACTIVITY_CATEGORIES && value.every(item => CATEGORIES.includes(item))
      : key === 'category' ? CATEGORIES.includes(value)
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
  if (!Array.isArray(rawCategories) || !rawCategories.length || rawCategories.length > MAX_ACTIVITY_CATEGORIES || rawCategories.some(category => !CATEGORIES.includes(category))) {
    throw new Error(`Choose between 1 and ${MAX_ACTIVITY_CATEGORIES} predefined categories.`);
  }
  const categories = CATEGORIES.filter(category => rawCategories.includes(category));
  const isPhone = Boolean(input.is_phone_call || (categories.length === 1 && categories[0] === 'Phone Call'));
  const city = String(input.city || '').trim();
  const meetingSpot = String(input.meeting_spot || '').trim() || null;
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
  if (end <= start) throw new Error('End time must be after start time.');
  if (!Number.isInteger(maxPeople) || maxPeople < 2 || maxPeople > 12) throw new Error('Choose between 2 and 12 people, including you.');
  return {
    title, description, city, meeting_spot: meetingSpot, meeting_lat: latitude, meeting_lng: longitude, activity_date: date,
    start_time: start, end_time: end, categories, category: categories[0],
    is_phone_call: isPhone, max_people: maxPeople,
  };
}

export function normalizeNewActivity(input) {
  const changes = activityChanges(input);
  const rawCategories = changes.categories ?? [changes.category || 'Other'];
  const isPhone = Boolean(changes.is_phone_call || rawCategories.every(category => category === 'Phone Call'));
  const categories = isPhone && !rawCategories.includes('Phone Call') ? ['Phone Call', ...rawCategories] : rawCategories;
  return normalizeActivity({ ...changes, categories, is_phone_call: isPhone,
    city: isPhone ? 'Any city' : changes.city, meeting_spot: isPhone ? null : changes.meeting_spot,
    meeting_lat: isPhone ? null : changes.meeting_lat, meeting_lng: isPhone ? null : changes.meeting_lng });
}

export function changedActivityFields(before, after) {
  const canonicalBefore = normalizeActivity(before);
  return ACTIVITY_EDIT_FIELDS.filter(field => field !== 'category' && JSON.stringify(canonicalBefore[field]) !== JSON.stringify(after[field])).sort();
}

export function activityChangeSummary(fields = []) {
  const labels = {
    title: 'title', description: 'description', city: 'location', meeting_spot: 'location', meeting_lat: 'location', meeting_lng: 'location',
    activity_date: 'date', start_time: 'time', end_time: 'duration',
    categories: 'categories', category: 'categories', is_phone_call: 'meetup type', max_people: 'group size',
  };
  const changed = [...new Set(Object.entries(labels).filter(([field]) => fields.includes(field)).map(([, label]) => label))];
  if (!changed.length) return 'Activity details updated';
  const last = changed.pop();
  return `Changed ${changed.length ? `${changed.join(', ')} and ` : ''}${last}`;
}
