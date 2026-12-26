import { handleMcpRequest, jsonRpcError, PROTOCOL_VERSIONS } from './chatgpt-mcp.js';

export const MAX_REQUEST_BYTES = 16384;
const ALLOWED_ORIGINS = new Set(['https://chatgpt.com', 'https://chat.openai.com']);

async function readBody(req) {
  if (Number(req.headers.get('content-length')) > MAX_REQUEST_BYTES) throw new RangeError('Body too large');
  const reader = req.body?.getReader();
  if (!reader) return '';
  const chunks = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_REQUEST_BYTES) {
        await reader.cancel();
        throw new RangeError('Body too large');
      }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return new TextDecoder().decode(bytes);
}

export function createMcpHttpHandler(dependencies = {}) {
  return async req => {
    const origin = req.headers.get('origin');
    const headers = {
      'Content-Type': 'application/json', 'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'content-type, authorization, mcp-protocol-version',
      'Vary': 'Origin',
      ...(ALLOWED_ORIGINS.has(origin) ? { 'Access-Control-Allow-Origin': origin } : {}),
    };
    const respond = result => new Response(result.body === null ? null : JSON.stringify(result.body), { status: result.status, headers });
    if (origin && !ALLOWED_ORIGINS.has(origin)) return respond(jsonRpcError(null, -32000, 'Origin not allowed', 403));
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    // Stateless Streamable HTTP: no SSE stream, so GET must return 405.
    if (req.method !== 'POST') return new Response(null, { status: 405, headers: { ...headers, Allow: 'POST, OPTIONS' } });
    const version = req.headers.get('mcp-protocol-version');
    if (version && !PROTOCOL_VERSIONS.includes(version)) return respond(jsonRpcError(null, -32600, 'Unsupported MCP protocol version', 400));
    if (req.headers.get('content-type')?.toLowerCase().split(';')[0].trim() !== 'application/json') return respond(jsonRpcError(null, -32600, 'Use application/json', 415));
    const accept = req.headers.get('accept') || '';
    if (!accept.includes('application/json') || !accept.includes('text/event-stream')) return respond(jsonRpcError(null, -32600, 'Accept application/json and text/event-stream', 406));
    let payload;
    try { payload = JSON.parse(await readBody(req)); }
    catch (error) {
      return respond(error instanceof RangeError
        ? jsonRpcError(null, -32600, 'Request too large', 413)
        : jsonRpcError(null, -32700, 'Parse error', 400));
    }
    try {
      return respond(await handleMcpRequest(payload, dependencies));
    } catch {
      return respond(jsonRpcError(typeof payload?.id === 'string' || typeof payload?.id === 'number' ? payload.id : null, -32603, 'Internal server error', 500));
    }
  };
}
