import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRouteUrl } from '../public/js/activity-links.js';

const activityId = '5b5b96f6-a9ae-41e9-bb81-c98f6b64dc82';

test('calendar has a reloadable URL and replaces an activity destination', () => {
  assert.equal(buildRouteUrl('calendar', {}, { pathname: '/wannajoin/', search: `?activity=${activityId}&source=invite` }),
    '/wannajoin/?source=invite&view=calendar');
});

test('leaving the calendar removes its view marker without losing activity links', () => {
  assert.equal(buildRouteUrl('comments', { activityId }, { pathname: '/wannajoin/', search: '?view=calendar' }),
    `/wannajoin/?activity=${activityId}`);
  assert.equal(buildRouteUrl('explore', {}, { pathname: '/wannajoin/', search: '?view=calendar' }), '/wannajoin/');
});
