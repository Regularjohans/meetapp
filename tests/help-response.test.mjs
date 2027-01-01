import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as constants from '../public/js/constants.js';
import * as order from '../public/js/activity-order.js';
import * as categories from '../public/js/categories.js';
import * as intent from '../public/js/activity-intent.js';
import { renderActivityConversationLink } from '../public/js/ui/activity-actions.js';

// Execute the actual render functions with isolated DOM/store ports. No browser,
// account, notification dispatch or network is involved in these fixtures.
const commentsSource = await readFile(new URL('../public/js/ui/comments.js', import.meta.url), 'utf8');
const detailSource = commentsSource.slice(commentsSource.indexOf('  function renderActivity() {'), commentsSource.indexOf('  async function markUpdatesRead() {'));
const activeSource = await readFile(new URL('../public/js/ui/active.js', import.meta.url), 'utf8');
const cardsSource = activeSource.slice(activeSource.indexOf('function meetupCard('));
const noop = () => {};
const common = {
  ...constants, ...order, ...categories, ...intent,
  getAreaFilter: () => ({}), userDistanceKm: () => null, formatDistanceKm: () => '',
  renderAvatar: name => `<i>${constants.escapeHtml(name)}</i>`,
  renderOpenInMapsLink: () => '', renderAddToCalendarButton: () => '',
  renderActivityOwnerActions: () => '', SHARE_ICON: '', MORE_ICON: '',
  renderActivityConversationLink,
};
function compile(source, returned, ports) {
  return new Function(...Object.keys(ports), `${source}\nreturn ${returned};`)(...Object.values(ports));
}
function sample({ help = true, joined = false, host = false, unlimited = false } = {}) {
  const requester = { user_id: 'requester', display_name: 'Alex', status: 'joined' };
  const helper = { user_id: 'helper', display_name: 'Sam', status: 'joined' };
  return {
    id: 'fixture', creator_id: requester.user_id, host_name: requester.display_name,
    title: 'A hand with the garden', description: 'Bring gloves.', city: 'Oslo',
    meeting_spot: 'Park entrance', activity_date: '2099-01-02', start_time: '12:00', end_time: '13:00',
    status: 'open', categories: ['Gardening', ...(help ? [intent.HELP_REQUEST_TAG] : [])],
    max_people: unlimited ? order.UNLIMITED_GROUP_SIZE : 3,
    participant_count: joined ? 2 : 1,
    participants: joined ? [requester, helper] : [requester],
    my_participation: host ? requester : joined ? helper : null,
  };
}
function detailFixture(activity, user = { id: 'helper' }) {
  const calls = [], elements = new Map(), modalElements = new Map();
  let markup = '', modal = '', render;
  const node = () => ({ dataset: {}, disabled: false, focus: noop, scrollIntoView: noop, setAttribute: noop });
  const planTitle = node();
  const card = { ...node(), get innerHTML() { return markup; }, set innerHTML(value) { markup = value; elements.clear(); } };
  const container = {
    querySelector(selector) {
      if (selector === '#comments-activity') return card;
      if (!selector.startsWith('#')) return null;
      const id = selector.slice(1);
      if (id !== 'comment-body' && !markup.includes(`id="${id}"`)) return null;
      if (!elements.has(id)) elements.set(id, node());
      return elements.get(id);
    },
    querySelectorAll: () => [],
  };
  const document = { getElementById(id) {
    if (!modal.includes(`id="${id}"`)) return null;
    if (!modalElements.has(id)) modalElements.set(id, node());
    return modalElements.get(id);
  } };
  const ctx = {
    showToast: message => calls.push(['toast', message]),
    showModal: html => { modal = html; modalElements.clear(); },
    closeModal: () => { modal = ''; }, onJoined: () => calls.push(['onJoined']), navigate: noop,
  };
  const store = {
    async joinActivity(id) {
      calls.push(['join', id]); activity.my_participation = { user_id: 'helper', status: 'joined' };
      activity.participants.push({ ...activity.my_participation, display_name: 'Sam' }); activity.participant_count++;
    },
    async leaveActivity(id) {
      calls.push(['leave', id]); activity.my_participation = null;
      activity.participants = activity.participants.filter(p => p.user_id !== 'helper'); activity.participant_count--;
    },
  };
  render = compile(detailSource, 'renderActivity', {
    ...common, activity, user, container, document, ctx, store, planTitle, current: () => true,
    joined: () => Boolean(activity.my_participation), muted: false, returnTab: 'explore', activityId: activity.id,
    window: { location: {} }, applyDocumentMeta: noop, buildActivityPreviewMeta: () => ({}), buildActivityUrl: () => '',
    renderActivityLike: () => '', bindActivityLike: noop, bindAddToCalendarButtons: noop, bindActivityOwnerActions: noop,
    markUpdatesRead: noop, markEngagementRead: noop, markDiscoveryRead: noop,
    signIn: () => calls.push(['signin']), refreshActivity: async () => render(), openModerationModal: noop,
  });
  render();
  return { activity, calls, render, button: id => container.querySelector(`#${id}`), modalButton: id => document.getElementById(id), html: () => markup, modal: () => modal };
}
const cards = compile(cardsSource, '({ meetupCard, historyCard })', { ...common, store: { isDemoMode: () => false }, errors: new Map() });

test('help detail response uses the existing join and leave operations, with requester excluded from counts', async () => {
  const f = detailFixture(sample());
  assert.match(f.html(), /Looking for help/);
  assert.match(f.html(), />0\/2 helping</);
  assert.match(f.html(), />Requester</);
  assert.match(f.html(), /id="comments-join"[^>]*>I can help</);
  assert.doesNotMatch(f.html(), /data-filter-category="Looking for help"/);
  await f.button('comments-join').onclick();
  assert.deepEqual(f.calls.filter(c => c[0] === 'join'), [['join', 'fixture']]);
  assert.ok(f.calls.some(c => c[0] === 'toast' && c[1] === 'You’re helping! Say hi in comments below.'));
  assert.match(f.html(), />1\/2 helping</);
  assert.match(f.html(), /id="comments-leave">Cancel my help</);
  f.button('comments-leave').onclick();
  assert.match(f.modal(), /Cancel your help\?/);
  assert.match(f.modal(), />Keep helping</);
  await f.modalButton('comment-leave-confirm').onclick({ currentTarget: { disabled: false } });
  assert.deepEqual(f.calls.filter(c => c[0] === 'leave'), [['leave', 'fixture']]);
  assert.match(f.html(), />0\/2 helping</);
  assert.ok(f.calls.some(c => c[1] === 'You cancelled your help.'));
});

test('the requester has its own role, no helper response or helper-cancellation control', () => {
  const f = detailFixture(sample({ host: true }), { id: 'requester' });
  assert.match(f.html(), /Your help request/);
  assert.match(f.html(), />0\/2 helping</);
  assert.equal(f.button('comments-join'), null);
  assert.equal(f.button('comments-leave'), null);
});

test('an ordinary plan keeps join copy, participant counts and cancellation copy', async () => {
  const f = detailFixture(sample({ help: false }));
  assert.match(f.html(), />1\/3 joined</);
  assert.match(f.html(), /id="comments-join"[^>]*>Join activity</);
  assert.doesNotMatch(f.html(), /Looking for help|Requester|helping/);
  await f.button('comments-join').onclick();
  assert.match(f.html(), />2\/3 joined</);
  assert.ok(f.calls.some(c => c[1] === 'You’re in! Say hi in comments below.'));
  f.button('comments-leave').onclick();
  assert.match(f.modal(), /Leave activity\?/);
  assert.match(f.modal(), />Stay</);
});

test('Meetups shows Help badges, requester role, unlimited helpers and no misleading waiting or repeat copy', () => {
  const pending = sample({ host: true });
  const pendingHtml = cards.meetupCard(pending, 'requester');
  assert.match(pendingHtml, /Looking for help/);
  assert.match(pendingHtml, /Waiting for help/);
  assert.match(pendingHtml, />0\/2 helping</);
  assert.match(pendingHtml, />Requester</);
  assert.match(pendingHtml, />Cancel request</);
  const joined = sample({ joined: true, unlimited: true });
  const joinedHtml = cards.meetupCard(joined, 'helper');
  assert.match(joinedHtml, />1 helping</);
  assert.match(joinedHtml, />Cancel my help</);
  assert.match(joinedHtml, /<\/details>\s*<button[^>]*class="activity-conversation-link"/);
  assert.equal([...joinedHtml.matchAll(/data-comments="fixture"/g)].length, 1, 'the visible conversation action replaces the expanded duplicate');
  const pastHtml = cards.meetupCard(pending, 'requester', true);
  assert.match(pastHtml, /Ended · No helpers joined/);
  assert.match(pastHtml, /Ask again →/);
  joined.my_participation.status = 'left';
  const historyHtml = cards.historyCard(joined, 'helper', false, null, false);
  assert.match(historyHtml, /Help cancelled/);
  assert.match(historyHtml, /Looking for help/);
});

test('Meetups leaves an unflagged pet-care plan as an ordinary activity', () => {
  const a = sample({ help: false, joined: true });
  a.categories = ['Pet sitting', 'Help'];
  const html = cards.meetupCard(a, 'helper');
  assert.match(html, />2\/3 joined</);
  assert.match(html, />Host</);
  assert.match(html, />Leave meetup</);
  assert.doesNotMatch(html, /Looking for help|Requester|Cancel my help/);
});
