import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.120.1';
import { handleMcpRequest } from '../_shared/chatgpt-mcp.js';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Content-Type': 'application/json',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method === 'GET') {
    return new Response(
      JSON.stringify({
        name: 'wanna-join-mcp',
        status: 'ok',
        readOnly: true,
        tools: ['search_activities', 'build_create_activity_link'],
      }),
      { status: 200, headers: corsHeaders }
    );
  }
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405, headers: corsHeaders });
  }

  try {
    const url = Deno.env.get('SUPABASE_URL');
    const anon = Deno.env.get('SUPABASE_ANON_KEY');
    if (!url || !anon) {
      return new Response(JSON.stringify({ error: 'Missing configuration' }), { status: 500, headers: corsHeaders });
    }
    const payload = await req.json();
    // Strictly use the anon key so RLS policies govern public read access (never service_role).
    const supabase = createClient(url, anon);
    const todayISO = new Date().toISOString().slice(0, 10);

    const result = await handleMcpRequest(payload, {
      todayISO,
      fetchPublicActivities: async ({ city, date }) => {
        let query = supabase
          .from('activities')
          .select('id, title, description, category, categories, city, meeting_spot, activity_date, start_time, end_time, max_people, status')
          .eq('status', 'open')
          .gte('activity_date', todayISO)
          .order('activity_date', { ascending: true })
          .order('start_time', { ascending: true })
          .limit(50);
        if (date) query = query.eq('activity_date', date);
        if (city) query = query.ilike('city', `%${city}%`);
        const { data, error } = await query;
        if (error) throw error;
        return data || [];
      },
    });

    if (result.body === null) return new Response(null, { status: result.status, headers: corsHeaders });
    return new Response(JSON.stringify(result.body), { status: result.status, headers: corsHeaders });
  } catch {
    return new Response(
      JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32603, message: 'Internal server error' } }),
      { status: 500, headers: corsHeaders }
    );
  }
});
