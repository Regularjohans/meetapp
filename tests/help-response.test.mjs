import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as constants from '../public/js/constants.js';
import * as order from '../public/js/activity-order.js';
import * as categories from '../public/js/categories.js';
import * as intent from '../public/js/activity-intent.js';
import * as cancellation from '../public/js/activity-cancellation.js';
import { buildCalendarModel, calendarEntrySchedule, formatCalendarDate } from '../public/js/calendar-view.js';
import { renderActivityConversationLink, renderActivityCommentPanel, renderActivityOwnerActions, renderAddToCalendarButton, renderMeetingPlaceLink } from '../public/js/ui/activity-actions.js';
import { getLikeHeartColor, renderHeartSvg } from '../public/js/ui/activity-likes.js';

// Execute the actual render functions with isolated DOM/store ports. No browser,
// account, notification dispatch or network is involved in these fixtures.
const commentsSource = await readFile(new URL('../public/js/ui/comments.js', import.meta.url), 'utf8');
const detailSource = commentsSource.slice(commentsSource.indexOf('  function renderActivity() {'), commentsSource.indexOf('  async function markUpdatesRead() {'));
const activeSource = await readFile(new URL('../public/js/ui/active.js', import.meta.url), 'utf8');
const cardsSource = activeSource.slice(activeSource.indexOf('function meetupCard('));
const noop = () => {};
const common = {
  ...constants, ...order, ...categories, ...intent, ...cancellation,
  getAreaFilter: () => ({}), userDistanceKm: () => null, formatDistanceKm: () => '',
  renderAvatar: name => `<i>${constants.escapeHtml(name)}</i>`,
  renderOpenInMapsLink: () => '', SHARE_ICON: '', MORE_ICON: '',
  renderActivityConversationLink, renderActivityCommentPanel, renderActivityOwnerActions, renderAddToCalendarButton, renderMeetingPlaceLink,
  getLikeHeartColor, renderHeartSvg,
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
    ...common, activity, user, container, document, ctx, store, planTitle, inline: false, current: () => true,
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
  assert.equal([...pendingHtml.matchAll(/data-delete-activity="fixture"/g)].length, 1, 'the host has one cancellation action');
  const joined = sample({ joined: true, unlimited: true });
  const joinedHtml = cards.meetupCard(joined, 'helper');
  assert.match(joinedHtml, />1 helping</);
  assert.match(joinedHtml, />Cancel my help</);
  assertInlineConversation(joinedHtml);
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

function assertInlineConversation(html) {
  const toggles = [...html.matchAll(/<button\b[^>]*data-inline-comments="[^"]+"[^>]*>[\s\S]*?<\/button>/g)];
  assert.equal(toggles.length, 1, 'each card has one compact Comments toggle');
  const toggle = toggles[0][0];
  assert.match(toggle, /aria-expanded="false"/);
  const controlledId = toggle.match(/aria-controls="([^"]+)"/)?.[1];
  assert.ok(controlledId, 'Comments identifies the panel it expands');
  const panel = [...html.matchAll(/<(?:section|div)\b[^>]*>/g)].find(match => match[0].includes(`id="${controlledId}"`));
  assert.ok(panel, 'the controlled panel exists in the same card');
  assert.match(panel[0], /\bhidden(?:[\s>]|=)/);
  assert.ok(panel.index > html.lastIndexOf('</details>'), 'comments expand below the activity details');
  assert.ok(html.match(/<summary\b[^>]*>[\s\S]*?<\/summary>/)?.[0].includes(toggle), 'Comments stays available in the collapsed summary');
  assert.doesNotMatch(html, /Plan together here|data-meetup-conversation-slot/);
}

test('compact comment controls identify a hidden same-card panel and preserve escaped labels', () => {
  const a = { ...sample({ joined: true }), id: 'plan" & <one>', title: 'Sam’s <run> & "tea"', comment_count: 4 };
  const toggle = renderActivityConversationLink(a);
  const panel = renderActivityCommentPanel(a);
  const controls = toggle.match(/aria-controls="([^"]+)"/)?.[1];
  assert.ok(controls);
  assert.ok(panel.includes(`id="${controls}"`));
  assert.match(toggle, /aria-expanded="false"/);
  assert.match(toggle, /type="button"/);
  assert.match(panel, /\bhidden(?:[\s>]|=)/);
  assert.ok(toggle.includes(`data-inline-comments="${constants.escapeHtml(a.id)}"`));
  assert.ok(toggle.includes(constants.escapeHtml(a.title)));
  assert.ok(panel.includes(constants.escapeHtml(a.title)));
  assert.match(toggle.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' '), /Comments.*4/);
  assert.doesNotMatch(toggle + panel, /<run>|<one>|Plan together here/);
});

test('compact activity comment button uses icon plus numeric count without repeated Comments text', () => {
  const zero = renderActivityConversationLink({ id: 'a1', title: 'Park walk', comment_count: 0 }, { compact: true });
  assert.match(zero, /data-compact-comments="true"/);
  assert.match(zero, /class="activity-conversation-link is-compact"/);
  assert.match(zero, /aria-label="Comments for Park walk"/);
  assert.match(zero, /data-conversation-count>0</);
  assert.doesNotMatch(zero, />Comments</);

  const four = renderActivityConversationLink({ id: 'a2', title: 'Sauna', comment_count: 4 }, { compact: true });
  assert.match(four, /data-conversation-count>4</);
  assert.doesNotMatch(four, />Comments</);
});

test('collapsed and expanded meetup cards retain the same single inline conversation affordance', () => {
  for (const expanded of [false, true]) {
    for (const help of [false, true]) {
      assertInlineConversation(cards.meetupCard(sample({ help, joined: true }), 'helper', false, expanded));
      const cancelled = { ...sample({ help, joined: true }), status: 'ended_early', cancelled_at: '2099-01-01T10:00:00Z' };
      assertInlineConversation(cards.historyCard(cancelled, 'helper', false, null, expanded));
    }
  }
});

function optionsParts(html) {
  const menus = [...html.matchAll(/<details class="meetup-options">[\s\S]*?<\/details>/g)].map(match => match[0]);
  return { menus, outside: menus.reduce((rest, menu) => rest.replace(menu, ''), html) };
}

test('upcoming participant options group secondary actions without hiding comments, check-in or reporting', () => {
  const a = sample({ help: false, joined: true });
  const html = cards.meetupCard(a, 'helper', false, true);
  const { menus, outside } = optionsParts(html);
  assert.equal(menus.length, 1);
  for (const action of ['share-meetup', 'add-calendar', 'leave']) {
    assert.match(menus[0], new RegExp(`data-${action}="fixture"`));
    assert.equal([...html.matchAll(new RegExp(`data-${action}="fixture"`, 'g'))].length, 1);
    assert.doesNotMatch(outside, new RegExp(`data-${action}=`));
  }
  assert.match(menus[0], /aria-label="Options for A hand with the garden"/);
  assert.match(menus[0], />Leave meetup</);
  assert.doesNotMatch(menus[0], /data-(?:comments|confirm|refresh|report|block)=/);
  assert.equal([...outside.matchAll(/data-comments="fixture"/g)].length, 1);
  assertInlineConversation(html);
  for (const action of ['confirm', 'refresh', 'report']) assert.match(outside, new RegExp(`data-${action}="fixture"`));
  assert.match(outside, /data-block="requester"/);
});

test('host options contain one edit and cancellation action without a participant leave action', () => {
  for (const help of [false, true]) {
    const html = cards.meetupCard(sample({ help, joined: true, host: true }), 'requester');
    const { menus, outside } = optionsParts(html);
    assert.equal(menus.length, 1);
    for (const action of ['edit-activity', 'delete-activity']) {
      assert.match(menus[0], new RegExp(`data-${action}="fixture"`));
      assert.equal([...html.matchAll(new RegExp(`data-${action}="fixture"`, 'g'))].length, 1);
      assert.doesNotMatch(outside, new RegExp(`data-${action}=`));
    }
    assert.match(menus[0], help ? />Cancel request</ : />Cancel activity</);
    assert.doesNotMatch(html, /data-leave=/);
    assert.equal([...outside.matchAll(/data-comments="fixture"/g)].length, 1);
  }
});

test('flexible Help options preserve helper wording and omit calendar export', () => {
  const a = { ...sample({ joined: true }), start_time: '23:58:00', end_time: '23:59:00' };
  const html = cards.meetupCard(a, 'helper');
  const { menus, outside } = optionsParts(html);
  assert.equal(menus.length, 1);
  assert.match(menus[0], /data-leave="fixture">Cancel my help</);
  assert.match(menus[0], /data-share-meetup="fixture"/);
  assert.doesNotMatch(html, /data-add-calendar=|Leave meetup/);
  assert.match(outside, /Flexible time — agree on the exact time in comments/);
  assert.match(outside, /data-comments="fixture"/);
});

test('active and manageable past options keep existing end or leave actions without inappropriate invitations', () => {
  const active = { ...sample({ help: false, joined: true }), status: 'active' };
  const activeParts = optionsParts(cards.meetupCard(active, 'helper'));
  assert.equal(activeParts.menus.length, 1);
  assert.match(activeParts.menus[0], /data-end="fixture"/);
  assert.doesNotMatch(activeParts.menus[0], /data-leave=/);
  assert.doesNotMatch(activeParts.outside, /data-end=/);
  const past = cards.historyCard(sample({ help: false, joined: true }), 'helper', false, null, true);
  const pastParts = optionsParts(past);
  assert.equal(pastParts.menus.length, 1);
  assert.match(pastParts.menus[0], /data-leave="fixture"/);
  assert.doesNotMatch(past, /data-share-meetup=|data-add-calendar=/);
  assert.equal([...pastParts.outside.matchAll(/data-comments="fixture"/g)].length, 1);
});

test('completed participant and cancelled history omit empty options while preserving the conversation', () => {
  for (const status of ['completed', 'cancelled']) {
    for (const host of [false, true]) {
      const a = { ...sample({ help: false, joined: true, host }), status: status === 'cancelled' ? 'ended_early' : status };
      if (status === 'cancelled') a.cancelled_at = '2099-01-01T10:00:00Z';
      const html = cards.historyCard(a, host ? 'requester' : 'helper', false, null, true);
      const { menus, outside } = optionsParts(html);
      assert.equal(menus.length, status === 'completed' && host ? 1 : 0);
      assert.equal([...outside.matchAll(/data-comments="fixture"/g)].length, 1);
      assertInlineConversation(html);
      assert.doesNotMatch(html, /data-(?:share-meetup|add-calendar|confirm|complete|end|leave)=/);
      if (status === 'cancelled') assert.doesNotMatch(html, /data-(?:edit-activity|delete-activity)=/);
    }
  }
});

test('cancelled plan details retain comments and the host message without invitations or attendance controls', () => {
  for (const help of [false, true]) {
    for (const role of ['host', 'participant', 'visitor']) {
      const a = {
        ...sample({ help, joined: role === 'participant', host: role === 'host' }),
        status: 'ended_early', cancelled_at: '2099-01-01T10:00:00Z',
        cancellation_message: 'Sorry <everyone> & thank you.',
      };
      const f = detailFixture(a, { id: role === 'host' ? 'requester' : 'helper' });
      assert.match(f.html(), />Cancelled</);
      assert.match(f.html(), /Cancelled by the host/);
      assert.match(f.html(), /Sorry &lt;everyone&gt; &amp; thank you\./);
      assert.doesNotMatch(f.html(), /You’re going|You’re helping|Share invite|data-add-calendar|data-edit-activity|data-delete-activity/);
      for (const id of ['comments-join', 'comments-leave', 'comments-share']) assert.equal(f.button(id), null);
      assert.ok(f.button('comments-focus'), 'comments remain available');
      assert.equal(Boolean(f.button('comments-meetup')), role !== 'visitor');
      assert.equal(f.button('comment-body').placeholder, 'Add a comment…');
    }
  }
});

test('cancelled history preserves the plan and conversation with host-only Plan it again', () => {
  const a = {
    ...sample({ help: false, joined: true, host: true }),
    status: 'ended_early', cancelled_at: '2099-01-01T10:00:00Z',
    cancellation_message: 'Sorry <everyone>.',
  };
  const hostHtml = cards.historyCard(a, 'requester', true, null, true);
  assert.match(hostHtml, /data-history-meetup="fixture"/);
  assert.match(hostHtml, />Cancelled</);
  assert.match(hostHtml, /Sorry &lt;everyone&gt;\./);
  assert.match(hostHtml, /data-comments="fixture"/);
  assert.match(hostHtml, /Plan it again →/);
  assert.doesNotMatch(hostHtml, /Ended early|Share invite|Share an experience|Post experience|data-(?:add-calendar|confirm|complete|end|leave|delete-activity|edit-activity)=/);
  const participantHtml = cards.historyCard(a, 'helper', true, null, true);
  assert.match(participantHtml, /data-comments="fixture"/);
  assert.doesNotMatch(participantHtml, /data-host-again|Plan it again|Post experience/);
});

test('a cancelled calendar entry keeps its scheduled date, distinct from ordinary ended-early history', async () => {
  const a = {
    ...sample({ help: false, joined: true }),
    status: 'ended_early', cancelled_at: '2099-01-01T10:00:00Z',
  };
  const model = buildCalendarModel([a], { userId: 'helper', now: new Date('2099-01-01T12:00:00'), month: '2099-01' });
  assert.equal(model.entries.length, 1);
  assert.equal(model.entries[0].state, 'cancelled');
  assert.equal(model.entries[0].label, 'Cancelled');
  assert.equal(model.entries[0].date, '2099-01-02');
  assert.equal(model.byDate.get('2099-01-02')[0].activity.id, 'fixture');
  const calendarSource = await readFile(new URL('../public/js/ui/calendar.js', import.meta.url), 'utf8');
  const calendarCards = compile(calendarSource.slice(calendarSource.indexOf('function renderDay(')), '({ renderDay, renderAgendaEntry })', {
    ...common, calendarEntrySchedule, formatCalendarDate,
  });
  const agendaHtml = calendarCards.renderAgendaEntry(model.entries[0]);
  assert.equal([...agendaHtml.matchAll(/>Cancelled</g)].length, 1, 'the time tile already supplies the cancellation status');
  const dayHtml = calendarCards.renderDay(model.days.find(day => day.date === '2099-01-02'), '2099-01-02');
  assert.match(dayHtml, /aria-label="[^"]*Cancelled/);
  const ended = { ...a, cancelled_at: null };
  const endedHtml = cards.historyCard(ended, 'helper', false, null, true);
  assert.match(endedHtml, />Ended early</);
  assert.match(endedHtml, /Run it again →/);
  assert.doesNotMatch(endedHtml, /Cancelled by the host|>Cancelled</);
  assert.equal(buildCalendarModel([ended], { userId: 'helper' }).entries[0].state, 'ended');
});

test('the cancellation notice cannot be edited or deleted, while ordinary comments and replies still work', () => {
  const source = commentsSource.slice(commentsSource.indexOf('  function renderRows('), commentsSource.indexOf('  function mergeLatest('));
  const rows = [
    { id: 'notice', author_id: 'requester', display_name: 'Alex', body: 'Activity cancelled by the host.', created_at: '2099-01-01T10:00:00Z' },
    { id: 'ordinary', author_id: 'requester', display_name: 'Alex', body: 'We can find another day.', created_at: '2099-01-01T10:01:00Z' },
    { id: 'reply', author_id: 'helper', display_name: 'Sam', body: 'Thanks for letting us know.', created_at: '2099-01-01T10:02:00Z' },
  ];
  const activity = { ...sample({ host: true }), cancellation_comment_id: 'notice' };
  const render = userId => {
    const list = { children: [], innerHTML: '', querySelectorAll: () => [], querySelector: () => null };
    const renderRows = compile(source, 'renderRows', {
      ...common, list, rows, activity, user: { id: userId }, inline: false, current: () => true, headingEl: {},
      editing: 'notice', editDraft: 'Changed cancellation', MAX_BODY: 2000,
      HEART_ICON: '', commentTime: value => value,
    });
    renderRows();
    return list.innerHTML;
  };
  const hostHtml = render('requester');
  assert.doesNotMatch(hostHtml, /data-comment-(?:edit|delete|edit-form)="notice"/);
  assert.match(hostHtml, /data-comment-edit="ordinary"/);
  assert.match(hostHtml, /data-comment-delete="ordinary"/);
  assert.match(hostHtml, /data-comment-reply="notice"/);
  assert.match(hostHtml, /data-comment-like="notice"/);
  assert.match(hostHtml, /data-comment-report="reply"/);
  const participantHtml = render('helper');
  assert.match(participantHtml, /data-comment-report="notice"/);
  assert.match(participantHtml, /data-comment-reply="notice"/);
  assert.match(participantHtml, /data-comment-edit="reply"/);
});
