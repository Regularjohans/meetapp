const result = (outcome, error = null) => ({ outcome, error });
const FALLBACK_BODIES = {
  comment: 'New activity comment',
  activity_updated: 'Activity details changed',
  activity_liked: 'Someone liked your activity',
  activity_joined: 'Someone joined your activity',
  activity_created: 'New activity to join',
  post_published: 'New post from an activity',
  post_approval_requested: 'Review a shared experience',
};
const textId = value => typeof value === 'string' && value.length > 0 ? value : null;

export function createPushSender({ fcmProject, apnsTopic, apnsEnvironment = 'production', getFcmAccessToken, getApnsAccessToken, fetchImpl = fetch }) {
  return async row => {
    try {
      let response;
      const title = String(row.title || 'Wanna Join?').slice(0, 90);
      const kind = Object.hasOwn(FALLBACK_BODIES, row.kind) ? row.kind : 'comment';
      const isPost = kind === 'post_published' || kind === 'post_approval_requested';
      const body = kind === 'post_approval_requested' ? FALLBACK_BODIES[kind] : String(row.body || FALLBACK_BODIES[kind]).slice(0, 200);
      const activityId = textId(row.activity_id), postId = textId(row.post_id);
      if (isPost ? !postId : !activityId) return result('retry', 'INVALID_DESTINATION');
      const payloadData = { notification_id: String(row.notification_id), notification_kind: kind,
        ...(activityId ? { activity_id: activityId } : {}), ...(isPost ? { post_id: postId } : {}) };
      if (row.platform === 'android') {
        const token = await getFcmAccessToken();
        response = await fetchImpl(`https://fcm.googleapis.com/v1/projects/${encodeURIComponent(fcmProject)}/messages:send`, {
          method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(8000),
          body: JSON.stringify({ message: {
            token: row.token,
            notification: { title, body },
            data: payloadData,
            android: { priority: 'high', ttl: '86400s', notification: { channel_id: 'activity-comments', tag: row.notification_id, icon: 'ic_notification' } },
          } }),
        });
        if (response.ok) return result('sent');
        const data = await response.json().catch(() => ({}));
        const code = data.error?.details?.find(item => item['@type']?.endsWith('FcmError'))?.errorCode;
        return result(code === 'UNREGISTERED' ? 'invalid' : 'retry', code === 'UNREGISTERED' ? 'FCM_UNREGISTERED' : `FCM_HTTP_${response.status}`);
      }
      if (row.platform === 'ios') {
        const host = apnsEnvironment === 'sandbox' ? 'api.sandbox.push.apple.com' : 'api.push.apple.com';
        response = await fetchImpl(`https://${host}/3/device/${encodeURIComponent(row.token)}`, {
          method: 'POST', headers: {
            authorization: `bearer ${await getApnsAccessToken()}`, 'content-type': 'application/json',
            'apns-topic': apnsTopic, 'apns-push-type': 'alert', 'apns-priority': '10',
            'apns-id': row.notification_id, 'apns-collapse-id': row.notification_id,
            'apns-expiration': String(Math.floor(Date.now() / 1000) + 86400),
          }, signal: AbortSignal.timeout(8000),
          body: JSON.stringify({ aps: { alert: { title, body }, sound: 'default', 'thread-id': isPost ? postId : activityId }, ...payloadData }),
        });
        if (response.ok) return result('sent');
        const data = await response.json().catch(() => ({}));
        return result(['Unregistered', 'BadDeviceToken'].includes(data.reason) ? 'invalid' : 'retry', `APNS_HTTP_${response.status}`);
      }
      return result('retry', 'UNSUPPORTED_PLATFORM');
    } catch {
      // Never log provider credentials, tokens, comment bodies or full request errors.
      return result('retry', 'DELIVERY_UNAVAILABLE');
    }
  };
}

export async function deliverClaimedPush(admin, sendPush, platforms) {
  const { data: rows, error } = await admin.rpc('claim_activity_push', { p_platforms: platforms, p_limit: 50 });
  if (error) throw new Error('Could not claim push deliveries');
  const summary = { sent: 0, retry: 0, invalid: 0 };
  await Promise.all((rows || []).map(async row => {
    const delivery = await sendPush(row);
    const { error: finishError } = await admin.rpc('finish_activity_push', {
      p_id: row.delivery_id, p_lease: row.lease_id, p_outcome: delivery.outcome, p_error: delivery.error,
    });
    if (finishError) throw new Error('Could not record push delivery');
    summary[delivery.outcome]++;
  }));
  return summary;
}
