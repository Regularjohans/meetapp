import test from 'node:test';
import assert from 'node:assert/strict';
import { MCP_TOOLS, buildCreateActivityUrl, handleMcpRequest } from '../supabase/functions/_shared/chatgpt-mcp.js';
import { parseCreateLinkParams } from '../public/js/activity-data.js';

test('MCP initialize, ping, notifications/initialized, and tools/list expose read-only tools', async () => {
  const init = await handleMcpRequest({ jsonrpc: '2.0', id: 1, method: 'initialize' });
  assert.equal(init.status, 200);
  assert.equal(init.body.result.serverInfo.name, 'wanna-join');

  const notif = await handleMcpRequest({ jsonrpc: '2.0', method: 'notifications/initialized' });
  assert.equal(notif.status, 202);
  assert.equal(notif.body, null);

  const ping = await handleMcpRequest({ jsonrpc: '2.0', id: 2, method: 'ping' });
  assert.deepEqual(ping.body.result, {});

  const list = await handleMcpRequest({ jsonrpc: '2.0', id: 3, method: 'tools/list' });
  assert.deepEqual(list.body.result.tools.map(t => t.name), ['search_activities', 'build_create_activity_link']);
  for (const tool of MCP_TOOLS) {
    assert.equal(tool.annotations.readOnlyHint, true);
    assert.equal(tool.annotations.destructiveHint, false);
  }
});

test('build_create_activity_link round-trips cleanly through parseCreateLinkParams', async () => {
  const res = await handleMcpRequest({
    jsonrpc: '2.0',
    id: 10,
    method: 'tools/call',
    params: {
      name: 'build_create_activity_link',
      arguments: {
        title: 'Sunset walk by Aker Brygge',
        category: 'Walk,Social',
        city: 'Oslo',
        spot: 'Aker Brygge pier',
        description: 'Casual 45 min stroll',
        people: 6,
        date: '2027-06-01',
        time: '19:30',
      },
    },
  });
  const url = new URL(res.body.result.structuredContent.create_url);
  assert.deepEqual(parseCreateLinkParams(url.search, '2026-12-26'), {
    prefillCategories: ['Walk', 'Social'],
    prefillTitle: 'Sunset walk by Aker Brygge',
    prefillDescription: 'Casual 45 min stroll',
    prefillCity: 'Oslo',
    prefillSpot: 'Aker Brygge pier',
    prefillMaxPeople: 6,
    prefillDate: '2027-06-01',
    prefillStart: '19:30',
  });

  const missingTitle = await handleMcpRequest({
    jsonrpc: '2.0',
    id: 11,
    method: 'tools/call',
    params: { name: 'build_create_activity_link', arguments: {} },
  });
  assert.equal(missingTitle.body.result.isError, true);
  assert.ok(buildCreateActivityUrl({ title: 'Test', people: 99 }).includes('create=1'));
  assert.equal(buildCreateActivityUrl({ title: 'Test', people: 99 }).includes('people='), false);
});

test('search_activities filters by city/query/date, strips PII/creator_id, and returns join + create URLs', async () => {
  const sampleRows = [
    {
      id: 'act-1', creator_id: 'secret-user-id', creator_email: 'private@example.com',
      title: 'Evening sauna in Oslo', description: 'Relax by the fjord',
      category: 'Sauna', categories: ['Sauna', 'Social'], city: 'Oslo', meeting_spot: 'SALT',
      activity_date: '2027-01-10', start_time: '18:00:00', end_time: '19:30:00',
      max_people: 6, participant_count: 2, status: 'open',
    },
    {
      id: 'act-2', creator_id: 'secret-user-2',
      title: 'Coffee in Bergen', category: 'Drink / Coffee', city: 'Bergen',
      activity_date: '2027-01-10', start_time: '12:00:00', end_time: '13:00:00',
      max_people: 4, status: 'open',
    },
  ];
  const res = await handleMcpRequest(
    {
      jsonrpc: '2.0',
      id: 20,
      method: 'tools/call',
      params: { name: 'search_activities', arguments: { city: 'Oslo', query: 'sauna', date: '2027-01-10', limit: 5 } },
    },
    { todayISO: '2026-12-26', fetchPublicActivities: async () => sampleRows }
  );
  const { activities, create_url } = res.body.result.structuredContent;
  assert.equal(activities.length, 1);
  assert.equal(activities[0].id, 'act-1');
  assert.equal(activities[0].spots_left, 4);
  assert.equal(activities[0].creator_id, undefined);
  assert.equal(activities[0].creator_email, undefined);
  assert.ok(activities[0].join_url.includes('?activity=act-1'));
  assert.ok(create_url.includes('?create=1'));
});

test('unknown MCP method and unknown tool return standard JSON-RPC errors', async () => {
  const badMethod = await handleMcpRequest({ jsonrpc: '2.0', id: 30, method: 'resources/list' });
  assert.equal(badMethod.body.error.code, -32601);
  const badTool = await handleMcpRequest({
    jsonrpc: '2.0', id: 31, method: 'tools/call', params: { name: 'delete_everything' },
  });
  assert.equal(badTool.body.error.code, -32602);
});


const makeRow = (overrides = {}) => ({
  id: 'test-id', title: 'A relaxed plan', categories: ['Walk'], city: 'Oslo',
  activity_date: '2026-12-27', start_time: '12:00:00', end_time: '13:00:00',
  max_people: 4, participant_count: 1, status: 'open', ...overrides,
});
const search = (args = {}, dependencies = {}) => handleMcpRequest({
  jsonrpc: '2.0', id: 'search-1', method: 'tools/call',
  params: { name: 'search_activities', arguments: { city: 'Oslo', ...args } },
}, { now: new Date('2026-12-26T12:00:00Z'), fetchPublicActivities: async () => [], ...dependencies });

test('aliases reuse the PWA catalog and city matching handles accents without substring leakage', async () => {
  for (const [query, category] of [['stroll', 'Walk'], ['jogging', 'Running'], ['café', 'Drink / Coffee'], ['work out', 'Workout']]) {
    const response = await search({ query, city: 'Tromso' }, { fetchPublicActivities: async () => [makeRow({ categories: [category], city: 'Tromsø' }), makeRow({ city: 'Tromsopolis' })] });
    assert.equal(response.body.result.structuredContent.activities.length, 1, query);
  }
});

test('same-day started, past, invalid-date, closed and full activities are excluded', async () => {
  const rows = [
    makeRow({ id: 'started', activity_date: '2026-12-26', start_time: '12:59:00' }),
    makeRow({ id: 'past', activity_date: '2026-12-25' }),
    makeRow({ id: 'bad-date', activity_date: '2026-02-30' }),
    makeRow({ id: 'closed', status: 'completed' }),
    makeRow({ id: 'full', participant_count: 4 }),
    makeRow({ id: 'active', status: 'active', activity_date: '2026-12-26', start_time: '14:00:00' }),
    makeRow({ id: 'unknown', participant_count: null }),
  ];
  const response = await search({}, { fetchPublicActivities: async () => rows });
  const activities = response.body.result.structuredContent.activities;
  assert.deepEqual(activities.map(row => row.id), ['active', 'unknown']);
  assert.equal(activities[1].spots_left, null);
});

test('Oslo tomorrow/today use the local calendar at midnight and daylight saving boundaries', async () => {
  for (const [instant, expectedDay, time] of [
    ['2026-12-26T23:30:00Z', '2026-12-27', '01:00:00'],
    ['2027-03-28T01:30:00Z', '2027-03-28', '04:00:00'],
  ]) {
    let captured;
    const response = await search({ date: 'today' }, { now: new Date(instant), fetchPublicActivities: async criteria => { captured = criteria; return [makeRow({ activity_date: expectedDay, start_time: time })]; } });
    assert.equal(captured.date, expectedDay);
    assert.equal(response.body.result.structuredContent.activities.length, 1);
  }
  let captured;
  await search({ date: 'tomorrow' }, { now: new Date('2026-12-31T23:30:00Z'), fetchPublicActivities: async criteria => { captured = criteria; return []; } });
  assert.equal(captured.date, '2027-01-02');
});

test('invalid arguments fail without querying the database', async () => {
  let calls = 0;
  for (const args of [{ city: '' }, { city: 12 }, { query: 'x'.repeat(121) }, { date: '2026-02-30' }, { date: '2020-01-01' }, { limit: 1.5 }, { limit: 11 }, { timezone: 'Not/AZone' }, { unknown: true }, { query: 'walk\u0000' }]) {
    const response = await search(args, { fetchPublicActivities: async () => { calls++; return []; } });
    assert.equal(response.body.result.isError, true, JSON.stringify(args));
  }
  assert.equal(calls, 0);
});

test('database errors preserve request ID and cannot masquerade as empty results', async () => {
  const response = await search({}, { fetchPublicActivities: async () => { throw new Error('secret backend detail'); } });
  assert.equal(response.body.id, 'search-1');
  assert.equal(response.body.result.isError, true);
  assert.equal(JSON.stringify(response).includes('secret backend'), false);
  assert.equal(response.body.result.structuredContent, undefined);
});

test('public result allowlist excludes identity, coordinates and descriptions; text includes the actual results', async () => {
  const response = await search({}, { fetchPublicActivities: async () => [makeRow({ creator_id: 'secret', creator_email: 'secret@example.com', participants: [{ user_id: 'secret' }], meeting_lat: 1, description: 'private-marker' })] });
  const result = response.body.result;
  assert.deepEqual(JSON.parse(result.content[0].text), result.structuredContent);
  assert.deepEqual(Object.keys(result.structuredContent.activities[0]).sort(), ['id', 'title', 'categories', 'city', 'meeting_spot', 'activity_date', 'start_time', 'end_time', 'spots_left', 'join_url'].sort());
  assert.equal(JSON.stringify(result).includes('private-marker'), false);
  assert.equal(JSON.stringify(result).includes('secret'), false);
});

test('scan truncation is explicit, with no false definitive empty claim', async () => {
  const result = (await search({}, { fetchPublicActivities: async () => ({ rows: [], truncated: true }) })).body.result.structuredContent;
  assert.equal(result.search_truncated, true);
  assert.match(result.summary, /narrow the date/);
});

test('tool notifications never execute a query and unsupported protocol versions negotiate a supported version', async () => {
  let calls = 0;
  const response = await handleMcpRequest({ jsonrpc: '2.0', method: 'tools/call', params: { name: 'search_activities', arguments: { city: 'Oslo' } } }, { fetchPublicActivities: async () => { calls++; return []; } });
  assert.equal(response.status, 202);
  assert.equal(calls, 0);
  for (const version of ['2025-06-18', '2025-11-25', '1900-01-01']) {
    const result = await handleMcpRequest({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: version } });
    assert.equal(result.body.result.protocolVersion, version === '1900-01-01' ? '2025-11-25' : version);
  }
});

import { createPublicActivityReader, PAGE_SIZE, MAX_SCAN_ROWS } from '../supabase/functions/_shared/chatgpt-mcp-data.js';
function fakeDatabase(pages, counts, failTable) {
  const calls = [];
  return { calls, from(table) {
    const call = { table }; calls.push(call);
    const chain = { select(columns) { call.columns = columns; return chain; },
      in(column, values) { call.in = [column, values]; return chain; },
      gte() { return chain; }, lte() { return chain; }, order() { return chain; }, eq() { return chain; },
      range(start, end) { call.range = [start, end]; return chain; },
      then(resolve) { return Promise.resolve({ data: table === 'activities' ? pages[(call.range?.[0] || 0) / PAGE_SIZE] || [] : counts, error: table === failTable ? new Error('failed') : null }).then(resolve); },
    }; return chain;
  } };
}
const criteria = { city: 'Oslo', query: 'stroll', todayISO: '2026-12-26', nowTime: '13:00:00', limit: 5 };

test('database reader finds matches beyond the first 50/100 and only reads public aggregate counts', async () => {
  const db = fakeDatabase([Array.from({ length: PAGE_SIZE }, (_, i) => makeRow({ id: `other-${i}`, categories: ['Sauna'] })), [makeRow({ id: 'wanted' }), makeRow({ id: 'full' })]], [{ activity_id: 'wanted', participant_count: 2 }, { activity_id: 'full', participant_count: 4 }]);
  const result = await createPublicActivityReader(db)(criteria);
  assert.deepEqual(result.rows.map(row => row.id), ['wanted']);
  assert.equal(result.rows[0].participant_count, 2);
  assert.equal(result.truncated, false);
  assert.deepEqual(db.calls.map(call => call.table), ['activities', 'activities', 'activity_participant_counts']);
  assert.deepEqual(db.calls[1].range, [100, 199]);
  assert.equal(db.calls.some(call => /creator_id|user_id|participants/.test(call.columns)), false);
});

test('bounded database scan reports truncation and aggregate failures propagate', async () => {
  const page = Array.from({ length: PAGE_SIZE }, () => makeRow({ categories: ['Sauna'] }));
  const db = fakeDatabase(Array(MAX_SCAN_ROWS / PAGE_SIZE).fill(page), []);
  const result = await createPublicActivityReader(db)(criteria);
  assert.equal(result.truncated, true);
  assert.equal(db.calls.length, MAX_SCAN_ROWS / PAGE_SIZE);
  await assert.rejects(createPublicActivityReader(fakeDatabase([[makeRow()]], [], 'activity_participant_counts'))(criteria));
});

import { createMcpHttpHandler, MAX_REQUEST_BYTES } from '../supabase/functions/_shared/chatgpt-mcp-http.js';
const rpcHeaders = { 'content-type': 'application/json', accept: 'application/json, text/event-stream' };
const httpRequest = (body, headers = {}, method = 'POST') => new Request('https://test.example/mcp', { method, headers: { ...rpcHeaders, ...headers }, ...(method === 'POST' ? { body: typeof body === 'string' ? body : JSON.stringify(body) } : {}) });

test('HTTP handshake, discovery and search return usable JSON-RPC with no SSE requirement', async () => {
  const handler = createMcpHttpHandler({ now: new Date('2026-12-26T12:00:00Z'), fetchPublicActivities: async () => [makeRow()] });
  for (const [id, method, params] of [[1, 'initialize', { protocolVersion: '2025-06-18' }], [2, 'tools/list', {}], [3, 'tools/call', { name: 'search_activities', arguments: { city: 'Oslo' } }]]) {
    const response = await handler(httpRequest({ jsonrpc: '2.0', id, method, params }));
    assert.equal(response.status, 200);
    assert.equal((await response.json()).id, id);
  }
  const notification = await handler(httpRequest({ jsonrpc: '2.0', method: 'notifications/initialized' }));
  assert.equal(notification.status, 202);
  assert.equal(await notification.text(), '');
  assert.equal((await handler(httpRequest(null, {}, 'GET'))).status, 405);
});

test('HTTP rejects malformed JSON, untrusted origins, large bodies, unsupported versions and invalid envelopes', async () => {
  const handler = createMcpHttpHandler();
  const ping = { jsonrpc: '2.0', id: 7, method: 'ping' };
  for (const [body, headers, status, code] of [
    ['{', {}, 400, -32700],
    [ping, { origin: 'https://evil.example' }, 403, -32000],
    [' '.repeat(MAX_REQUEST_BYTES + 1), {}, 413, -32600],
    [ping, { 'mcp-protocol-version': '1900-01-01' }, 400, -32600],
    [[ping], {}, 400, -32600],
    [{ ...ping, id: null }, {}, 400, -32600],
    [ping, { 'content-type': 'text/plain' }, 415, -32600],
    [ping, { accept: 'text/html' }, 406, -32600],
  ]) {
    const response = await handler(httpRequest(body, headers));
    assert.equal(response.status, status);
    assert.equal((await response.json()).error.code, code);
  }
  const accepted = await handler(httpRequest(ping, { origin: 'https://chatgpt.com' }));
  assert.equal(accepted.headers.get('access-control-allow-origin'), 'https://chatgpt.com');
});

test('create links reject past dates/times and late slots the PWA cannot prefill validly', async () => {
  const call = args => handleMcpRequest({ jsonrpc: '2.0', id: 10, method: 'tools/call', params: { name: 'build_create_activity_link', arguments: { title: 'Walk', ...args } } }, { now: new Date('2026-12-26T12:00:00Z') });
  for (const args of [{ date: '2026-12-25' }, { time: '12:00' }, { date: '2027-01-01', time: '23:59' }, { people: '4' }, { category: 'Walk,#tag' }, { category: 'Walk\u0000' }]) {
    assert.equal((await call(args)).body.result.isError, true);
  }
  const response = await call({ time: '18:00' });
  const url = new URL(response.body.result.structuredContent.create_url);
  assert.equal(url.searchParams.get('date'), '2026-12-26');
  assert.equal(url.searchParams.get('time'), '18:00');
});

import { MCP_SEARCH_ALIASES } from '../supabase/functions/_shared/chatgpt-mcp-vocabulary.js';
import { CATEGORIES } from '../public/js/constants.js';

test('editable MCP vocabulary maps every phrase to an existing category without changing the PWA catalog', async () => {
  for (const [category, aliases] of Object.entries(MCP_SEARCH_ALIASES)) {
    assert.ok(CATEGORIES.includes(category), `Unknown app category: ${category}`);
    assert.ok(Array.isArray(aliases) && aliases.length, `Add phrases for ${category}`);
    for (const phrase of aliases) {
      assert.equal(typeof phrase, 'string');
      assert.ok(phrase.trim() && phrase.length <= 120, `Invalid phrase for ${category}`);
      const response = await search({ query: phrase.toUpperCase() }, { fetchPublicActivities: async () => [makeRow({ categories: [category] })] });
      assert.equal(response.body.result.structuredContent.activities.length, 1, `${phrase} → ${category}`);
    }
  }
});

test('weekend date filter spans upcoming Saturday and Sunday (and Sunday-only on Sunday)', async () => {
  const rows = [
    makeRow({ id: 'fri', activity_date: '2026-12-25', start_time: '18:00:00' }),
    makeRow({ id: 'sat', activity_date: '2026-12-26', start_time: '14:00:00' }),
    makeRow({ id: 'sun', activity_date: '2026-12-27', start_time: '15:00:00' }),
    makeRow({ id: 'mon', activity_date: '2026-12-28', start_time: '10:00:00' }),
  ];

  let wedCaptured;
  const wed = await search(
    { date: 'weekend' },
    { now: new Date('2026-12-23T12:00:00Z'), fetchPublicActivities: async c => { wedCaptured = c; return rows; } }
  );
  assert.equal(wedCaptured.dateFrom, '2026-12-26');
  assert.equal(wedCaptured.dateTo, '2026-12-27');
  assert.deepEqual(wed.body.result.structuredContent.activities.map(r => r.id), ['sat', 'sun']);

  let satCaptured;
  await search(
    { date: 'this weekend' },
    { now: new Date('2026-12-26T12:00:00Z'), fetchPublicActivities: async c => { satCaptured = c; return rows; } }
  );
  assert.equal(satCaptured.dateFrom, '2026-12-26');
  assert.equal(satCaptured.dateTo, '2026-12-27');

  let sunCaptured;
  const sun = await search(
    { date: 'weekend' },
    { now: new Date('2026-12-27T12:00:00Z'), fetchPublicActivities: async c => { sunCaptured = c; return rows; } }
  );
  assert.equal(sunCaptured.dateFrom, '2026-12-27');
  assert.equal(sunCaptured.dateTo, '2026-12-27');
  assert.deepEqual(sun.body.result.structuredContent.activities.map(r => r.id), ['sun']);
});

test('search_activities returns nearby_alternatives when a keyword query has no exact matches', async () => {
  const rows = [
    makeRow({ id: 'walk-1', title: 'Fjord walk', categories: ['Walk'], activity_date: '2026-12-27', start_time: '12:00:00' }),
    makeRow({ id: 'sauna-1', title: 'Harbor sauna', categories: ['Sauna'], activity_date: '2026-12-27', start_time: '15:00:00' }),
  ];

  const miss = await search({ query: 'padel' }, { fetchPublicActivities: async () => rows });
  const missContent = miss.body.result.structuredContent;
  assert.deepEqual(missContent.activities, []);
  assert.deepEqual(missContent.nearby_alternatives.map(r => r.id), ['walk-1', 'sauna-1']);
  assert.match(missContent.summary, /alternatives/i);
  assert.match(missContent.create_url, /Padel/i);

  const hit = await search({ query: 'sauna' }, { fetchPublicActivities: async () => rows });
  assert.equal(hit.body.result.structuredContent.activities.length, 1);
  assert.equal(hit.body.result.structuredContent.nearby_alternatives, undefined);

  const trunc = await search({ query: 'padel' }, { fetchPublicActivities: async () => ({ rows: [], truncated: true }) });
  assert.equal(trunc.body.result.structuredContent.nearby_alternatives, undefined);
});

test('week, next week, month, and next month date filters span exact local ranges (including year rollover)', async () => {
  const now = new Date('2026-12-26T12:00:00Z'); // Saturday in Oslo (13:00 local)
  const rows = [
    makeRow({ id: 'sat', activity_date: '2026-12-26', start_time: '15:00:00' }),
    makeRow({ id: 'mon', activity_date: '2026-12-28', start_time: '10:00:00' }),
    makeRow({ id: 'dec31', activity_date: '2026-12-31', start_time: '18:00:00' }),
    makeRow({ id: 'jan1', activity_date: '2027-01-01', start_time: '12:00:00' }),
    makeRow({ id: 'jan3', activity_date: '2027-01-03', start_time: '12:00:00' }),
    makeRow({ id: 'jan31', activity_date: '2027-01-31', start_time: '12:00:00' }),
    makeRow({ id: 'feb1', activity_date: '2027-02-01', start_time: '12:00:00' }),
  ];

  const run = async date => {
    let captured;
    const res = await search({ date, limit: 10 }, { now, fetchPublicActivities: async c => { captured = c; return rows; } });
    return { captured, ids: res.body.result.structuredContent.activities.map(r => r.id) };
  };

  for (const label of ['week', 'this week']) {
    const r = await run(label);
    assert.equal(r.captured.dateFrom, '2026-12-26');
    assert.equal(r.captured.dateTo, '2027-01-01');
    assert.deepEqual(r.ids, ['sat', 'mon', 'dec31', 'jan1']);
  }

  const nextWeek = await run('next week');
  assert.equal(nextWeek.captured.dateFrom, '2026-12-28');
  assert.equal(nextWeek.captured.dateTo, '2027-01-03');
  assert.deepEqual(nextWeek.ids, ['mon', 'dec31', 'jan1', 'jan3']);

  for (const label of ['month', 'this month']) {
    const r = await run(label);
    assert.equal(r.captured.dateFrom, '2026-12-26');
    assert.equal(r.captured.dateTo, '2026-12-31');
    assert.deepEqual(r.ids, ['sat', 'mon', 'dec31']);
  }

  const nextMonth = await run('next month');
  assert.equal(nextMonth.captured.dateFrom, '2027-01-01');
  assert.equal(nextMonth.captured.dateTo, '2027-01-31');
  assert.deepEqual(nextMonth.ids, ['jan1', 'jan3', 'jan31']);
});
