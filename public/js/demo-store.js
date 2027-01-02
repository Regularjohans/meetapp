import { localDateISO, uuid } from './constants.js';
import { activityChanges, normalizeActivity, normalizeNewActivity, changedActivityFields, activityChangeSummary } from './activity-data.js';
import { canonicalizeCategories, normalizeCategoryTag } from './categories.js';
import { cancellationCommentBody, isCancelledActivity, normalizeCancellationMessage } from './activity-cancellation.js';

const STORAGE_KEY = 'wannajoin_demo_state_v2';

function buildSeedState() {
  const userId = 'demo-user';
  const today = localDateISO(0);
  const plus2 = localDateISO(2);
  const plus3 = localDateISO(3);
  const plus4 = localDateISO(4);

  const act1 = 'demo-act-oslo-walk';
  const act2 = 'demo-act-stockholm-coffee';
  const act3 = 'demo-act-phone-call';
  const act4 = 'demo-act-oslo-music';
  const act5 = 'demo-act-stockholm-sport';
  const act6 = 'demo-act-bergen-help';

  return {
    version: 2,
    profile: {
      id: userId,
      display_name: 'Alex',
      home_city: 'Oslo',
      completed_count: 3,
    },
    activities: [
      {
        id: act1,
        creator_id: 'demo-host-ingrid',
        host_name: 'Ingrid',
        host_completed_count: 14,
        title: 'Akerselva riverside slow walk',
        category: 'Walk',
        categories: ['Walk'],
        city: 'Oslo',
        meeting_spot: 'Blå bridge, Brenneriveien',
        venue_tag: 'Deichman Bjørvika',
        external_url: 'https://deichman.no',
        is_phone_call: false,
        activity_date: today,
        start_time: '17:30',
        end_time: '18:30',
        max_people: 4,
        status: 'open',
        started_at: null,
        completed_at: null,
        created_at: new Date().toISOString(),
      },
      {
        id: act2,
        creator_id: 'demo-host-erik',
        host_name: 'Erik',
        host_completed_count: 9,
        title: 'Quiet filter coffee & reading break',
        category: 'Drink / Coffee',
        categories: ['Drink / Coffee'],
        city: 'Stockholm',
        meeting_spot: 'Drop Coffee, Wollmar Yxkullsgatan',
        is_phone_call: false,
        activity_date: today,
        start_time: '15:00',
        end_time: '16:00',
        max_people: 3,
        status: 'open',
        started_at: null,
        completed_at: null,
        created_at: new Date().toISOString(),
      },
      {
        id: act3,
        creator_id: 'demo-host-maja',
        host_name: 'Maja',
        host_completed_count: 11,
        title: '20-minute decompressing walk-and-talk',
        category: 'Walk',
        categories: ['Walk', 'Phone Call'],
        city: 'Oslo',
        meeting_spot: 'Akerselva south bench',
        venue_tag: 'SATS Solli',
        external_url: 'https://sats.no',
        is_phone_call: false,
        activity_date: today,
        start_time: '19:00',
        end_time: '19:30',
        max_people: 2,
        status: 'open',
        started_at: null,
        completed_at: null,
        created_at: new Date().toISOString(),
      },
      {
        id: act4,
        creator_id: 'demo-host-sander',
        host_name: 'Sander',
        host_completed_count: 6,
        title: 'Acoustic guitar & chord swap in the park',
        category: 'Music',
        categories: ['Music'],
        city: 'Oslo',
        meeting_spot: 'Sofienbergparken south bench',
        is_phone_call: false,
        activity_date: plus2,
        start_time: '18:00',
        end_time: '19:30',
        max_people: 5,
        status: 'open',
        started_at: null,
        completed_at: null,
        created_at: new Date().toISOString(),
      },
      {
        id: act5,
        creator_id: 'demo-host-linnea',
        host_name: 'Linnea',
        host_completed_count: 18,
        title: 'Easy 5km social jog around Djurgården',
        category: 'Sport',
        categories: ['Sport', 'Walk'],
        city: 'Stockholm',
        meeting_spot: 'Djurgårdsbron north side',
        is_phone_call: false,
        activity_date: plus3,
        start_time: '08:00',
        end_time: '09:00',
        max_people: 6,
        status: 'open',
        started_at: null,
        completed_at: null,
        created_at: new Date().toISOString(),
      },
      {
        id: act6,
        creator_id: 'demo-host-henrik',
        host_name: 'Henrik',
        host_completed_count: 7,
        title: 'Help carry moving boxes & share tea',
        category: 'Humane Help',
        categories: ['Humane Help', 'Drink / Coffee'],
        city: 'Bergen',
        meeting_spot: 'Nordnes Park entrance',
        is_phone_call: false,
        activity_date: plus4,
        start_time: '11:00',
        end_time: '12:30',
        max_people: 3,
        status: 'open',
        started_at: null,
        completed_at: null,
        created_at: new Date().toISOString(),
      },
    ],
    participants: [
      // Pre-joined Oslo Walk so Active / Check-In has a ready-to-test Safety Handshake immediately
      {
        id: 'demo-part-1',
        activity_id: act1,
        user_id: 'demo-host-ingrid',
        display_name: 'Ingrid',
        role: 'host',
        status: 'joined',
        checkin_lat: null,
        checkin_lng: null,
        checkin_photo_path: null,
        checked_in_at: null,
        vault_receipt: null,
      },
      {
        id: 'demo-part-2',
        activity_id: act1,
        user_id: userId,
        display_name: 'Alex',
        role: 'guest',
        status: 'joined',
        checkin_lat: null,
        checkin_lng: null,
        checkin_photo_path: null,
        checked_in_at: null,
        vault_receipt: null,
      },
      {
        id: 'demo-part-3',
        activity_id: act2,
        user_id: 'demo-host-erik',
        display_name: 'Erik',
        role: 'host',
        status: 'joined',
        checkin_lat: null,
        checkin_lng: null,
        checkin_photo_path: null,
        checked_in_at: null,
        vault_receipt: null,
      },
      {
        id: 'demo-part-4',
        activity_id: act3,
        user_id: 'demo-host-maja',
        display_name: 'Maja',
        role: 'host',
        status: 'joined',
        checkin_lat: null,
        checkin_lng: null,
        checkin_photo_path: null,
        checked_in_at: null,
        vault_receipt: null,
      },
      {
        id: 'demo-part-5',
        activity_id: act4,
        user_id: 'demo-host-sander',
        display_name: 'Sander',
        role: 'host',
        status: 'joined',
        checkin_lat: null,
        checkin_lng: null,
        checkin_photo_path: null,
        checked_in_at: null,
        vault_receipt: null,
      },
      {
        id: 'demo-part-6',
        activity_id: act5,
        user_id: 'demo-host-linnea',
        display_name: 'Linnea',
        role: 'host',
        status: 'joined',
        checkin_lat: null,
        checkin_lng: null,
        checkin_photo_path: null,
        checked_in_at: null,
        vault_receipt: null,
      },
      {
        id: 'demo-part-7',
        activity_id: act6,
        user_id: 'demo-host-henrik',
        display_name: 'Henrik',
        role: 'host',
        status: 'joined',
        checkin_lat: null,
        checkin_lng: null,
        checkin_photo_path: null,
        checked_in_at: null,
        vault_receipt: null,
      },
    ],
    safety_flags: [],
    blocked_users: [],
    content_reports: [],
    public_moments: [
      {
        id: 'demo-moment-1',
        activity_id: 'seed-past-1',
        activity_title: 'Sunrise walk across Opera roof',
        category: 'Walk',
        city: 'Oslo',
        activity_date: localDateISO(-2),
        author_id: 'demo-host-ingrid',
        participant_ids: ['demo-host-ingrid', 'demo-guest-nils'],
        participant_names: ['Ingrid', 'Nils'],
        reflection:
          'Walked slowly along Bjørvika for 40 minutes before work. Amazing how refreshing a screen-free morning chat feels with a total stranger.',
        photo_url: null,
        approved_by: ['demo-host-ingrid', 'demo-guest-nils'],
        is_published: true,
        published_at: new Date(Date.now() - 86400000 * 2).toISOString(),
        created_at: new Date(Date.now() - 86400000 * 2).toISOString(),
      },
      {
        id: 'demo-moment-2',
        activity_id: 'seed-past-2',
        activity_title: 'Rainy-day cardamom bun & coffee',
        category: 'Drink / Coffee',
        city: 'Stockholm',
        activity_date: localDateISO(-1),
        author_id: 'demo-host-erik',
        participant_ids: ['demo-host-erik', 'demo-guest-astrid'],
        participant_names: ['Erik', 'Astrid'],
        reflection:
          'No small talk about job titles or social handles — just talked about favourite novels and local bakeries in Södermalm.',
        photo_url: null,
        approved_by: ['demo-host-erik', 'demo-guest-astrid'],
        is_published: true,
        published_at: new Date(Date.now() - 86400000).toISOString(),
        created_at: new Date(Date.now() - 86400000).toISOString(),
      },
    ],
  };
}

export class DemoStore {
  constructor() {
    this.state = null;
  }

  async init() {
    this.state = this.load();
    return this.state;
  }

  load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.version === 2 && Array.isArray(parsed.activities)) {
          if (!Array.isArray(parsed.blocked_users)) parsed.blocked_users = [];
          if (!Array.isArray(parsed.content_reports)) parsed.content_reports = [];
          return parsed;
        }
      }
    } catch {
      // Fall back to fresh seed state
    }
    const fresh = buildSeedState();
    this.save(fresh);
    return fresh;
  }

  save(nextState = this.state) {
    this.state = nextState;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
  }

  resetDemo() {
    const fresh = buildSeedState();
    this.save(fresh);
    return fresh;
  }

  async getSessionUser() {
    return { id: this.state.profile.id, email: 'demo@wannajoin.local' };
  }

  async getProfile() {
    return { ...this.state.profile };
  }

  async updateProfile({ display_name, home_city }) {
    const name = String(display_name || '').trim() || 'Human';
    const city = String(home_city || '').trim() || 'Oslo';
    this.state.profile.display_name = name;
    this.state.profile.home_city = city;

    for (const p of this.state.participants) {
      if (p.user_id === this.state.profile.id) {
        p.display_name = name;
      }
    }
    for (const a of this.state.activities) {
      if (a.creator_id === this.state.profile.id) {
        a.host_name = name;
      }
    }
    this.save();
    return { ...this.state.profile };
  }

  async listActivities() {
    this.#commentData();
    const uid = this.state.profile.id;
    const blockedIds = new Set((this.state.blocked_users || []).filter(b => !b.blocker_id || b.blocker_id === uid).map((b) => b.blocked_id));
    return this.state.activities
      .filter((a) => !blockedIds.has(a.creator_id))
      .map((a) => {
        const activeParticipants = this.state.participants.filter(
          (p) => p.activity_id === a.id && p.status !== 'left'
        );
        const myParticipation = activeParticipants.find((p) => p.user_id === uid) || null;
        return {
          ...a,
          description: a.description || '',
          meeting_lat: a.meeting_lat ?? null,
          meeting_lng: a.meeting_lng ?? null,
          updated_at: a.updated_at || a.created_at,
          categories: Array.isArray(a.categories) && a.categories.length ? a.categories : [a.category || 'Other'],
          like_count: this.state.activity_likes.filter(like => like.activity_id === a.id).length,
          liked_by_me: this.state.activity_likes.some(like => like.activity_id === a.id && like.user_id === uid),
          comment_count: (this.state.activity_comments || []).filter(c => c.activity_id === a.id && !blockedIds.has(c.author_id)).length,
          participant_count: activeParticipants.length,
          participants: activeParticipants.map((p) => ({ ...p })),
          my_participation: myParticipation ? { ...myParticipation } : null,
        };
      });
  }

  async createActivity(input) {
    const profile = this.state.profile;
    if (!profile?.id) throw new Error('Sign in to create an activity.');
    const id = uuid();
    const created = new Date().toISOString();
    const activity = {
      id,
      creator_id: profile.id,
      host_name: profile.display_name,
      host_completed_count: profile.completed_count,
      ...normalizeNewActivity(input),
      status: 'open',
      started_at: null,
      completed_at: null,
      created_at: created,
      updated_at: created,
    };

    this.state.activities.unshift(activity);
    this.state.participants.push({
      id: uuid(),
      activity_id: id,
      user_id: profile.id,
      display_name: profile.display_name,
      role: 'host',
      status: 'joined',
      checkin_lat: null,
      checkin_lng: null,
      checkin_photo_path: null,
      checked_in_at: null,
      vault_receipt: null,
    });
    this.#notifyDiscovery('activity_created', activity);
    this.save();
    return activity;
  }

  async updateActivity(activityId, input, expectedUpdatedAt = null) {
    this.#commentData();
    const uid = this.state.profile?.id;
    if (!uid) throw new Error('Sign in to edit your activity.');
    const changes = activityChanges(input);
    const activity = this.state.activities.find(row => row.id === activityId);
    if (!activity || activity.creator_id !== uid) throw new Error('Only the host can edit this activity.');
    if (isCancelledActivity(activity)) throw new Error('Cancelled activities are kept for participants and cannot be edited.');
    const revision = activity.updated_at || activity.created_at;
    if (expectedUpdatedAt != null && new Date(expectedUpdatedAt).getTime() !== new Date(revision).getTime()) {
      throw Object.assign(new Error('This activity changed. Reload it before saving.'), { code: '40001' });
    }
    if ('category' in changes && !('categories' in changes) && changes.category !== activity.category) changes.categories = [changes.category];
    const next = normalizeActivity({ ...activity, ...changes });
    if (next.max_people < activity.max_people && next.max_people < this.state.participants.filter(p => p.activity_id === activityId && ['joined', 'checked_in'].includes(p.status)).length) {
      throw new Error('Capacity cannot be smaller than the people already joined.');
    }
    if (next.is_phone_call !== activity.is_phone_call && this.state.participants.some(p => p.activity_id === activityId && p.checked_in_at)) {
      throw new Error('Cannot change the meetup type after check-in.');
    }
    const fields = changedActivityFields(activity, next);
    if (!fields.length) return { ...activity, description: activity.description || '', updated_at: revision, changed: false };
    const updated = new Date(Math.max(Date.now(), new Date(revision).getTime() + 1)).toISOString();
    Object.assign(activity, next, { updated_at: updated });
    const interested = new Set([
      ...this.state.participants.filter(p => p.activity_id === activityId && ['joined', 'checked_in'].includes(p.status)).map(p => p.user_id),
      ...this.state.activity_likes.filter(like => like.activity_id === activityId).map(like => like.user_id),
      ...this.state.activity_comments.filter(comment => comment.activity_id === activityId).map(comment => comment.author_id),
    ]);
    const eventId = uuid(), summary = activityChangeSummary(fields);
    for (const recipient of interested) {
      if (recipient === uid || !this.#notificationPreferences(recipient).enabled || this.state.activity_comment_preferences.some(p => p.activity_id === activityId && p.user_id === recipient && p.muted)) continue;
      if (this.state.blocked_users.some(b => ((b.blocker_id || uid) === recipient && b.blocked_id === uid) || ((b.blocker_id || uid) === uid && b.blocked_id === recipient))) continue;
      this.state.activity_notifications.push({ id: uuid(), user_id: recipient, activity_id: activityId, comment_id: null, actor_id: uid,
        actor_name: this.state.profile.display_name, activity_title: activity.title, kind: 'activity_updated', change_fields: fields,
        summary, body: summary, event_id: eventId, created_at: updated, read_at: null });
    }
    this.save(); this.#commentNotify(activityId);
    return { ...activity, changed: true };
  }

  async setActivityLiked(activityId, liked) {
    this.#commentData();
    const uid = this.state.profile?.id;
    if (!uid) throw new Error('Sign in to like an activity.');
    if (!this.state.activities.some(activity => activity.id === activityId)) throw new Error('Activity not found.');
    const existing = this.state.activity_likes.some(like => like.activity_id === activityId && like.user_id === uid);
    if (liked && !existing) {
      this.state.activity_likes.push({ activity_id: activityId, user_id: uid, created_at: new Date().toISOString() });
      this.#notifyHost(activityId, 'activity_liked');
    } else if (!liked && existing) {
      this.state.activity_likes = this.state.activity_likes.filter(like => like.activity_id !== activityId || like.user_id !== uid);
      this.#retireEngagement(activityId, uid, 'activity_liked');
    }
    this.#pruneNotifications(activityId, uid);
    this.save(); this.#commentNotify(activityId);
    return { liked_by_me: Boolean(liked), like_count: this.state.activity_likes.filter(like => like.activity_id === activityId).length };
  }

  async joinActivity(activityId) {
    this.#commentData();
    const uid = this.state.profile.id;
    const act = this.state.activities.find((a) => a.id === activityId);
    if (!act) throw new Error('Activity not found');
    if (isCancelledActivity(act)) throw new Error('This activity has been cancelled.');

    const active = this.state.participants.filter(
      (p) => p.activity_id === activityId && p.status !== 'left'
    );
    const existing = this.state.participants.find(
      (p) => p.activity_id === activityId && p.user_id === uid
    );
    if (existing && existing.status !== 'left') {
      return existing;
    }
    if (active.length >= act.max_people) {
      throw new Error('This activity is already full.');
    }

    if (existing) {
      existing.status = 'joined';
      existing.display_name = this.state.profile.display_name;
    } else {
      this.state.participants.push({
        id: uuid(),
        activity_id: activityId,
        user_id: uid,
        display_name: this.state.profile.display_name,
        role: 'guest',
        status: 'joined',
        checkin_lat: null,
        checkin_lng: null,
        checkin_photo_path: null,
        checked_in_at: null,
        vault_receipt: null,
      });
    }
    this.#notifyHost(activityId, 'activity_joined');
    this.save(); this.#commentNotify(activityId);
    return true;
  }

  async leaveActivity(activityId) {
    const uid = this.state.profile.id;
    const row = this.state.participants.find(
      (p) => p.activity_id === activityId && p.user_id === uid
    );
    if (row) {
      row.status = 'left';
      this.#retireEngagement(activityId, uid, 'activity_joined');
      this.#pruneNotifications(activityId, uid);
      this.save();
    }
  }

  async submitCheckIn(activityId, { lat, lng, accuracy = 12, capturedAt = new Date().toISOString() } = {}) {
    const uid = this.state.profile.id;
    const act = this.state.activities.find(a => a.id === activityId);
    const row = this.state.participants.find(p => p.activity_id === activityId && p.user_id === uid && ['joined','checked_in'].includes(p.status));
    if (!act || !row || !['open','active'].includes(act.status)) throw new Error('Join an open meetup first.');
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || accuracy > 100 || accuracy <= 0 || Date.now()-new Date(capturedAt).getTime()>120000) {
      throw new Error('A fresh, accurate location is needed. Please try again.');
    }
    row.checked_in_at = new Date().toISOString(); row.status = 'checked_in';
    row.checkin_lat = lat; row.checkin_lng = lng;
    this.#maybeActivateInPersonSession(activityId);
    this.save();
    return { confirmed: Boolean(row.met_confirmed_at) };
  }

  async simulatePartnerCheckIn(activityId) {
    const uid = this.state.profile.id;
    const mine = this.state.participants.find(p => p.activity_id === activityId && p.user_id === uid);
    let partner = this.state.participants.find(p => p.activity_id === activityId && p.user_id !== uid && p.status !== 'left');
    if (!partner) {
      partner = { id: uuid(), activity_id: activityId, user_id: 'demo-partner-sam', display_name: 'Sam', role: 'guest' };
      this.state.participants.push(partner);
    }
    partner.checked_in_at = new Date().toISOString(); partner.status = 'checked_in';
    partner.checkin_lat = mine?.checkin_lat; partner.checkin_lng = mine?.checkin_lng;
    this.#maybeActivateInPersonSession(activityId); this.save(); return partner;
  }

  #maybeActivateInPersonSession(activityId) {
    const act = this.state.activities.find(a => a.id === activityId);
    const checked = this.state.participants.filter(p => p.activity_id === activityId && p.status === 'checked_in');
    if (checked.length >= 2 && act.status === 'open') {
      const now = new Date().toISOString();
      checked.forEach(p => { p.met_confirmed_at = now; p.checkin_lat = p.checkin_lng = null; });
      act.status = 'active'; act.started_at = now;
    }
  }


  async completeActivity(activityId) {
    const act = this.state.activities.find((a) => a.id === activityId);
    if (!act) throw new Error('Activity not found');
    if (!['active','completed'].includes(act.status)) throw new Error('Confirm the meetup together first.');
    if (act.status !== 'completed') {
      act.status = 'completed';
      act.completed_at = new Date().toISOString();
      this.state.profile.completed_count += 1;
    }
    this.save();
    return act;
  }

  async walkAwayActivity(activityId) {
    const uid = this.state.profile.id;
    const act = this.state.activities.find((a) => a.id === activityId);
    if (!act) throw new Error('Activity not found');
    act.status = 'ended_early';
    act.completed_at = new Date().toISOString();

    const row = this.state.participants.find(
      (p) => p.activity_id === activityId && p.user_id === uid
    );
    if (row) {
      row.status = 'walked_away';
    }
    this.save();
    return act;
  }

  async flagSafetyIssue(activityId, { reason, details, endSession = true }) {
    const uid = this.state.profile.id;
    const act = this.state.activities.find((a) => a.id === activityId);
    if (!act) throw new Error('Activity not found');

    this.state.safety_flags.push({
      id: uuid(),
      activity_id: activityId,
      reporter_id: uid,
      reason,
      details: String(details || '').trim(),
      retain_vault_evidence: false,
      created_at: new Date().toISOString(),
    });

    if (endSession) {
      act.status = 'ended_early';
      act.completed_at = new Date().toISOString();
    }
    this.save();
    return true;
  }

  #commentData() {
    this.state.activity_likes ||= [];
    this.state.activity_comments ||= [];
    this.state.activity_notifications ||= [];
    this.state.activity_comment_preferences ||= [];
    this.state.notification_preferences ||= [];
    this.commentListeners ||= new Set();
  }

  #hasActivityInterest(activityId, userId, kind) {
    if (['activity_liked', 'activity_joined'].includes(kind)) return this.state.activities.some(activity => activity.id === activityId && activity.creator_id === userId);
    if (['activity_created', 'post_published', 'post_approval_requested'].includes(kind)) return true;
    return this.state.participants.some(p => p.activity_id === activityId && p.user_id === userId && ['joined', 'checked_in'].includes(p.status)) ||
      (kind === 'activity_updated' && (this.state.activity_likes.some(like => like.activity_id === activityId && like.user_id === userId) ||
        this.state.activity_comments.some(comment => comment.activity_id === activityId && comment.author_id === userId)));
  }

  #pruneNotifications(activityId, userId) {
    this.#commentData();
    this.state.activity_notifications = this.state.activity_notifications.filter(note => note.activity_id !== activityId || note.user_id !== userId ||
      this.#hasActivityInterest(activityId, userId, note.kind || 'comment'));
  }

  #commentNotify(activityId) {
    for (const listener of this.commentListeners || []) {
      if (!listener.activityId || listener.activityId === activityId) listener.callback();
    }
  }

  #notificationPreferences(userId) {
    this.#commentData();
    const row = this.state.notification_preferences.find(item => item.user_id === userId);
    return { enabled: true, new_activities: true, new_posts: true, activity_categories: [], ...row };
  }

  #allowsNotification(note) {
    const prefs = this.#notificationPreferences(note.user_id);
    if (!prefs.enabled || this.state.activity_comment_preferences.some(item => item.activity_id === note.activity_id && item.user_id === note.user_id && item.muted)) return false;
    if (this.state.blocked_users.some(item => {
      const blocker = item.blocker_id || this.state.profile.id;
      return (blocker === note.user_id && item.blocked_id === note.actor_id) || (blocker === note.actor_id && item.blocked_id === note.user_id);
    })) return false;
    const activity = this.state.activities.find(item => item.id === note.activity_id);
    if (!activity || activity.status === 'cancelled') return false;
    if (note.kind === 'post_approval_requested') {
      if (this.state.blocked_users.some(item => {
        const blocker = item.blocker_id || this.state.profile.id;
        return (blocker === note.user_id && item.blocked_id === activity.creator_id) || (blocker === activity.creator_id && item.blocked_id === note.user_id);
      })) return false;
      return activity.status === 'completed' && this.state.public_moments.some(post => post.id === note.post_id && post.author_id === note.actor_id &&
        post.author_id !== note.user_id && !post.is_published && !(post.declined_by || []).length && post.content_revision === note.event_id &&
        post.participant_ids.includes(note.user_id) && !post.approved_by.includes(note.user_id));
    }
    if (note.kind === 'activity_created') return prefs.new_activities && ['open', 'active'].includes(activity.status) &&
      (!prefs.activity_categories.length || prefs.activity_categories.some(category => (activity.categories || [activity.category]).includes(category)));
    if (note.kind === 'post_published') return prefs.new_posts && this.state.public_moments.some(post => post.id === note.post_id && post.is_published);
    if (note.kind === 'activity_liked') return activity.creator_id === note.user_id && ['open', 'active'].includes(activity.status) &&
      this.state.activity_likes.some(like => like.activity_id === note.activity_id && like.user_id === note.actor_id);
    if (note.kind === 'activity_joined') return activity.creator_id === note.user_id && ['open', 'active'].includes(activity.status) &&
      this.state.participants.some(participant => participant.activity_id === note.activity_id && participant.user_id === note.actor_id && ['joined', 'checked_in'].includes(participant.status));
    return this.#hasActivityInterest(note.activity_id, note.user_id, note.kind || 'comment');
  }

  #retireEngagement(activityId, actorId, kind) {
    this.#commentData();
    for (const note of this.state.activity_notifications) if (note.activity_id === activityId && note.actor_id === actorId && note.kind === kind && !note.read_at) note.read_at = new Date().toISOString();
  }

  #notifyHost(activityId, kind) {
    const activity = this.state.activities.find(item => item.id === activityId);
    const actor = this.state.profile;
    if (!activity || !actor?.id || activity.creator_id === actor.id || this.state.activity_notifications.some(note => note.activity_id === activityId && note.actor_id === actor.id && note.kind === kind)) return;
    const summary = kind === 'activity_liked' ? 'Liked your activity.' : 'Joined your activity.';
    const note = { id: uuid(), user_id: activity.creator_id, activity_id: activityId, post_id: null, comment_id: null,
      actor_id: actor.id, actor_name: actor.display_name, activity_title: activity.title, kind, summary, body: summary,
      change_fields: [], event_id: uuid(), created_at: new Date().toISOString(), read_at: null };
    if (this.#allowsNotification(note)) this.state.activity_notifications.push(note);
  }

  #notifyDiscovery(kind, activity, post = null) {
    this.#commentData();
    const actorId = post?.author_id || activity.creator_id;
    const knownUsers = new Set([this.state.profile.id, ...this.state.activities.map(item => item.creator_id),
      ...this.state.participants.map(item => item.user_id), ...this.state.notification_preferences.map(item => item.user_id)]);
    const eventId = uuid(), created = new Date().toISOString();
    for (const recipient of knownUsers) {
      if (recipient === actorId || this.state.activity_notifications.some(note => note.user_id === recipient && note.kind === kind &&
        (post ? note.post_id === post.id : note.activity_id === activity.id))) continue;
      const summary = post ? 'Shared a new post.' : 'Posted a new activity.';
      const note = { id: uuid(), user_id: recipient, activity_id: activity.id, post_id: post?.id || null, comment_id: null,
        actor_id: actorId, actor_name: actorId === this.state.profile.id ? this.state.profile.display_name : post?.participant_names?.[0] || activity.host_name,
        activity_title: activity.title, kind, summary, body: summary, change_fields: [], event_id: eventId, created_at: created, read_at: null };
      if (this.#allowsNotification(note)) this.state.activity_notifications.push(note);
    }
    this.#commentNotify(activity.id);
  }

  async listActivityComments(activityId, { before, limit = 50 } = {}) {
    this.#commentData();
    this.state.activity_comment_likes ||= [];
    const uid = this.state.profile.id;
    const blocked = new Set(this.state.blocked_users.filter(b => b.blocker_id === uid || !b.blocker_id).map(b => b.blocked_id));
    return this.state.activity_comments.filter(c => c.activity_id === activityId && !blocked.has(c.author_id))
      .filter(c => !before || c.created_at < before.created_at || (c.created_at === before.created_at && c.id < before.id))
      .sort((a,b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id))
      .slice(0, Math.min(100, Math.max(1, Number(limit) || 50))).reverse().map(c => {
        const likes = this.state.activity_comment_likes.filter(l => l.comment_id === c.id);
        return { ...c, parent_comment_id: c.parent_comment_id || null, like_count: likes.length, liked_by_me: likes.some(l => l.user_id === uid) };
      });
  }

  async addActivityComment(activityId, body, clientId = uuid(), parentCommentId = null) {
    this.#commentData();
    this.state.activity_comment_likes ||= [];
    const text = String(body || '').trim();
    if (!text || text.length > 2000) throw new Error('Write a comment between 1 and 2000 characters.');
    const act = this.state.activities.find(a => a.id === activityId);
    if (!act) throw new Error('Activity not found.');
    const uid = this.state.profile.id;
    const existing = this.state.activity_comments.find(c => c.id === clientId);
    if (existing) {
      if (existing.author_id === uid && existing.activity_id === activityId && existing.body === text) {
        const likes = this.state.activity_comment_likes.filter(l => l.comment_id === existing.id);
        return { ...existing, parent_comment_id: existing.parent_comment_id || null, like_count: likes.length, liked_by_me: likes.some(l => l.user_id === uid) };
      }
      throw new Error('This comment could not be sent. Please try again.');
    }
    const created = new Date().toISOString();
    const comment = { id: clientId, activity_id: activityId, author_id: uid, display_name: this.state.profile.display_name,
      parent_comment_id: parentCommentId || null, body: text, created_at: created, updated_at: created };
    this.state.activity_comments.push(comment);
    for (const p of this.state.participants.filter(p => p.activity_id === activityId && ['joined','checked_in'].includes(p.status) && p.user_id !== uid)) {
      if (!this.#notificationPreferences(p.user_id).enabled || this.state.activity_comment_preferences.some(pref => pref.activity_id === activityId && pref.user_id === p.user_id && pref.muted)) continue;
      if (this.state.blocked_users.some(b => ((b.blocker_id || uid) === p.user_id && b.blocked_id === uid) || ((b.blocker_id || uid) === uid && b.blocked_id === p.user_id))) continue;
      this.state.activity_notifications.push({id:uuid(),user_id:p.user_id,activity_id:activityId,comment_id:clientId,actor_id:uid,kind:'comment',change_fields:[],summary:'',event_id:null,
        actor_name:comment.display_name,activity_title:act.title,body:text,created_at:created,read_at:null});
    }
    this.save(); this.#commentNotify(activityId); return { ...comment, like_count: 0, liked_by_me: false };
  }

  async setActivityCommentLike(commentId, liked) {
    this.#commentData();
    this.state.activity_comment_likes ||= [];
    const uid = this.state.profile.id;
    const exists = this.state.activity_comment_likes.some(l => l.comment_id === commentId && l.user_id === uid);
    if (liked && !exists) {
      this.state.activity_comment_likes.push({ comment_id: commentId, user_id: uid, created_at: new Date().toISOString() });
    } else if (!liked && exists) {
      this.state.activity_comment_likes = this.state.activity_comment_likes.filter(l => !(l.comment_id === commentId && l.user_id === uid));
    }
    this.save();
    const count = this.state.activity_comment_likes.filter(l => l.comment_id === commentId).length;
    return { like_count: count, liked_by_me: Boolean(liked) };
  }

  async updateActivityComment(commentId, body) {
    this.#commentData();
    const text = String(body || '').trim();
    if (!text || text.length > 2000) throw new Error('Write a comment between 1 and 2000 characters.');
    const row = this.state.activity_comments.find(c=>c.id === commentId && c.author_id === this.state.profile.id);
    if (!row) throw new Error('You can only edit your own comments.');
    if (this.state.activities.some(activity => activity.cancellation_comment_id === commentId)) {
      throw new Error('Cancellation messages are kept with the activity and cannot be edited.');
    }
    row.body = text; row.updated_at = new Date().toISOString();
    this.state.activity_notifications.filter(n=>n.comment_id === commentId).forEach(n=>{n.body=text;});
    this.save(); this.#commentNotify(row.activity_id); return {...row};
  }

  async deleteActivityComment(commentId) {
    this.#commentData();
    const row = this.state.activity_comments.find(c=>c.id === commentId && c.author_id === this.state.profile.id);
    if (!row) throw new Error('You can only delete your own comments.');
    if (this.state.activities.some(activity => activity.cancellation_comment_id === commentId)) {
      throw new Error('Cancellation messages are kept with the activity and cannot be deleted.');
    }
    this.state.activity_comments = this.state.activity_comments.filter(c=>c.id!==commentId);
    this.state.activity_notifications = this.state.activity_notifications.filter(n=>n.comment_id!==commentId);
    if (Array.isArray(this.state.activity_comment_likes)) {
      this.state.activity_comment_likes = this.state.activity_comment_likes.filter(l => l.comment_id !== commentId);
    }
    this.#pruneNotifications(row.activity_id, this.state.profile.id);
    this.save(); this.#commentNotify(row.activity_id);
  }

  #canReadPostComments(postId, commentAuthor) {
    const uid = this.state.profile?.id;
    const post = this.state.public_moments.find(item => item.id === postId);
    if (!uid || !post?.is_published) return false;
    const host = this.state.activities.find(activity => activity.id === post.activity_id)?.creator_id;
    return !(this.state.blocked_users || []).some(block => {
      const blocker = block.blocker_id || uid, authors = [post.author_id, host, commentAuthor];
      return (blocker === uid && authors.includes(block.blocked_id)) || (block.blocked_id === uid && authors.includes(blocker));
    });
  }

  async listPostComments(postId, { before, limit = 50 } = {}) {
    const uid = this.state.profile?.id;
    if (!uid) throw new Error('Sign in to read comments.');
    this.state.post_comment_likes ||= [];
    return (this.state.post_comments || []).filter(comment => comment.post_id === postId && this.#canReadPostComments(postId, comment.author_id))
      .filter(comment => !before || comment.created_at < before.created_at || (comment.created_at === before.created_at && comment.id < before.id))
      .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id))
      .slice(0, Math.min(100, Math.max(1, Number(limit) || 50))).reverse().map(comment => {
        const likes = this.state.post_comment_likes.filter(l => l.comment_id === comment.id);
        return { ...comment, parent_comment_id: comment.parent_comment_id || null, like_count: likes.length, liked_by_me: likes.some(l => l.user_id === uid) };
      });
  }

  async addPostComment(postId, body, clientId = uuid(), parentCommentId = null) {
    const uid = this.state.profile?.id;
    if (!uid) throw new Error('Sign in to comment.');
    const text = String(body || '').trim();
    if (!text || text.length > 2000) throw new Error('Write a comment between 1 and 2000 characters.');
    if (!this.#canReadPostComments(postId, uid)) throw new Error('This post is unavailable.');
    this.state.post_comments ||= [];
    this.state.post_comment_likes ||= [];
    const existing = this.state.post_comments.find(comment => comment.id === clientId);
    if (existing) {
      if (existing.author_id === uid && existing.post_id === postId && existing.body === text) {
        const likes = this.state.post_comment_likes.filter(l => l.comment_id === existing.id);
        return { ...existing, parent_comment_id: existing.parent_comment_id || null, like_count: likes.length, liked_by_me: likes.some(l => l.user_id === uid) };
      }
      throw new Error('This comment could not be sent. Please try again.');
    }
    const created = new Date().toISOString();
    const comment = { id: clientId, post_id: postId, author_id: uid, display_name: this.state.profile.display_name,
      parent_comment_id: parentCommentId || null, body: text, created_at: created, updated_at: created };
    this.state.post_comments.push(comment); this.save(); return { ...comment, like_count: 0, liked_by_me: false };
  }

  async setPostCommentLike(commentId, liked) {
    const uid = this.state.profile?.id;
    if (!uid) throw new Error('Sign in to like comments.');
    this.state.post_comment_likes ||= [];
    const exists = this.state.post_comment_likes.some(l => l.comment_id === commentId && l.user_id === uid);
    if (liked && !exists) {
      this.state.post_comment_likes.push({ comment_id: commentId, user_id: uid, created_at: new Date().toISOString() });
    } else if (!liked && exists) {
      this.state.post_comment_likes = this.state.post_comment_likes.filter(l => !(l.comment_id === commentId && l.user_id === uid));
    }
    this.save();
    const count = this.state.post_comment_likes.filter(l => l.comment_id === commentId).length;
    return { like_count: count, liked_by_me: Boolean(liked) };
  }

  async deletePostComment(commentId) {
    const uid = this.state.profile?.id;
    const comment = (this.state.post_comments || []).find(item => item.id === commentId && item.author_id === uid);
    if (!uid || !comment || !this.#canReadPostComments(comment.post_id, uid)) throw new Error('Comment unavailable, or you are not its author.');
    this.state.post_comments = this.state.post_comments.filter(item => item.id !== commentId);
    if (Array.isArray(this.state.post_comment_likes)) {
      this.state.post_comment_likes = this.state.post_comment_likes.filter(l => l.comment_id !== commentId);
    }
    this.save(); return { id: commentId };
  }

  async listNotifications() {
    this.#commentData();
    const uid = this.state.profile.id;
    const blocked = new Set(this.state.blocked_users.filter(b => !b.blocker_id || b.blocker_id === uid).map(b => b.blocked_id));
    return this.state.activity_notifications.filter(n=>n.user_id === uid && !n.read_at &&
      !blocked.has(n.actor_id) && this.#allowsNotification(n))
      .sort((a,b)=>b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id)).map(n=>({...n}));
  }

  async markActivityCommentsRead(activityId, throughCreatedAt) {
    this.#commentData();
    for (const n of this.state.activity_notifications) if ((n.kind || 'comment') === 'comment' && n.user_id===this.state.profile.id && n.activity_id===activityId && !n.read_at && new Date(n.created_at)<=new Date(throughCreatedAt)) n.read_at=new Date().toISOString();
    this.save();
    for (const listener of this.commentListeners) if (!listener.activityId) listener.callback();
  }

  async markActivityUpdatesRead(activityId, throughUpdatedAt) {
    this.#commentData();
    for (const note of this.state.activity_notifications) {
      if (note.kind === 'activity_updated' && note.user_id === this.state.profile.id && note.activity_id === activityId && !note.read_at && new Date(note.created_at) <= new Date(throughUpdatedAt)) note.read_at = new Date().toISOString();
    }
    this.save();
    for (const listener of this.commentListeners) if (!listener.activityId) listener.callback();
  }

  async getActivityMuted(activityId) {
    this.#commentData();
    return Boolean(this.state.activity_comment_preferences.find(p=>p.activity_id===activityId && p.user_id===this.state.profile.id)?.muted);
  }

  async markActivityEngagementRead(activityId, throughCreatedAt) {
    this.#markNotificationRead(note => note.activity_id === activityId && ['activity_liked', 'activity_joined'].includes(note.kind), throughCreatedAt);
  }

  async markActivityDiscoveryRead(activityId, throughCreatedAt) {
    this.#markNotificationRead(note => note.activity_id === activityId && note.kind === 'activity_created', throughCreatedAt);
  }

  async markPostNotificationsRead(postId, throughCreatedAt) {
    this.#markNotificationRead(note => note.post_id === postId && note.kind === 'post_published', throughCreatedAt);
  }

  #markNotificationRead(matches, throughCreatedAt) {
    this.#commentData();
    for (const note of this.state.activity_notifications) if (matches(note) && note.user_id === this.state.profile.id && !note.read_at && new Date(note.created_at) <= new Date(throughCreatedAt)) note.read_at = new Date().toISOString();
    this.save();
    for (const listener of this.commentListeners) if (!listener.activityId) listener.callback();
  }

  async getNotificationPreferences() {
    const { user_id, ...preferences } = this.#notificationPreferences(this.state.profile.id);
    return { ...preferences, activity_categories: [...preferences.activity_categories] };
  }

  async setNotificationPreferences(preferences) {
    this.#commentData();
    if (!this.state.profile?.id) throw new Error('Sign in to change notifications.');
    if (['enabled', 'new_activities', 'new_posts'].some(key => typeof preferences[key] !== 'boolean') ||
      !Array.isArray(preferences.activity_categories) || preferences.activity_categories.length > 500 ||
      preferences.activity_categories.some(category => normalizeCategoryTag(category) === null)) throw new Error('Choose valid notification preferences.');
    const categories = canonicalizeCategories(preferences.activity_categories);
    if (categories.length !== preferences.activity_categories.length) throw new Error('Choose valid notification preferences.');
    const saved = { user_id: this.state.profile.id, enabled: preferences.enabled, new_activities: preferences.new_activities,
      new_posts: preferences.new_posts, activity_categories: categories };
    this.state.notification_preferences = this.state.notification_preferences.filter(item => item.user_id !== saved.user_id);
    this.state.notification_preferences.push(saved);
    for (const note of this.state.activity_notifications) if (note.user_id === saved.user_id && !note.read_at && !this.#allowsNotification(note)) note.read_at = new Date().toISOString();
    this.save(); this.#commentNotify(null);
    return this.getNotificationPreferences();
  }

  async setActivityMuted(activityId, muted) {
    this.#commentData(); const uid=this.state.profile.id;
    if (!uid) throw new Error('Sign in to change notifications.');
    if (!this.state.activities.some(activity => activity.id === activityId)) throw new Error('Activity not found.');
    const row=this.state.activity_comment_preferences.find(p=>p.activity_id===activityId && p.user_id===uid);
    if (row) row.muted=Boolean(muted);
    else this.state.activity_comment_preferences.push({activity_id:activityId,user_id:uid,muted:Boolean(muted)});
    if (muted) for (const note of this.state.activity_notifications) if (note.activity_id === activityId && note.user_id === uid && !note.read_at) note.read_at = new Date().toISOString();
    this.save();
  }

  subscribeActivityComments(activityId, callback) {
    this.#commentData(); const listener={activityId,callback};this.commentListeners.add(listener);
    return ()=>this.commentListeners.delete(listener);
  }

  async registerPushDevice() {}
  async unregisterPushDevice() {}

  subscribeNotifications(callback) {
    return this.subscribeActivityComments(null, callback);
  }

  async listPublicMoments() {
    this.#momentData();
    const uid = this.state.profile.id;
    const blockedIds = new Set((this.state.blocked_users || []).map((b) => b.blocked_id));
    return this.state.public_moments
      .filter(
        (m) => !blockedIds.has(m.author_id) && (m.is_published || m.participant_ids.includes(uid))
      )
      .map((m) => {
        const linked = this.state.activities.find((a) => a.id === m.activity_id);
        const likes = (this.state.post_likes || []).filter(l => l.post_id === m.id);
        return {
          ...structuredClone(m),
          categories: linked?.categories?.length ? [...linked.categories] : m.categories?.length ? [...m.categories] : [m.category || 'Other'],
          participant_names: [],
          is_phone_call: Boolean(m.is_phone_call ?? linked?.is_phone_call),
          meeting_lat: m.meeting_lat ?? linked?.meeting_lat ?? null,
          meeting_lng: m.meeting_lng ?? linked?.meeting_lng ?? null,
          comment_count: (this.state.post_comments || []).filter(c => c.post_id === m.id && !blockedIds.has(c.author_id)).length,
          like_count: likes.length,
          liked_by_me: likes.some(l => l.user_id === uid),
        };
      })
      .sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
  }

  async setPostLiked(postId, liked) {
    const uid = this.state.profile?.id;
    if (!uid) throw new Error('Sign in to like posts.');
    this.state.post_likes ||= [];
    const exists = this.state.post_likes.some(l => l.post_id === postId && l.user_id === uid);
    if (liked && !exists) {
      this.state.post_likes.push({ post_id: postId, user_id: uid, created_at: new Date().toISOString() });
    } else if (!liked && exists) {
      this.state.post_likes = this.state.post_likes.filter(l => !(l.post_id === postId && l.user_id === uid));
    }
    this.save();
    const count = this.state.post_likes.filter(l => l.post_id === postId).length;
    return { like_count: count, liked_by_me: Boolean(liked) };
  }

  async listBlockedUsers() {
    return (this.state.blocked_users || []).map((b) => ({ ...b }));
  }

  async blockUser(blockedId, displayName = 'Human') {
    const uid = this.state.profile.id;
    if (!blockedId || blockedId === uid) throw new Error('Cannot block yourself.');
    if (!Array.isArray(this.state.blocked_users)) this.state.blocked_users = [];
    if (!this.state.blocked_users.some((b) => b.blocked_id === blockedId)) {
      this.state.blocked_users.push({
        id: uuid(),
        blocker_id: uid,
        blocked_id: blockedId,
        display_name: displayName,
        created_at: new Date().toISOString(),
      });
      this.#commentData();
      for (const note of this.state.activity_notifications) if (!note.read_at && ((note.user_id === uid && note.actor_id === blockedId) || (note.user_id === blockedId && note.actor_id === uid))) note.read_at = new Date().toISOString();
      this.save();
    }
    return true;
  }

  async unblockUser(blockedId) {
    this.state.blocked_users = (this.state.blocked_users || []).filter(
      (b) => b.blocked_id !== blockedId
    );
    this.save();
    return true;
  }

  async reportContent({ targetType, targetId, reason, details = '', reportedUserId = null, screenshotFile = null }) {
    if (!Array.isArray(this.state.content_reports)) this.state.content_reports = [];
    this.state.content_reports.push({
      id: uuid(),
      reporter_id: this.state.profile.id,
      target_type: targetType,
      target_id: targetId,
      reason,
      details: String(details || '').trim(),
      reported_user_id: reportedUserId || null,
      screenshot_name: screenshotFile?.name || null,
      created_at: new Date().toISOString(),
    });
    this.save();
    return true;
  }

  async deleteAccount() {
    localStorage.removeItem(STORAGE_KEY);
    this.resetDemo();
    return true;
  }

  async createPublicMoment(activityId, { reflection }) {
    this.#momentData();
    const uid = this.state.profile?.id;
    const act = this.state.activities.find((a) => a.id === activityId);
    if (!act || act.status === 'ended_early') throw new Error('This activity is not available for posts.');
    const myPart = this.state.participants.find(p => p.activity_id === activityId && p.user_id === uid && ['joined', 'checked_in'].includes(p.status));
    if (!uid || !myPart) throw new Error('Join or host this activity before sharing an experience.');
    if (this.state.public_moments.some(moment => moment.activity_id === activityId && moment.author_id === uid)) {
      throw new Error('You have already shared a post for this activity.');
    }
    const text = this.#momentText(reflection);
    const now = new Date().toISOString();

    const moment = {
      id: uuid(),
      activity_id: activityId,
      activity_title: act.title,
      category: act.category,
      categories: act.categories?.length ? [...act.categories] : [act.category || 'Other'],
      city: act.city,
      activity_date: act.activity_date,
      author_id: uid,
      author_name: this.state.profile.display_name,
      participant_ids: [uid],
      participant_names: [],
      reflection: text,
      location_confirmed: Boolean(myPart.met_confirmed_at),
      approved_by: [uid],
      declined_by: [],
      content_revision: uuid(),
      is_published: true,
      published_at: now,
      created_at: now,
    };

    this.state.public_moments.unshift(moment);
    this.#notifyDiscovery('post_published', act, moment);
    this.save();
    return structuredClone(moment);
  }

  #momentData() {
    this.state.post_likes ||= [];
    for (const moment of this.state.public_moments) {
      moment.content_revision ||= uuid();
      moment.declined_by ||= [];
      moment.author_name ||= moment.participant_names?.[moment.participant_ids.indexOf(moment.author_id)] || 'Participant';
    }
  }

  #momentText(reflection) {
    const text = String(reflection || '').trim();
    if (!text || text.length > 1000) throw new Error('Write an experience between 1 and 1000 characters.');
    return text;
  }

  #reviewMoment(momentId, expectedRevision) {
    this.#momentData();
    const uid = this.state.profile.id;
    const m = this.state.public_moments.find((item) => item.id === momentId);
    if (!m) throw new Error('Moment not found');
    if (!uid || !m.participant_ids.includes(uid)) throw new Error('Only story participants can respond.');
    if (!expectedRevision || expectedRevision !== m.content_revision) throw Object.assign(new Error('This post changed. Open it again before responding.'), { code: '40001' });
    const hostId = this.state.activities.find(activity => activity.id === m.activity_id)?.creator_id;
    if (this.state.blocked_users.some(block => {
      const blocker = block.blocker_id || uid;
      return (blocker === uid && [m.author_id, hostId].includes(block.blocked_id)) || (block.blocked_id === uid && [m.author_id, hostId].includes(blocker));
    })) throw new Error('This post is unavailable.');
    return m;
  }

  async approvePublicMoment(momentId, expectedRevision) {
    return this.#respondToMoment(momentId, expectedRevision, true);
  }

  async declinePublicMoment(momentId, expectedRevision) {
    return this.#respondToMoment(momentId, expectedRevision, false);
  }

  #respondToMoment(momentId, expectedRevision, approve) {
    const m = this.#reviewMoment(momentId, expectedRevision), uid = this.state.profile.id;
    if (m.is_published) {
      if (approve) return structuredClone(m);
      throw new Error('This post has already been published.');
    }
    if (m.declined_by.length) {
      if (!approve && m.declined_by.includes(uid)) return structuredClone(m);
      throw new Error('This post was declined. The author must edit it before requesting approval again.');
    }
    m.approved_by = m.approved_by.filter(id => id !== uid);
    m.declined_by = m.declined_by.filter(id => id !== uid);
    (approve ? m.approved_by : m.declined_by).push(uid);
    this.#syncMomentPublication(m);
    this.#retirePostApprovalRequests(m);
    this.save();
    this.#commentNotify(m.activity_id);
    return structuredClone(m);
  }

  async updatePublicMoment(momentId, { reflection }, expectedRevision) {
    this.#momentData();
    const m = this.state.public_moments.find(item => item.id === momentId);
    if (!m || m.author_id !== this.state.profile.id) throw new Error('Only the author can edit this post.');
    if (!expectedRevision || expectedRevision !== m.content_revision) throw Object.assign(new Error('This post changed. Open it again before editing.'), { code: '40001' });
    const text = this.#momentText(reflection);
    if (m.reflection !== text) {
      m.reflection = text;
      m.content_revision = uuid();
      m.approved_by = [m.author_id];
      m.declined_by = [];
      m.is_published = true;
      m.published_at = m.published_at || new Date().toISOString();
      this.save();
    }
    return structuredClone(m);
  }

  async deletePublicMoment(momentId) {
    const post = this.state.public_moments.find(item => item.id === momentId);
    if (!post || !this.state.profile?.id || post.author_id !== this.state.profile.id) {
      throw new Error('Post unavailable, or you are not its author.');
    }
    this.state.public_moments = this.state.public_moments.filter(item => item.id !== momentId);
    this.state.post_comments = (this.state.post_comments || []).filter(comment => comment.post_id !== momentId);
    this.state.activity_notifications = (this.state.activity_notifications || []).filter(note => note.post_id !== momentId);
    this.save();
    this.#commentNotify(post.activity_id);
    return { id: momentId };
  }

  async cancelActivity(activityId, { message = '' } = {}) {
    const uid = this.state.profile?.id;
    if (!uid) throw new Error('Sign in to cancel your activity.');
    const activity = this.state.activities.find(item => item.id === activityId);
    if (!activity || activity.creator_id !== uid) throw new Error('Only the host can cancel this activity.');
    if (isCancelledActivity(activity)) return structuredClone(activity);
    const text = normalizeCancellationMessage(message);
    if (activity.status !== 'open') throw new Error('Only an upcoming activity can be cancelled.');

    // Keep the activity, host message and recipient notices in one saved change.
    // Work on a copy so a failed save cannot leave a half-cancelled demo plan.
    const previous = this.state;
    this.state = structuredClone(previous);
    let cancelled;
    try {
      this.#commentData();
      cancelled = this.state.activities.find(item => item.id === activityId);
      const now = new Date().toISOString();
      const commentId = uuid();
      Object.assign(cancelled, {
        status: 'ended_early', completed_at: now, updated_at: now,
        cancelled_at: now, cancellation_message: text, cancellation_comment_id: commentId,
      });
      const comment = {
        id: commentId, activity_id: activityId, author_id: uid,
        display_name: this.state.profile.display_name, parent_comment_id: null,
        body: cancellationCommentBody(text), created_at: now, updated_at: now,
      };
      this.state.activity_comments.push(comment);
      const recipients = new Set(this.state.participants
        .filter(item => item.activity_id === activityId && ['joined', 'checked_in'].includes(item.status))
        .map(item => item.user_id));
      for (const userId of recipients) {
        if (userId === uid) continue;
        const note = {
          id: uuid(), user_id: userId, activity_id: activityId, comment_id: commentId,
          actor_id: uid, actor_name: comment.display_name, activity_title: cancelled.title,
          kind: 'comment', body: comment.body, change_fields: [], summary: '', event_id: null,
          created_at: now, read_at: null,
        };
        if (this.#allowsNotification(note)) this.state.activity_notifications.push(note);
      }
      this.save();
    } catch (error) {
      this.state = previous;
      throw error;
    }
    try { this.#commentNotify(activityId); } catch {
      // A failed view listener must not report a durable cancellation as failed.
    }
    return structuredClone(cancelled);
  }

  async deleteActivity(activityId) {
    this.#commentData();
    const uid = this.state.profile?.id;
    if (!uid) throw new Error('Sign in to delete your activity.');
    const activity = this.state.activities.find(item => item.id === activityId);
    if (!activity || activity.creator_id !== uid) {
      throw new Error('Activity unavailable, or you are not its host.');
    }
    if (isCancelledActivity(activity)) throw new Error('Cancelled activities are kept for participants and cannot be deleted.');
    this.state.activities = this.state.activities.filter(item => item.id !== activityId);
    this.state.participants = this.state.participants.filter(item => item.activity_id !== activityId);
    this.state.activity_comments = this.state.activity_comments.filter(item => item.activity_id !== activityId);
    this.state.activity_likes = this.state.activity_likes.filter(item => item.activity_id !== activityId);
    this.state.activity_notifications = this.state.activity_notifications.filter(
      note => !(note.activity_id === activityId && !note.post_id)
    );
    this.state.safety_flags = (this.state.safety_flags || []).filter(item => item.activity_id !== activityId);
    this.save();
    this.#commentNotify(activityId);
    return { id: activityId };
  }

  #retirePostApprovalRequests(moment) {
    this.#commentData();
    for (const note of this.state.activity_notifications) if (note.kind === 'post_approval_requested' && note.post_id === moment.id && !note.read_at && !this.#allowsNotification(note)) note.read_at = new Date().toISOString();
  }

  #notifyPostApprovalRequests(moment) {
    this.#retirePostApprovalRequests(moment);
    for (const userId of moment.participant_ids) {
      if (this.state.activity_notifications.some(note => note.user_id === userId && note.kind === 'post_approval_requested' && note.post_id === moment.id && note.event_id === moment.content_revision)) continue;
      const note = { id: uuid(), user_id: userId, activity_id: moment.activity_id, post_id: moment.id, comment_id: null,
        actor_id: moment.author_id, actor_name: moment.author_name, activity_title: moment.activity_title,
        kind: 'post_approval_requested', summary: 'Review a shared experience.', body: 'Review a shared experience.', change_fields: [],
        event_id: moment.content_revision, created_at: new Date().toISOString(), read_at: null };
      if (this.#allowsNotification(note)) this.state.activity_notifications.push(note);
    }
    this.#commentNotify(moment.activity_id);
  }

  async markPostApprovalRequestsRead(postId, throughCreatedAt) {
    this.#commentData();
    if (!throughCreatedAt) return;
    for (const note of this.state.activity_notifications) if (note.user_id === this.state.profile.id && note.post_id === postId && note.kind === 'post_approval_requested' && !note.read_at && note.created_at <= throughCreatedAt) note.read_at = new Date().toISOString();
    this.save();
  }

  /**
   * Demo-mode helper: simulate the partner recording their mutual consent.
   */
  async simulatePartnerApproval(momentId) {
    const uid = this.state.profile.id;
    const m = this.state.public_moments.find((item) => item.id === momentId);
    if (!m) throw new Error('Moment not found');

    const partners = m.participant_ids.filter((id) => id !== uid);
    if (partners.length === 0) {
      m.participant_ids.push('demo-partner-sam');
      m.participant_names.push('Sam');
      m.approved_by.push('demo-partner-sam');
    } else {
      for (const pid of partners) {
        if (!m.approved_by.includes(pid)) m.approved_by.push(pid);
      }
    }
    this.#syncMomentPublication(m);
    this.#retirePostApprovalRequests(m);
    this.save();
    return m;
  }

  #syncMomentPublication(moment) {
    const wasPublished = moment.is_published;
    const required = moment.participant_ids.length >= 2 ? moment.participant_ids : [];
    const allApproved =
      required.length >= 2 && !(moment.declined_by || []).length && required.every((pid) => moment.approved_by.includes(pid));
    moment.is_published = allApproved;
    if (!allApproved) moment.published_at = null;
    if (wasPublished && !allApproved) {
      this.#commentData();
      for (const note of this.state.activity_notifications) if (note.kind === 'post_published' && note.post_id === moment.id && !note.read_at) note.read_at = new Date().toISOString();
    }
    if (allApproved) {
      moment.published_at = moment.published_at || new Date().toISOString();
      if (!wasPublished) {
        const activity = this.state.activities.find(item => item.id === moment.activity_id);
        if (activity) this.#notifyDiscovery('post_published', activity, moment);
      }
    }
  }
}

export const demoStore = new DemoStore();

