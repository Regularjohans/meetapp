export const CATEGORIES = [
  'Walk',
  'Phone Call',
  'Sport',
  'Music',
  'Humane Help',
  'Drink / Coffee',
  'Other',
];

export const SAFETY_FLAG_REASONS = [
  'No-show or wrong person',
  'Felt uncomfortable or unsafe',
  'Boundary crossed / harassment',
  'Unsafe meeting location',
  'Other safety concern',
];

export const REPORT_REASONS = [
  'Harassment or abusive behavior',
  'Spam or misleading activity',
  'Unsafe or inappropriate content',
  'Impersonation or scam',
  'Other',
];

export const DEMO_CITY_COORDS = {
  Oslo: { lat: 59.9139, lng: 10.7522 },
  Stockholm: { lat: 59.3293, lng: 18.0686 },
  Bergen: { lat: 60.3913, lng: 5.3221 },
  Gothenburg: { lat: 57.7089, lng: 11.9746 },
  Copenhagen: { lat: 55.6761, lng: 12.5683 },
};

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Only permit https:// URLs or JPEG/PNG/WebP data URIs in <img> src attributes.
 */
export function safeImageUrl(url) {
  const s = String(url ?? '').trim();
  if (/^https:\/\//i.test(s)) return s;
  if (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(s)) return s;
  return null;
}

/**
 * Returns local calendar date formatted as YYYY-MM-DD, offset by offsetDays.
 */
export function localDateISO(offsetDays = 0) {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function isToday(dateStr) {
  return dateStr === localDateISO(0);
}

/**
 * True if dateStr falls between today and 6 days from today (inclusive).
 */
export function isThisWeek(dateStr) {
  if (!dateStr) return false;
  const start = localDateISO(0);
  const end = localDateISO(6);
  return dateStr >= start && dateStr <= end;
}

export function formatFriendlyDate(dateStr) {
  if (!dateStr) return '';
  if (dateStr === localDateISO(0)) return 'Today';
  if (dateStr === localDateISO(1)) return 'Tomorrow';
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

export function formatDuration(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

export function uuid() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

