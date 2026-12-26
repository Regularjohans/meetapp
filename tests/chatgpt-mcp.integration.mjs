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
  const generated = await client.callTool({ name: 'build_create_activity_link', arguments: { title: 'An hour walking together', category: 'Walk,Companion', city: 'Oslo', spot: 'Aker Brygge', people: 4, date: remote ? new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10) : '2027-01-10', time: '18:00' } });
  assert.notEqual(generated.isError, true);
  assert.equal(new URL(generated.structuredContent.create_url).searchParams.get('people'), '4');
  const invalid = await client.callTool({ name: 'search_activities', arguments: { city: 'Oslo', date: '2027-02-30' } });
  assert.equal(invalid.isError, true);
  console.log(JSON.stringify({ target: remote ? 'deployed' : 'local', server: client.getServerVersion(), tools: listed.tools.map(t => t.name), searchCount: result.structuredContent.activities.length, spaces: result.structuredContent.activities.map(a => a.spots_left), truncated: result.structuredContent.search_truncated, create_url: generated.structuredContent.create_url, checks: 'initialize, notification, discovery, search, link, invalid input: PASS' }, null, 2));
} finally {
  await client.close();
  if (server) await new Promise(resolve => server.close(resolve));
}
