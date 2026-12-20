import { localDateISO, uuid } from './constants.js';
import { activityChanges, normalizeActivity, changedActivityFields, activityChangeSummary } from './activity-data.js';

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
        title: '20-minute decompressing walk-and-talk call',
        category: 'Phone Call',
        categories: ['Phone Call', 'Walk'],
        city: 'Any city',
        meeting_spot: null,
        is_phone_call: true,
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
    const rawCats = Array.isArray(input.categories) && input.categories.length
      ? input.categories
      : [input.category || 'Other'];
    const isPhone = Boolean(input.is_phone_call || (rawCats.length === 1 && rawCats[0] === 'Phone Call'));
    const created = new Date().toISOString();
    const activity = {
      id,
      creator_id: profile.id,
      host_name: profile.display_name,
      host_completed_count: profile.completed_count,
      ...normalizeActivity({ ...input, city: isPhone ? 'Any city' : input.city, meeting_spot: isPhone ? null : input.meeting_spot,
        meeting_lat: isPhone ? null : input.meeting_lat, meeting_lng: isPhone ? null : input.meeting_lng }),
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
    const revision = activity.updated_at || activity.created_at;
    if (expectedUpdatedAt != null && new Date(expectedUpdatedAt).getTime() !== new Date(revision).getTime()) {
      throw Object.assign(new Error('This activity changed. Reload it before saving.'), { code: '40001' });
    }
    if ('category' in changes && !('categories' in changes)) changes.categories = [changes.category];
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
      if (recipient === uid || this.state.activity_comment_preferences.some(p => p.activity_id === activityId && p.user_id === recipient && p.muted)) continue;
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
    if (liked && !existing) this.state.activity_likes.push({ activity_id: activityId, user_id: uid, created_at: new Date().toISOString() });
    else if (!liked && existing) this.state.activity_likes = this.state.activity_likes.filter(like => like.activity_id !== activityId || like.user_id !== uid);
    this.#pruneNotifications(activityId, uid);
    this.save(); this.#commentNotify(activityId);
    return { liked_by_me: Boolean(liked), like_count: this.state.activity_likes.filter(like => like.activity_id === activityId).length };
  }

  async joinActivity(activityId) {
    const uid = this.state.profile.id;
    const act = this.state.activities.find((a) => a.id === activityId);
    if (!act) throw new Error('Activity not found');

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
    this.save();
    return true;
  }

  async leaveActivity(activityId) {
    const uid = this.state.profile.id;
    const row = this.state.participants.find(
      (p) => p.activity_id === activityId && p.user_id === uid
    );
    if (row) {
      row.status = 'left';
      this.#pruneNotifications(activityId, uid);
      this.save();
    }
  }

  async submitCheckIn(activityId, { lat, lng, accuracy = 12, capturedAt = new Date().toISOString() } = {}) {
    const uid = this.state.profile.id;
    const act = this.state.activities.find(a => a.id === activityId);
    const row = this.state.participants.find(p => p.activity_id === activityId && p.user_id === uid && ['joined','checked_in'].includes(p.status));
    if (!act || !row || !['open','active'].includes(act.status)) throw new Error('Join an open meetup first.');
    if (!act.is_phone_call && (!Number.isFinite(lat) || !Number.isFinite(lng) || accuracy > 100 || accuracy <= 0 || Date.now()-new Date(capturedAt).getTime()>120000)) {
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

  async startPhoneCallSession(activityId) { return this.submitCheckIn(activityId); }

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
    this.commentListeners ||= new Set();
  }

  #hasActivityInterest(activityId, userId, kind) {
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

  async listActivityComments(activityId, { before, limit = 50 } = {}) {
    this.#commentData();
    const blocked = new Set(this.state.blocked_users.filter(b => b.blocker_id === this.state.profile.id || !b.blocker_id).map(b => b.blocked_id));
    return this.state.activity_comments.filter(c => c.activity_id === activityId && !blocked.has(c.author_id))
      .filter(c => !before || c.created_at < before.created_at || (c.created_at === before.created_at && c.id < before.id))
      .sort((a,b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id))
      .slice(0, Math.min(100, Math.max(1, Number(limit) || 50))).reverse().map(c => ({ ...c }));
  }

  async addActivityComment(activityId, body, clientId = uuid()) {
    this.#commentData();
    const text = String(body || '').trim();
    if (!text || text.length > 2000) throw new Error('Write a comment between 1 and 2000 characters.');
    const act = this.state.activities.find(a => a.id === activityId);
    if (!act) throw new Error('Activity not found.');
    const uid = this.state.profile.id;
    const existing = this.state.activity_comments.find(c => c.id === clientId);
    if (existing) {
      if (existing.author_id === uid && existing.activity_id === activityId && existing.body === text) return {...existing};
      throw new Error('This comment could not be sent. Please try again.');
    }
    const created = new Date().toISOString();
    const comment = { id: clientId, activity_id: activityId, author_id: uid, display_name: this.state.profile.display_name,
      body: text, created_at: created, updated_at: created };
    this.state.activity_comments.push(comment);
    for (const p of this.state.participants.filter(p => p.activity_id === activityId && ['joined','checked_in'].includes(p.status) && p.user_id !== uid)) {
      if (this.state.activity_comment_preferences.some(pref => pref.activity_id === activityId && pref.user_id === p.user_id && pref.muted)) continue;
      if (this.state.blocked_users.some(b => ((b.blocker_id || uid) === p.user_id && b.blocked_id === uid) || ((b.blocker_id || uid) === uid && b.blocked_id === p.user_id))) continue;
      this.state.activity_notifications.push({id:uuid(),user_id:p.user_id,activity_id:activityId,comment_id:clientId,actor_id:uid,kind:'comment',change_fields:[],summary:'',event_id:null,
        actor_name:comment.display_name,activity_title:act.title,body:text,created_at:created,read_at:null});
    }
    this.save(); this.#commentNotify(activityId); return {...comment};
  }

  async updateActivityComment(commentId, body) {
    this.#commentData();
    const text = String(body || '').trim();
    if (!text || text.length > 2000) throw new Error('Write a comment between 1 and 2000 characters.');
    const row = this.state.activity_comments.find(c=>c.id === commentId && c.author_id === this.state.profile.id);
    if (!row) throw new Error('You can only edit your own comments.');
    row.body = text; row.updated_at = new Date().toISOString();
    this.state.activity_notifications.filter(n=>n.comment_id === commentId).forEach(n=>{n.body=text;});
    this.save(); this.#commentNotify(row.activity_id); return {...row};
  }

  async deleteActivityComment(commentId) {
    this.#commentData();
    const row = this.state.activity_comments.find(c=>c.id === commentId && c.author_id === this.state.profile.id);
    if (!row) throw new Error('You can only delete your own comments.');
    this.state.activity_comments = this.state.activity_comments.filter(c=>c.id!==commentId);
    this.state.activity_notifications = this.state.activity_notifications.filter(n=>n.comment_id!==commentId);
    this.#pruneNotifications(row.activity_id, this.state.profile.id);
    this.save(); this.#commentNotify(row.activity_id);
  }

  async listNotifications() {
    this.#commentData();
    const uid = this.state.profile.id;
    const blocked = new Set(this.state.blocked_users.filter(b => !b.blocker_id || b.blocker_id === uid).map(b => b.blocked_id));
    return this.state.activity_notifications.filter(n=>n.user_id === uid && !n.read_at &&
      !blocked.has(n.actor_id) && this.#hasActivityInterest(n.activity_id, uid, n.kind || 'comment'))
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

  async setActivityMuted(activityId, muted) {
    this.#commentData(); const uid=this.state.profile.id;
    if (!uid) throw new Error('Sign in to change notifications.');
    if (!this.state.activities.some(activity => activity.id === activityId)) throw new Error('Activity not found.');
    const row=this.state.activity_comment_preferences.find(p=>p.activity_id===activityId && p.user_id===uid);
    if (row) row.muted=Boolean(muted);
    else this.state.activity_comment_preferences.push({activity_id:activityId,user_id:uid,muted:Boolean(muted)});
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
    const uid = this.state.profile.id;
    const blockedIds = new Set((this.state.blocked_users || []).map((b) => b.blocked_id));
    return this.state.public_moments
      .filter(
        (m) => !blockedIds.has(m.author_id) && (m.is_published || m.participant_ids.includes(uid))
      )
      .map((m) => ({ ...m }))
      .sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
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
        blocked_id: blockedId,
        display_name: displayName,
        created_at: new Date().toISOString(),
      });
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

  async reportContent({ targetType, targetId, reason, details = '' }) {
    if (!Array.isArray(this.state.content_reports)) this.state.content_reports = [];
    this.state.content_reports.push({
      id: uuid(),
      reporter_id: this.state.profile.id,
      target_type: targetType,
      target_id: targetId,
      reason,
      details: String(details || '').trim(),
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
    const uid = this.state.profile.id;
    const act = this.state.activities.find((a) => a.id === activityId);
    if (!act) throw new Error('Activity not found');

    if (act.status !== 'completed') throw new Error('Complete the meetup first.');
    const activeParticipants = this.state.participants.filter(p => p.activity_id === activityId && p.status === 'checked_in' && p.met_confirmed_at);
    if (activeParticipants.length < 2) throw new Error('Both participants must confirm.');
    const participantIds = activeParticipants.map((p) => p.user_id);
    const participantNames = activeParticipants.map((p) => p.display_name);

    const existing = this.state.public_moments.find((m) => m.activity_id === activityId);
    if (existing) {
      existing.reflection = String(reflection || '').trim();
      existing.approved_by = [uid];
      if (!existing.approved_by.includes(uid)) existing.approved_by.push(uid);
      this.#syncMomentPublication(existing);
      this.save();
      return existing;
    }

    const moment = {
      id: uuid(),
      activity_id: activityId,
      activity_title: act.title,
      category: act.category,
      city: act.city,
      activity_date: act.activity_date,
      author_id: uid,
      participant_ids: participantIds.length ? participantIds : [uid],
      participant_names: participantNames.length ? participantNames : [this.state.profile.display_name],
      reflection: String(reflection || '').trim(),
      location_confirmed: !act.is_phone_call,
      approved_by: [uid],
      is_published: false,
      published_at: null,
      created_at: new Date().toISOString(),
    };

    this.#syncMomentPublication(moment);
    this.state.public_moments.unshift(moment);
    this.save();
    return moment;
  }

  async approvePublicMoment(momentId) {
    const uid = this.state.profile.id;
    const m = this.state.public_moments.find((item) => item.id === momentId);
    if (!m) throw new Error('Moment not found');
    if (!m.approved_by.includes(uid)) {
      m.approved_by.push(uid);
    }
    this.#syncMomentPublication(m);
    this.save();
    return m;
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
    this.save();
    return m;
  }

  #syncMomentPublication(moment) {
    const required = moment.participant_ids.length >= 2 ? moment.participant_ids : [];
    const allApproved =
      required.length >= 2 && required.every((pid) => moment.approved_by.includes(pid));
    moment.is_published = allApproved;
    if (allApproved) {
      moment.published_at = moment.published_at || new Date().toISOString();
    }
  }
}

export const demoStore = new DemoStore();

