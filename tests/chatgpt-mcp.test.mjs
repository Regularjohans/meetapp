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
