import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

/**
 * Scheduled cleanup Edge Function:
 * Deletes safety-vault check-in photos older than 48 hours UNLESS
 * a matching safety_flags row has retain_vault_evidence = true.
 */
Deno.serve(async (req) => {
  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!supabaseUrl || !serviceRoleKey) throw new Error('Missing server configuration');
    const cronSecret = Deno.env.get('CRON_SECRET') || '';

    const authHeader = req.headers.get('Authorization') || '';
    const cronHeader = req.headers.get('x-cron-secret') || '';
    const isServiceRole = Boolean(serviceRoleKey) && authHeader === `Bearer ${serviceRoleKey}`;
    const admin = createClient(supabaseUrl, serviceRoleKey);
    let isCronAuthorized = Boolean(cronSecret) && cronHeader === cronSecret;
    if (!isServiceRole && !isCronAuthorized && cronHeader) {
      const { data, error } = await admin.rpc('verify_safety_cleanup_secret', { candidate: cronHeader });
      if (error) throw error;
      isCronAuthorized = data === true;
    }

    if (!isServiceRole && !isCronAuthorized) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const cutoffIso = new Date(Date.now() - 48 * 3600 * 1000).toISOString();

    const { data: expiredRows, error } = await admin
      .from('participants')
      .select('id, activity_id, checkin_photo_path')
      .not('checkin_photo_path', 'is', null)
      .lt('checked_in_at', cutoffIso);

    if (error) throw error;
    if (!expiredRows?.length) {
      return new Response(JSON.stringify({ removed: 0 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const activityIds = Array.from(new Set(expiredRows.map((r) => r.activity_id)));
    const { data: flaggedRows, error: flagError } = await admin
      .from('safety_flags')
      .select('activity_id')
      .in('activity_id', activityIds)
      .eq('retain_vault_evidence', true);

    // Never delete evidence if its retention status could not be verified.
    if (flagError) throw flagError;

    const retainedActivities = new Set((flaggedRows || []).map((f) => f.activity_id));
    const toRemove = expiredRows.filter((r) => !retainedActivities.has(r.activity_id));

    if (toRemove.length > 0) {
      const paths = toRemove.map((r) => r.checkin_photo_path);
      const { error: rmErr } = await admin.storage.from('safety-vault').remove(paths);
      if (rmErr) throw rmErr;

      const ids = toRemove.map((r) => r.id);
      const { error: updateError } = await admin
        .from('participants')
        .update({ checkin_photo_path: null })
        .in('id', ids);
      if (updateError) throw updateError;
    }

    return new Response(JSON.stringify({ removed: toRemove.length }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
});

