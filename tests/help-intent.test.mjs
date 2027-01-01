import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { HELP_REQUEST_TAG, formatParticipationLabel, getActivityIntentLabels, isHelpRequest, supportsHelpRequest, visibleActivityCategories, withHelpRequest } from '../public/js/activity-intent.js';
import { normalizeNewActivity } from '../public/js/activity-data.js';
import { UNLIMITED_GROUP_SIZE } from '../public/js/activity-order.js';
import { DemoStore } from '../public/js/demo-store.js';
import { buildCalendarModel } from '../public/js/calendar-view.js';
import { buildActivityPreviewMeta } from '../public/js/activity-links.js';
import { buildHostAgainParams, buildShareActivityMessage } from '../public/js/ui/activity-actions.js';

const plan = { title: 'Carry a small table', description: 'A short local test.', city: 'Oslo', meeting_spot: 'Test meeting place', activity_date: '2030-01-02', start_time: '17:30', end_time: '18:00', max_people: 2, categories: ['Moving help', HELP_REQUEST_TAG] };
afterEach(() => { delete globalThis.localStorage; });

test('only explicit request intent changes participation wording', () => {
  for (const category of ['Help', 'Volunteering', 'Pet sitting', 'Moving help']) {
    assert.equal(supportsHelpRequest([category]), true);
    assert.equal(isHelpRequest({ categories: [category] }), false);
    assert.equal(getActivityIntentLabels({ categories: [category] }).join, 'Join');
  }
  assert.equal(supportsHelpRequest(['Pair', 'One on one', 'Board games']), false);
  assert.equal(isHelpRequest({ categories: ['Tech help', '  LOOKING   for HELP '] }), true);
  assert.equal(isHelpRequest({ title: 'Looking for help', categories: ['Board games'] }), false);
  assert.equal(getActivityIntentLabels(plan).join, 'I can help');
  assert.deepEqual(visibleActivityCategories(plan), ['Moving help']);
});

test('intent survives the existing serializer and toggling it preserves other categories', () => {
  const categories = withHelpRequest(['Moving help', 'Free', 'looking for help'], true);
  assert.equal(categories.filter(c => c === HELP_REQUEST_TAG).length, 1);
  const normalized = normalizeNewActivity({ ...plan, categories });
  assert.equal(isHelpRequest(normalized), true);
  assert.equal(normalized.category, 'Moving help');
  assert.equal('intent' in normalized, false);
  assert.deepEqual(withHelpRequest(normalized.categories, false), ['Moving help', 'Free']);
  assert.throws(() => normalizeNewActivity({ ...plan, intent: 'help_request' }), /Only activity details/);
});

test('request intent reserves a real category slot and never silently discards selections', () => {
  const eleven = Array.from({ length: 11 }, (_, index) => 'Custom '+index);
  assert.equal(withHelpRequest(eleven, true).length, 12);
  const twelve = [...eleven, 'Another custom'];
  assert.equal(withHelpRequest(twelve, false).length, 12);
  assert.throws(() => withHelpRequest(twelve, true), /up to 11/);
  assert.equal(twelve.length, 12);
});

test('helper counts exclude the requester and preserve unlimited and ordinary capacities', () => {
  assert.equal(formatParticipationLabel({ ...plan, participant_count: 1 }), '1 helper needed');
  assert.equal(formatParticipationLabel({ ...plan, participant_count: 2 }), '1/1 helping');
  assert.equal(formatParticipationLabel({ ...plan, max_people: 4, participant_count: 1 }), '3 helpers needed');
  assert.equal(formatParticipationLabel({ ...plan, max_people: 4, participant_count: 3 }), '2/3 helping');
  assert.equal(formatParticipationLabel({ ...plan, participant_count: 0 }, { showNeeded: false }), '0/1 helping');
  assert.equal(formatParticipationLabel({ ...plan, max_people: UNLIMITED_GROUP_SIZE, participant_count: 1 }), 'Help wanted');
  assert.equal(formatParticipationLabel({ ...plan, max_people: UNLIMITED_GROUP_SIZE, participant_count: 4 }), '3 helping');
  assert.equal(formatParticipationLabel({ ...plan, categories: ['Moving help'], participant_count: 1 }), '1/2 · 1 spot left');
});

test('request creation, edits, comments, joining, withdrawal and reload use existing participation', async () => {
  const storage = new Map();
  globalThis.localStorage = { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) };
  const store = new DemoStore(); await store.init();
  const owner = store.state.profile.id;
  const created = await store.createActivity(plan);
  let loaded = (await store.listActivities()).find(a => a.id === created.id);
  assert.equal(formatParticipationLabel(loaded), '1 helper needed');
  const copied = buildHostAgainParams(loaded);
  assert.ok(copied.prefillCategories.includes(HELP_REQUEST_TAG));
  const updated = await store.updateActivity(created.id, { description: 'One table, not heavy.' }, created.updated_at);
  assert.equal(isHelpRequest(updated), true);
  store.state.profile.id = 'test-helper'; store.state.profile.display_name = 'Test helper';
  await store.addActivityComment(created.id, 'Anything I should bring?', 'help-question');
  assert.equal(store.state.participants.filter(p => p.activity_id === created.id).length, 1);
  await store.joinActivity(created.id);
  loaded = (await store.listActivities()).find(a => a.id === created.id);
  assert.equal(formatParticipationLabel(loaded), '1/1 helping');
  assert.equal(loaded.my_participation.status, 'joined');
  assert.ok(store.state.activity_notifications.some(n => n.user_id === owner && n.kind === 'activity_joined'));
  const calendar = buildCalendarModel([loaded], { userId: 'test-helper', now: new Date('2030-01-01T12:00:00') });
  assert.equal(calendar.entries[0].label, 'You’re helping');
  await store.leaveActivity(created.id);
  loaded = (await store.listActivities()).find(a => a.id === created.id);
  assert.equal(formatParticipationLabel(loaded), '1 helper needed');
  assert.equal(buildCalendarModel([loaded], { userId: 'test-helper', now: new Date('2030-01-01T12:00:00') }).entries.some(entry => entry.state === 'upcoming'), false);
  const restored = new DemoStore(); await restored.init();
  assert.equal(isHelpRequest((await restored.listActivities()).find(a => a.id === created.id)), true);
});

test('calendar and shared invitations use request language without claiming completion', () => {
  const activity = { ...plan, id: 'request', creator_id: 'owner', status: 'open', participant_count: 1, my_participation: { role: 'host', status: 'joined' } };
  const model = buildCalendarModel([activity], { userId: 'owner', now: new Date('2030-01-01T12:00:00') });
  assert.equal(model.entries[0].label, 'Your request');
  assert.match(buildShareActivityMessage(activity), /1 helper needed[\s\S]*Can you lend a hand\?/);
  assert.match(buildActivityPreviewMeta(activity).description, /Can you lend a hand\?/);
  assert.doesNotMatch(buildShareActivityMessage(activity), /completed|Wanna join\?/);
  const shell = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
  assert.ok(shell.includes('./js/activity-intent.js'));
  assert.ok(shell.includes('./js/discovery.js'));
});
