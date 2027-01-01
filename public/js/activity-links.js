import { formatActivitySchedule, isUnlimitedGroupSize } from './activity-order.js';
import { formatParticipationLabel, isHelpRequest } from './activity-intent.js';

export const PUBLIC_APP_URL = 'https://regularjohans.github.io/wannajoin/';

export const DEFAULT_DOCUMENT_META = {
  title: 'Wanna Join?',
  ogTitle: 'Wanna Join? — Spontaneous activities nearby',
  description: 'Find an activity to join, or create your own and let others join in.',
  url: PUBLIC_APP_URL,
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DEMO_ACT_RE = /^demo-act-[a-z0-9-]+$/i;
const DEMO_POST_RE = /^demo-moment-[a-z0-9-]+$/i;
const OAUTH_QUERY_KEYS = ['code', 'state', 'error', 'error_description'];

export function isValidActivityId(id) {
  const value = String(id || '');
  return UUID_RE.test(value) || DEMO_ACT_RE.test(value);
}

export function isValidPostId(id) {
  const value = String(id || '');
  return UUID_RE.test(value) || DEMO_POST_RE.test(value);
}

function resolveBaseUrl(loc) {
  if (globalThis.window?.Capacitor?.isNativePlatform?.()) return PUBLIC_APP_URL;
  if (!loc || !/^https?:$/i.test(String(loc.protocol || ''))) return PUBLIC_APP_URL;
  return `${loc.origin}${loc.pathname || '/'}`;
}

export function buildActivityUrl(activityId, loc = null) {
  const base = resolveBaseUrl(loc);
  const id = String(activityId || '').trim();
  return id ? `${base}?activity=${encodeURIComponent(id)}` : base;
}

export function buildPostUrl(postId, loc = null) {
  const base = resolveBaseUrl(loc);
  const id = String(postId || '').trim();
  return id ? `${base}?post=${encodeURIComponent(id)}` : base;
}

export function buildRouteUrl(tab, params = {}, loc = null) {
  const pathname = loc?.pathname || '/';
  const searchParams = new URLSearchParams(loc?.search || '');
  searchParams.delete('activity');
  searchParams.delete('post');
  searchParams.delete('view');
  if (tab === 'comments' && isValidActivityId(params?.activityId)) {
    searchParams.set('activity', String(params.activityId));
  } else if (tab === 'feed' && isValidPostId(params?.postId)) {
    searchParams.set('post', String(params.postId));
  } else if (tab === 'calendar') {
    searchParams.set('view', 'calendar');
  }
  const qs = searchParams.toString();
  return `${pathname}${qs ? `?${qs}` : ''}`;
}

export function cleanOAuthQueryAndHash(search = '', hash = '') {
  const params = new URLSearchParams(String(search || '').replace(/^\?/, ''));
  let changed = false;
  for (const key of OAUTH_QUERY_KEYS) {
    if (params.has(key)) {
      params.delete(key);
      changed = true;
    }
  }
  const nextQuery = params.toString();
  const nextSearch = nextQuery ? `?${nextQuery}` : '';
  const rawHash = String(hash || '');
  let nextHash = rawHash;
  if (/access_token=|refresh_token=|provider_token=|error=/.test(rawHash)) {
    nextHash = '';
    changed = true;
  }
  return { changed, search: nextSearch, hash: nextHash };
}

export function buildActivityPreviewMeta(activity, { formatFriendly, url } = {}) {
  const cleanTitle = String(activity?.title || '').trim();
  if (!cleanTitle) return { ...DEFAULT_DOCUMENT_META };
  const when = formatActivitySchedule(activity, formatFriendly);
  const place = [activity?.meeting_spot, activity?.city].filter(Boolean).join(' · ');
  const maxPeople = activity?.max_people != null ? Number(activity.max_people) : NaN;
  let spotsText = '';
  if (Number.isFinite(maxPeople) && maxPeople > 0) {
    if (isUnlimitedGroupSize(maxPeople)) {
      const going = Number(activity?.participant_count || 0);
      spotsText = going > 0 ? `${going} going` : 'Open group';
    } else {
      const spotsLeft = Math.max(0, maxPeople - Number(activity?.participant_count || 0));
      spotsText = spotsLeft > 0
        ? (spotsLeft === 1 ? '1 spot left' : `${spotsLeft} spots left`)
        : 'Full';
    }
  }
  const details = [when, place, spotsText].filter(Boolean).join(' · ');
  return {
    title: `${cleanTitle} — Wanna Join?`,
    ogTitle: cleanTitle,
    description: isHelpRequest(activity)
      ? `${[when, place, formatParticipationLabel(activity)].filter(Boolean).join(' · ')} — Can you lend a hand?`
      : details ? `${details} — Wanna join?` : DEFAULT_DOCUMENT_META.description,
    url: url || buildActivityUrl(activity?.id),
  };
}

export function applyDocumentMeta(meta = DEFAULT_DOCUMENT_META, doc = globalThis.document) {
  if (!doc) return;
  const next = { ...DEFAULT_DOCUMENT_META, ...(meta || {}) };
  doc.title = next.title || DEFAULT_DOCUMENT_META.title;
  const setMeta = (selector, value) => {
    const el = doc.querySelector?.(selector);
    if (el && value != null) el.setAttribute('content', String(value));
  };
  setMeta('meta[name="description"]', next.description);
  setMeta('meta[property="og:title"]', next.ogTitle || next.title);
  setMeta('meta[property="og:description"]', next.description);
  setMeta('meta[property="og:url"]', next.url);
  setMeta('meta[name="twitter:title"]', next.ogTitle || next.title);
  setMeta('meta[name="twitter:description"]', next.description);
  if (next.url && doc.head) {
    let canonical = doc.querySelector?.('link[rel="canonical"]');
    if (!canonical && typeof doc.createElement === 'function') {
      canonical = doc.createElement('link');
      canonical.setAttribute('rel', 'canonical');
      doc.head.appendChild(canonical);
    }
    canonical?.setAttribute('href', String(next.url));
  }
}

