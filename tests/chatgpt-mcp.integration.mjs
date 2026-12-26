import assert from 'node:assert/strict';
import { createServer } from 'node:http';
// Use MCP_SDK_ROOT to point to an external @modelcontextprotocol/sdk installation.
const sdkRoot = process.env.MCP_SDK_ROOT;
const { Client } = await import(sdkRoot ? `${sdkRoot}/dist/esm/client/index.js` : '@modelcontextprotocol/sdk/client/index.js');
const { StreamableHTTPClientTransport } = await import(sdkRoot ? `${sdkRoot}/dist/esm/client/streamableHttp.js` : '@modelcontextprotocol/sdk/client/streamableHttp.js');
import { createMcpHttpHandler } from '../supabase/functions/_shared/chatgpt-mcp-http.js';

const remote = process.argv[2];
let server;
let url = remote;
if (!remote) {
  const handler = createMcpHttpHandler({ now: new Date('2026-12-26T12:00:00Z'), fetchPublicActivities: async () => [{
    id: '98767000-0000-4000-8000-000000000002', title: 'Fixture walk', categories: ['Walk'], city: 'Oslo',
    status: 'open', activity_date: '2026-12-27', start_time: '10:00:00', end_time: '11:00:00', max_people: 4, participant_count: 2,
  }] });
  server = createServer(async (req, res) => {
    const chunks = []; for await (const chunk of req) chunks.push(chunk);
    const response = await handler(new Request(`http://127.0.0.1${req.url}`, { method: req.method, headers: req.headers, ...(['GET', 'HEAD'].includes(req.method) ? {} : { body: Buffer.concat(chunks) }) }));
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  url = `http://127.0.0.1:${server.address().port}/mcp`;
}
const client = new Client({ name: 'wanna-join-private-validation', version: '1.0.0' });
try {
  await client.connect(new StreamableHTTPClientTransport(new URL(url)));
  const listed = await client.listTools();
  assert.deepEqual(listed.tools.map(tool => tool.name), ['search_activities', 'build_create_activity_link']);
  const result = await client.callTool({ name: 'search_activities', arguments: { city: 'Oslo', query: 'stroll', limit: 5 } });
  assert.notEqual(result.isError, true, JSON.stringify(result));
  assert.ok(Array.isArray(result.structuredContent.activities));
  assert.deepEqual(JSON.parse(result.content[0].text), result.structuredContent);
  const searchTool = listed.tools.find(tool => tool.name === 'search_activities');
  assert.equal(searchTool.inputSchema.properties.date.maxLength, 12);
  for (const label of ['weekend', 'week', 'next week', 'month', 'next month']) {
    assert.ok(searchTool.inputSchema.properties.date.description.includes(label), `Missing date hint: ${label}`);
  }
  assert.match(searchTool.description, /traveling solo/);
  const readSearch = async args => {
    const response = await client.callTool({ name: 'search_activities', arguments: { city: 'Oslo', limit: 10, ...args } });
    assert.notEqual(response.isError, true, JSON.stringify(response));
    assert.deepEqual(JSON.parse(response.content[0].text), response.structuredContent);
    return response.structuredContent;
  };
  const weekend = await readSearch({ date: 'weekend' });
  const thisWeekend = await readSearch({ date: 'this weekend' });
  const today = new Date(`${weekend.local_today}T12:00:00Z`);
  const dow = today.getUTCDay();
  const day = offset => new Date(today.getTime() + offset * 86400000).toISOString().slice(0, 10);
  const first = day(dow === 0 || dow === 6 ? 0 : 6 - dow);
  const last = day(dow === 0 ? 0 : 7 - dow);
  for (const response of [weekend, thisWeekend]) {
    assert.equal(response.search_truncated, false);
    assert.equal(new URL(response.create_url).searchParams.get('date'), first);
    for (const activity of response.activities) {
      assert.ok(activity.activity_date >= first && activity.activity_date <= last, 'Activity outside weekend');
      assert.equal(activity.city.toLowerCase(), 'oslo');
      assert.ok(activity.spots_left === null || activity.spots_left > 0);
    }
  }
  assert.deepEqual(weekend.activities.map(a => a.id), thisWeekend.activities.map(a => a.id));
  const miss = await readSearch({ query: 'mcp-no-match-b6b3efa', date: 'weekend' });
  assert.equal(miss.activities.length, 0);
  assert.equal(miss.search_truncated, false);
  if (weekend.activities.length) {
    assert.ok(miss.nearby_alternatives?.length > 0, 'Missing alternatives despite available weekend activities');
    assert.match(miss.summary, /alternatives/i);
    for (const activity of miss.nearby_alternatives) {
      assert.ok(activity.activity_date >= first && activity.activity_date <= last);
      assert.equal(activity.city.toLowerCase(), 'oslo');
      assert.ok(activity.spots_left === null || activity.spots_left > 0);
      assert.equal(activity.creator_id, undefined);
    }
  }
  const year = today.getUTCFullYear(), month = today.getUTCMonth();
  const iso = date => date.toISOString().slice(0, 10);
  const daysToMonday = dow === 0 ? 1 : 8 - dow;
  const expectedRanges = {
    week: [day(0), day(6)],
    'this week': [day(0), day(6)],
    'next week': [day(daysToMonday), day(daysToMonday + 6)],
    month: [day(0), iso(new Date(Date.UTC(year, month + 1, 0)))],
    'this month': [day(0), iso(new Date(Date.UTC(year, month + 1, 0)))],
    'next month': [iso(new Date(Date.UTC(year, month + 1, 1))), iso(new Date(Date.UTC(year, month + 2, 0)))],
  };
  const dateRanges = {};
  const rangeIds = {};
  for (const [label, [from, through]] of Object.entries(expectedRanges)) {
    const response = await readSearch({ date: label });
    assert.equal(response.search_truncated, false, label);
    assert.equal(new URL(response.create_url).searchParams.get('date'), from, `${label}: draft date`);
    for (const activity of response.activities) {
      assert.ok(activity.activity_date >= from && activity.activity_date <= through, `${label}: activity outside range`);
      assert.equal(activity.city.toLowerCase(), 'oslo');
      assert.ok(activity.spots_left === null || activity.spots_left > 0);
    }
    rangeIds[label] = response.activities.map(a => a.id);
    dateRanges[label] = { from, through, count: response.activities.length };
  }
  assert.deepEqual(rangeIds.week, rangeIds['this week']);
  assert.deepEqual(rangeIds.month, rangeIds['this month']);
  const generated = await client.callTool({ name: 'build_create_activity_link', arguments: { title: 'An hour walking together', category: 'Walk,Companion', city: 'Oslo', spot: 'Aker Brygge', people: 4, date: remote ? new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10) : '2027-01-10', time: '18:00' } });
  assert.notEqual(generated.isError, true);
  assert.equal(new URL(generated.structuredContent.create_url).searchParams.get('people'), '4');
  const invalid = await client.callTool({ name: 'search_activities', arguments: { city: 'Oslo', date: '2027-02-30' } });
  assert.equal(invalid.isError, true);
  console.log(JSON.stringify({ target: remote ? 'deployed' : 'local', server: client.getServerVersion(), tools: listed.tools.map(t => t.name), searchCount: result.structuredContent.activities.length, spaces: result.structuredContent.activities.map(a => a.spots_left), truncated: result.structuredContent.search_truncated, create_url: generated.structuredContent.create_url, weekendRange: [first, last], weekendCount: weekend.activities.length, nearbyAlternativesCount: miss.nearby_alternatives?.length || 0, dateRanges, checks: 'initialize, notification, updated metadata, search, weekend, week/next week, month/next month, aliases, alternatives, link, invalid input: PASS' }, null, 2));
} finally {
  await client.close();
  if (server) await new Promise(resolve => server.close(resolve));
}
