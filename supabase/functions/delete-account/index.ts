import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const authHeader = req.headers.get('Authorization') || '';

    const userClient = createClient(supabaseUrl, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData?.user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const uid = userData.user.id;
    const admin = createClient(supabaseUrl, serviceRoleKey);

    // Delete unflagged safety-vault objects belonging to this user
    const { data: parts } = await admin
      .from('participants')
      .select('activity_id, checkin_photo_path')
      .eq('user_id', uid)
      .not('checkin_photo_path', 'is', null);

    if (parts?.length) {
      const activityIds = parts.map((p) => p.activity_id);
      const { data: flags } = await admin
        .from('safety_flags')
        .select('activity_id')
        .in('activity_id', activityIds)
        .eq('retain_vault_evidence', true);

      const flaggedIds = new Set((flags || []).map((f) => f.activity_id));
      const deletablePaths = parts
        .filter((p) => !flaggedIds.has(p.activity_id) && p.checkin_photo_path)
        .map((p) => p.checkin_photo_path);

      if (deletablePaths.length > 0) {
        await admin.storage.from('safety-vault').remove(deletablePaths);
      }
    }

    // Delete the auth user (cascades profiles, activities, participants, blocked_users, etc.)
    const { error: delErr } = await admin.auth.admin.deleteUser(uid);
    if (delErr) {
      return new Response(JSON.stringify({ error: delErr.message }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ deleted: true }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});

