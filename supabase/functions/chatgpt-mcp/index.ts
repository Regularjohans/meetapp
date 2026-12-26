import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.120.1';
import { createPublicActivityReader } from '../_shared/chatgpt-mcp-data.js';
import { createMcpHttpHandler } from '../_shared/chatgpt-mcp-http.js';

// Deliberately do not forward caller authorization or use service_role.
// The separate public read-only endpoint does not modify the mobile app or database.
Deno.serve(async (req: Request) => {
  const handler = createMcpHttpHandler({
    fetchPublicActivities: async (criteria: Record<string, unknown>) => {
      const url = Deno.env.get('SUPABASE_URL');
      const anon = Deno.env.get('SUPABASE_ANON_KEY');
      if (!url || !anon) throw new Error('Missing public database configuration');
      const signal = AbortSignal.timeout(12_000);
      const supabase = createClient(url, anon, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
        global: { fetch: (input, init) => fetch(input, { ...init, signal }) },
      });
      return await createPublicActivityReader(supabase)(criteria);
    },
  });
  return await handler(req);
});
