import { localDateISO, uuid } from './constants.js';

const STORAGE_KEY = 'wannajoin_demo_state_v1';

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
    version: 1,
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

class DemoStore {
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
        if (parsed && parsed.version === 1 && Array.isArray(parsed.activities)) {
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
    const uid = this.state.profile.id;
    const blockedIds = new Set((this.state.blocked_users || []).map((b) => b.blocked_id));
    return this.state.activities
      .filter((a) => !blockedIds.has(a.creator_id))
      .map((a) => {
        const activeParticipants = this.state.participants.filter(
          (p) => p.activity_id === a.id && p.status !== 'left'
        );
        const myParticipation = activeParticipants.find((p) => p.user_id === uid) || null;
        return {
          ...a,
          categories: Array.isArray(a.categories) && a.categories.length ? a.categories : [a.category || 'Other'],
          participant_count: activeParticipants.length,
          participants: activeParticipants.map((p) => ({ ...p })),
          my_participation: myParticipation ? { ...myParticipation } : null,
        };
      });
  }

  async createActivity(input) {
    const profile = this.state.profile;
    const id = uuid();
    const rawCats = Array.isArray(input.categories) && input.categories.length
      ? input.categories
      : [input.category || 'Other'];
    const isPhone = Boolean(input.is_phone_call || (rawCats.length === 1 && rawCats[0] === 'Phone Call'));
    const categories = isPhone && !rawCats.includes('Phone Call') ? ['Phone Call', ...rawCats] : rawCats;
    const primaryCat = categories[0] || 'Other';
    const activity = {
      id,
      creator_id: profile.id,
      host_name: profile.display_name,
      host_completed_count: profile.completed_count,
      title: String(input.title || '').trim(),
      category: primaryCat,
      categories,
      city: isPhone ? 'Any city' : String(input.city || '').trim(),
      meeting_spot: isPhone ? null : String(input.meeting_spot || '').trim(),
      is_phone_call: isPhone,
      activity_date: input.activity_date,
      start_time: input.start_time,
      end_time: input.end_time,
      max_people: Number(input.max_people) || 2,
      status: 'open',
      started_at: null,
      completed_at: null,
      created_at: new Date().toISOString(),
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
      this.save();
    }
  }

  /**
   * Store check-in GPS & private safety-vault metadata.
   * Note: Check-in photo is NEVER stored in public_moments or shown publicly.
   */
  async submitCheckIn(activityId, { lat, lng, photoBlob, simulated = false }) {
    const uid = this.state.profile.id;
    const act = this.state.activities.find((a) => a.id === activityId);
    const row = this.state.participants.find(
      (p) => p.activity_id === activityId && p.user_id === uid && p.status !== 'left'
    );
    if (!act || !row) throw new Error('You must join this activity first.');

    const now = Date.now();
    const vaultPath = `${activityId}/${uid}.jpg`;
    row.checkin_lat = lat;
    row.checkin_lng = lng;
    row.checkin_photo_path = vaultPath;
    row.checked_in_at = new Date(now).toISOString();
    row.status = 'checked_in';
    row.vault_receipt = {
      bucket: 'safety-vault',
      path: vaultPath,
      bytes: photoBlob?.size || 0,
      simulated,
      expires_at: new Date(now + 48 * 3600 * 1000).toISOString(),
      retained_by_flag: false,
    };

    this.#maybeActivateInPersonSession(activityId);
    this.save();
    return row;
  }

  /**
   * Demo-mode helper: simulate the other participant completing their Safety Handshake.
   */
  async simulatePartnerCheckIn(activityId) {
    const uid = this.state.profile.id;
    const act = this.state.activities.find((a) => a.id === activityId);
    if (!act) throw new Error('Activity not found');

    let partner = this.state.participants.find(
      (p) => p.activity_id === activityId && p.user_id !== uid && p.status !== 'left'
    );

    if (!partner) {
      partner = {
        id: uuid(),
        activity_id: activityId,
        user_id: 'demo-partner-sam',
        display_name: 'Sam',
        role: 'guest',
        status: 'joined',
        checkin_lat: null,
        checkin_lng: null,
        checkin_photo_path: null,
        checked_in_at: null,
        vault_receipt: null,
      };
      this.state.participants.push(partner);
    }

    const now = Date.now();
    partner.checkin_lat = 59.9142;
    partner.checkin_lng = 10.7531;
    partner.checkin_photo_path = `${activityId}/${partner.user_id}.jpg`;
    partner.checked_in_at = new Date(now).toISOString();
    partner.status = 'checked_in';
    partner.vault_receipt = {
      bucket: 'safety-vault',
      path: partner.checkin_photo_path,
      bytes: 18420,
      simulated: true,
      expires_at: new Date(now + 48 * 3600 * 1000).toISOString(),
      retained_by_flag: false,
    };

    this.#maybeActivateInPersonSession(activityId);
    this.save();
    return partner;
  }

  #maybeActivateInPersonSession(activityId) {
    const act = this.state.activities.find((a) => a.id === activityId);
    if (!act) return;
    const active = this.state.participants.filter(
      (p) => p.activity_id === activityId && p.status !== 'left'
    );
    const checkedInCount = active.filter((p) => p.status === 'checked_in').length;
    if (active.length >= 2 && checkedInCount >= 2 && act.status === 'open') {
      act.status = 'active';
      act.started_at = new Date().toISOString();
    }
  }

  async startPhoneCallSession(activityId) {
    const act = this.state.activities.find((a) => a.id === activityId);
    if (!act || !act.is_phone_call) throw new Error('Not a Phone Call activity.');
    act.status = 'active';
    act.started_at = act.started_at || new Date().toISOString();
    this.save();
    return act;
  }

  async completeActivity(activityId) {
    const act = this.state.activities.find((a) => a.id === activityId);
    if (!act) throw new Error('Activity not found');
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
      retain_vault_evidence: true,
      created_at: new Date().toISOString(),
    });

    // Preserve safety-vault evidence beyond 48h when flagged
    for (const p of this.state.participants) {
      if (p.activity_id === activityId && p.vault_receipt) {
        p.vault_receipt.retained_by_flag = true;
      }
    }

    if (endSession) {
      act.status = 'ended_early';
      act.completed_at = new Date().toISOString();
    }
    this.save();
    return true;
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

  async createPublicMoment(activityId, { reflection, photoDataUrl = null }) {
    const uid = this.state.profile.id;
    const act = this.state.activities.find((a) => a.id === activityId);
    if (!act) throw new Error('Activity not found');

    const activeParticipants = this.state.participants.filter(
      (p) => p.activity_id === activityId && p.status !== 'left' && p.status !== 'walked_away'
    );
    const participantIds = activeParticipants.map((p) => p.user_id);
    const participantNames = activeParticipants.map((p) => p.display_name);

    const existing = this.state.public_moments.find((m) => m.activity_id === activityId);
    if (existing) {
      existing.reflection = String(reflection || '').trim();
      if (photoDataUrl) existing.photo_url = photoDataUrl;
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
      photo_url: photoDataUrl || null,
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
    if (allApproved) {
      moment.is_published = true;
      moment.published_at = moment.published_at || new Date().toISOString();
    }
  }
}

export const demoStore = new DemoStore();

