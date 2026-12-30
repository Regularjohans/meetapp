import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.120.1';
import { revokeAppleSignIn } from '../_shared/apple-auth.js';
import { revokeGoogleSignIn } from '../_shared/google-auth.js';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function isOwnedReportEvidencePath(path, uid) {
  if (typeof path !== 'string' || path.includes('\\')) return false;
  const parts = path.split('/');
  return parts.length === 2 && parts[0] === uid
    && parts[1] !== '' && parts[1] !== '.' && parts[1] !== '..';
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405, headers: { ...corsHeaders, Allow: 'POST, OPTIONS' } });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
    if (!supabaseUrl || !serviceRoleKey || !anonKey) throw new Error('Missing server configuration');
    const authHeader = req.headers.get('Authorization') || '';

    const userClient = createClient(supabaseUrl, anonKey, {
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
    const { data: parts, error: partsError } = await admin
      .from('participants')
      .select('activity_id, checkin_photo_path')
      .eq('user_id', uid)
      .not('checkin_photo_path', 'is', null);
    if (partsError) throw partsError;

    if (parts?.length) {
      const activityIds = parts.map((p) => p.activity_id);
      const { data: flags, error: flagsError } = await admin
        .from('safety_flags')
        .select('activity_id')
        .in('activity_id', activityIds)
        .eq('retain_vault_evidence', true);
      if (flagsError) throw flagsError;

      const flaggedIds = new Set((flags || []).map((f) => f.activity_id));
      const deletablePaths = parts
        .filter((p) => !flaggedIds.has(p.activity_id) && p.checkin_photo_path)
        .map((p) => p.checkin_photo_path);

      if (deletablePaths.length > 0) {
        const { error: storageError } = await admin.storage.from('safety-vault').remove(deletablePaths);
        if (storageError) throw storageError;
      }
    }

    // Delete any private report-evidence screenshots uploaded by this user
    const evidencePaths = new Set();
    const { data: userReports, error: userReportsError } = await admin
      .from('content_reports')
      .select('screenshot_path')
      .eq('reporter_id', uid)
      .not('screenshot_path', 'is', null);
    if (userReportsError) throw userReportsError;
    for (const row of userReports || []) {
      // Report fields are client supplied. Never let them authorize service-role
      // deletion of another account's object, including legacy invalid rows.
      if (isOwnedReportEvidencePath(row?.screenshot_path, uid)) {
        evidencePaths.add(row.screenshot_path);
      }
    }
    let evidenceOffset = 0;
    while (true) {
      const { data: listed, error: listError } = await admin.storage
        .from('report-evidence')
        .list(uid, { limit: 100, offset: evidenceOffset });
      if (listError) throw listError;
      const items = (listed || []).filter((item) => item?.name);
      for (const item of items) {
        const path = `${uid}/${item.name}`;
        if (isOwnedReportEvidencePath(path, uid)) evidencePaths.add(path);
      }
      if (items.length < 100) break;
      evidenceOffset += 100;
    }
    if (evidencePaths.size > 0) {
      const { error: removeEvidenceError } = await admin.storage
        .from('report-evidence')
        .remove([...evidencePaths]);
      if (removeEvidenceError) throw removeEvidenceError;
    }

    const body = await req.json().catch(() => ({}));
    const google = await revokeGoogleSignIn(body?.google_access_token, userData.user);
    const apple = await revokeAppleSignIn(admin, userData.user);

    // Revoke existing sessions before deleting the auth user and cascading data.
    const bearer = authHeader.replace(/^Bearer\s+/i, '');
    const { error: signOutError } = await admin.auth.admin.signOut(bearer, 'global');
    if (signOutError) throw signOutError;

    // Delete the auth user (cascades profiles, activities, participants, blocked_users, etc.)
    const { error: delErr } = await admin.auth.admin.deleteUser(uid);
    if (delErr) {
      return new Response(JSON.stringify({ error: delErr.message }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ deleted: true, ...(apple?.manualRevocation ? { appleManualRevocation: true } : {}), ...(google?.manualRevocation ? { googleManualRevocation: true } : {}) }), {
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

