import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_DOCUMENT_META,
  PUBLIC_APP_URL,
  applyDocumentMeta,
  buildActivityPreviewMeta,
  buildActivityUrl,
  buildPostUrl,
  buildRouteUrl,
  cleanOAuthQueryAndHash,
  isValidActivityId,
  isValidPostId,
} from '../public/js/activity-links.js';

const UUID_A = '51a00000-0000-4000-8000-000000000116';
const UUID_P = '62b00000-0000-4000-8000-000000000222';

test('ID validators and URL builders create canonical stable activity and post URLs', () => {
  assert.equal(isValidActivityId(UUID_A), true);
  assert.equal(isValidActivityId('demo-act-oslo-walk'), true);
  assert.equal(isValidActivityId('../bad'), false);
  assert.equal(isValidPostId(UUID_P), true);
  assert.equal(isValidPostId('demo-moment-1'), true);
  assert.equal(isValidPostId('bad'), false);

  assert.equal(buildActivityUrl(UUID_A), `${PUBLIC_APP_URL}?activity=${UUID_A}`);
  assert.equal(
    buildActivityUrl(UUID_A, { protocol: 'https:', origin: 'https://regularjohans.github.io', pathname: '/wannajoin/' }),
    `https://regularjohans.github.io/wannajoin/?activity=${UUID_A}`
  );
  assert.equal(buildPostUrl(UUID_P), `${PUBLIC_APP_URL}?post=${UUID_P}`);

  assert.equal(
    buildRouteUrl('comments', { activityId: UUID_A }, { pathname: '/wannajoin/', search: '' }),
    `/wannajoin/?activity=${UUID_A}`
  );
  assert.equal(
    buildRouteUrl('feed', { postId: UUID_P }, { pathname: '/wannajoin/', search: `?activity=${UUID_A}` }),
    `/wannajoin/?post=${UUID_P}`
  );
  assert.equal(
    buildRouteUrl('explore', {}, { pathname: '/wannajoin/', search: `?activity=${UUID_A}` }),
    '/wannajoin/'
  );
});

test('cleanOAuthQueryAndHash strips only OAuth params and preserves activity links', () => {
  assert.deepEqual(
    cleanOAuthQueryAndHash(`?activity=${UUID_A}&code=abc&state=xyz`, '#access_token=secret&type=bearer'),
    { changed: true, search: `?activity=${UUID_A}`, hash: '' }
  );
  assert.deepEqual(
    cleanOAuthQueryAndHash(`?activity=${UUID_A}`, '#section'),
    { changed: false, search: `?activity=${UUID_A}`, hash: '#section' }
  );
  assert.deepEqual(
    cleanOAuthQueryAndHash('?error=access_denied&error_description=Cancelled', ''),
    { changed: true, search: '', hash: '' }
  );
});

test('buildActivityPreviewMeta and applyDocumentMeta set activity-specific preview tags', () => {
  const meta = buildActivityPreviewMeta({
    id: UUID_A,
    title: 'Botanical Garden weekend stroll',
    activity_date: '2027-01-02',
    start_time: '12:00:00',
    end_time: '13:30:00',
    meeting_spot: 'Main gate',
    city: 'Oslo',
    max_people: 4,
    participant_count: 1,
  }, { formatFriendly: () => 'Sat, Jan 2' });

  assert.equal(meta.title, 'Botanical Garden weekend stroll — Wanna Join?');
  assert.equal(meta.ogTitle, 'Botanical Garden weekend stroll');
  assert.equal(meta.description, 'Sat, Jan 2 · 12:00–13:30 · Main gate · Oslo · 3 spots left — Wanna join?');
  assert.equal(meta.url, `${PUBLIC_APP_URL}?activity=${UUID_A}`);

  const attrs = new Map();
  const makeEl = (key) => ({ setAttribute: (k, v) => attrs.set(`${key}:${k}`, v) });
  const fakeDoc = {
    title: '',
    head: { appendChild: (el) => attrs.set('canonical:appended', el) },
    createElement: () => makeEl('canonical'),
    querySelector: (sel) => (sel.includes('canonical') ? null : makeEl(sel)),
  };
  applyDocumentMeta(meta, fakeDoc);
  assert.equal(fakeDoc.title, 'Botanical Garden weekend stroll — Wanna Join?');
  assert.equal(attrs.get('meta[property="og:title"]:content'), 'Botanical Garden weekend stroll');
  assert.equal(attrs.get('meta[property="og:description"]:content'), meta.description);
  assert.equal(attrs.get('meta[property="og:url"]:content'), meta.url);
  assert.equal(attrs.get('canonical:href'), meta.url);

  applyDocumentMeta(DEFAULT_DOCUMENT_META, fakeDoc);
  assert.equal(fakeDoc.title, 'Wanna Join?');
});
