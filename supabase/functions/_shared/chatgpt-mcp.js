export const APP_BASE_URL = 'https://regularjohans.github.io/wannajoin/';

export function buildActivityUrl(id) {
  return `${APP_BASE_URL}?activity=${encodeURIComponent(String(id || ''))}`;
}

export function buildCreateActivityUrl(args = {}) {
  const params = new URLSearchParams({ create: '1' });
  const title = String(args.title || '').trim().slice(0, 90);
  if (title) params.set('title', title);

  const rawCategories = Array.isArray(args.category)
    ? args.category
    : String(args.category || '').split(',');
  const categories = rawCategories
    .map(c => String(c || '').replace(/\s+/g, ' ').trim())
    .filter(c => c && c.length <= 30 && !c.includes('#'))
    .slice(0, 12);
  if (categories.length) params.set('category', categories.join(','));

  const city = String(args.city || '').trim().slice(0, 120);
  if (city) params.set('city', city);

  const spot = String(args.spot || '').trim().slice(0, 300);
  if (spot) params.set('spot', spot);

  const description = String(args.description || '').trim().slice(0, 2000);
  if (description) params.set('description', description);

  if (args.people != null && args.people !== '') {
    const people = Number(args.people);
    if (Number.isInteger(people) && people >= 2 && people <= 12) {
      params.set('people', String(people));
    }
  }

  const date = String(args.date || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    const parsed = new Date(`${date}T00:00:00Z`);
    if (Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date) {
      params.set('date', date);
    }
  }

  const time = String(args.time || '').trim();
  if (/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) params.set('time', time);

  return `${APP_BASE_URL}?${params.toString()}`;
}

export const MCP_TOOLS = [
  {
    name: 'search_activities',
    title: 'Search nearby Wanna Join activities',
    description: 'Find upcoming public spontaneous activities in Wanna Join? by city, keyword/category, or date. Always returns a create_url too so users can host their own plan if nothing fits.',
    inputSchema: {
      type: 'object',
      properties: {
        city: { type: 'string', description: 'City name, e.g. Oslo' },
        query: { type: 'string', description: 'Keyword or category, e.g. walk, coffee, sauna, rave, board games' },
        date: { type: 'string', description: 'Optional YYYY-MM-DD date filter' },
        limit: { type: 'integer', minimum: 1, maximum: 10, description: 'Max activities to return (default 5)' },
      },
      additionalProperties: false,
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  {
    name: 'build_create_activity_link',
    title: 'Build a pre-filled Create Activity link',
    description: 'Generate a direct link that opens Wanna Join? on the Create Activity screen with title, categories, city, spot, group size, date, and time pre-filled.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Short activity title (max 90 chars)' },
        category: { type: 'string', description: 'Comma-separated category tags, e.g. Walk,Social' },
        city: { type: 'string', description: 'City name, e.g. Oslo' },
        spot: { type: 'string', description: 'Optional meeting place description' },
        description: { type: 'string', description: 'Optional short description' },
        people: { type: 'integer', minimum: 2, maximum: 12, description: 'Group size including host (2–12)' },
        date: { type: 'string', description: 'Optional YYYY-MM-DD date' },
        time: { type: 'string', description: 'Optional HH:MM 24h start time' },
      },
      required: ['title'],
      additionalProperties: false,
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
];

function formatPublicActivity(row) {
  const categories = Array.isArray(row.categories) && row.categories.length
    ? row.categories
    : [row.category || 'Other'];
  const maxPeople = Number(row.max_people);
  const participantCount = row.participant_count == null ? null : Number(row.participant_count);
  const spotsLeft = Number.isFinite(maxPeople) && Number.isFinite(participantCount)
    ? Math.max(0, maxPeople - participantCount)
    : null;
  return {
    id: row.id,
    title: row.title,
    categories,
    city: row.city,
    meeting_spot: row.meeting_spot || null,
    activity_date: row.activity_date,
    start_time: String(row.start_time || '').slice(0, 5),
    end_time: String(row.end_time || '').slice(0, 5),
    spots_left: spotsLeft,
    join_url: buildActivityUrl(row.id),
  };
}

function jsonRpcResult(id, result) {
  return { status: 200, body: { jsonrpc: '2.0', id: id ?? null, result } };
}

function jsonRpcError(id, code, message) {
  return { status: 200, body: { jsonrpc: '2.0', id: id ?? null, error: { code, message } } };
}

export async function handleMcpRequest(payload, { fetchPublicActivities, todayISO } = {}) {
  if (!payload || typeof payload !== 'object' || payload.jsonrpc !== '2.0' || typeof payload.method !== 'string') {
    return jsonRpcError(payload?.id, -32600, 'Invalid JSON-RPC 2.0 request');
  }
  const { id, method, params = {} } = payload;

  if (method === 'initialize') {
    return jsonRpcResult(id, {
      protocolVersion: '2025-03-26',
      capabilities: { tools: {} },
      serverInfo: { name: 'wanna-join', version: '1.0.0' },
    });
  }
  if (method === 'notifications/initialized') {
    return { status: 202, body: null };
  }
  if (method === 'ping') {
    return jsonRpcResult(id, {});
  }
  if (method === 'tools/list') {
    return jsonRpcResult(id, { tools: MCP_TOOLS });
  }
  if (method !== 'tools/call') {
    return jsonRpcError(id, -32601, `Method not found: ${method}`);
  }

  const name = params?.name;
  const args = params?.arguments && typeof params.arguments === 'object' ? params.arguments : {};

  if (name === 'build_create_activity_link') {
    const title = String(args.title || '').trim();
    if (!title) {
      return jsonRpcResult(id, {
        isError: true,
        content: [{ type: 'text', text: 'A title is required to create an activity link.' }],
      });
    }
    const create_url = buildCreateActivityUrl(args);
    return jsonRpcResult(id, {
      content: [{ type: 'text', text: `Open Wanna Join? to review and post "${title}": ${create_url}` }],
      structuredContent: {
        title: title.slice(0, 90),
        city: args.city ? String(args.city).trim().slice(0, 120) : null,
        create_url,
      },
    });
  }

  if (name === 'search_activities') {
    const city = String(args.city || '').trim();
    const query = String(args.query || '').trim();
    const rawDate = String(args.date || '').trim();
    const date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : '';
    const limit = Math.min(10, Math.max(1, Math.trunc(Number(args.limit) || 5)));

    const rows = typeof fetchPublicActivities === 'function'
      ? await fetchPublicActivities({ city, query, date, limit, todayISO })
      : [];

    const q = query.toLowerCase();
    const c = city.toLowerCase();
    const filtered = (Array.isArray(rows) ? rows : [])
      .filter(row => row && row.status === 'open')
      .filter(row => !todayISO || !row.activity_date || row.activity_date >= todayISO)
      .filter(row => !date || row.activity_date === date)
      .filter(row => !c || String(row.city || '').toLowerCase().includes(c))
      .filter(row => {
        if (!q) return true;
        const cats = Array.isArray(row.categories) ? row.categories.join(' ') : String(row.category || '');
        const haystack = [row.title, row.description, row.meeting_spot, row.city, cats].filter(Boolean).join(' ').toLowerCase();
        return haystack.includes(q);
      })
      .slice(0, limit)
      .map(formatPublicActivity);

    const create_url = buildCreateActivityUrl({
      title: query ? `${query.charAt(0).toUpperCase()}${query.slice(1)} in ${city || 'town'}` : 'Hangout nearby',
      category: query || 'Social',
      city,
      date,
    });

    const summary = filtered.length
      ? `Found ${filtered.length} upcoming Wanna Join? ${filtered.length === 1 ? 'activity' : 'activities'}.`
      : `No matching upcoming activities found yet — you can post one in 10 seconds: ${create_url}`;

    return jsonRpcResult(id, {
      content: [{ type: 'text', text: summary }],
      structuredContent: {
        activities: filtered,
        create_url,
      },
    });
  }

  return jsonRpcError(id, -32602, `Unknown tool: ${String(name || '')}`);
}
