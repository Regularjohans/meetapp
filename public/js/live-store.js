import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../config.js';
import { authRedirectUrl, isAuthCallback, isNativeApp } from './auth.js';

/**
 * LiveStore connects directly to Supabase when credentials are provided in public/config.js.
 * The Supabase ESM bundle is imported dynamically so Demo Mode incurs zero external requests.
 */
export class LiveStore {
  constructor() {
    this.supabase = null;
    this.user = null;
    this.profile = null;
    this.onAuthChangeCallback = null;
  }

  setAuthChangeHandler(fn) {
    this.onAuthChangeCallback = fn;
  }

  async init() {
    const mod = await import('https://esm.sh/@supabase/supabase-js@2');
    this.supabase = mod.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: 'pkce',
      },
    });

    await this.supabase.auth.getSession();
    const { data, error } = await this.supabase.auth.getUser();
    if (!error && data?.user) {
      this.user = data.user;
      await this.#ensureProfile();
    }

    this.#cleanAuthParamsFromUrl();

    this.supabase.auth.onAuthStateChange((event, session) => {
      const nextUser = session?.user || null;
      if (nextUser?.id !== this.user?.id) this.profile = null;
      this.user = nextUser;
      if (nextUser) {
        this.#cleanAuthParamsFromUrl();
      } else {
        this.profile = null;
      }
      if (this.onAuthChangeCallback) {
        // Supabase holds the auth lock while notifying listeners. Database reads
        // (including those triggered by rendering) must run after it releases it.
        setTimeout(() => {
          if (this.user?.id === nextUser?.id) this.onAuthChangeCallback(event, nextUser);
        }, 0);
      }
    });

    return this.user;
  }

  #cleanAuthParamsFromUrl() {
    const search = window.location.search || '';
    const hash = window.location.hash || '';
    if (
      search.includes('code=') ||
      hash.includes('access_token=') ||
      hash.includes('refresh_token=')
    ) {
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }

  async getSessionUser() {
    if (!this.supabase) return null;
    const { data } = await this.supabase.auth.getUser();
    this.user = data?.user || null;
    return this.user;
  }

  async sendMagicLink(email) {
    const isNative = Boolean(window.Capacitor?.isNativePlatform?.());
    const platform = window.Capacitor?.getPlatform?.();
    const redirectTo = isNative
      ? (platform === 'android'
          ? 'app.meetapp.mobile://auth-callback'
          : 'app.wannajoin.mobile://auth-callback')
      : window.location.origin + window.location.pathname;

    const { error } = await this.supabase.auth.signInWithOtp({
      email: String(email || '').trim(),
      options: { emailRedirectTo: redirectTo },
    });
    if (error) throw error;
  }

  async handleAuthCallbackUrl(rawUrl) {
    if (!this.supabase || !isAuthCallback(rawUrl)) return null;
    const url = new URL(rawUrl);
    const params = new URLSearchParams(url.hash.replace(/^#/, ''));
    if (url.searchParams.get('error') || params.get('error')) {
      throw new Error('Sign-in was cancelled or could not be completed. Please try again.');
    }
    const code = url.searchParams.get('code');
    if (code) {
      const { data, error } = await this.supabase.auth.exchangeCodeForSession(code);
      if (error) throw error;
      this.user = data?.user || null;
    } else {
      const access_token = params.get('access_token');
      const refresh_token = params.get('refresh_token');
      if (access_token && refresh_token) {
        const { data, error } = await this.supabase.auth.setSession({
          access_token,
          refresh_token,
        });
        if (error) throw error;
        this.user = data?.user || null;
      }
    }
    if (this.user) await this.#ensureProfile();
    return this.user;
  }

  async verifyEmailOtp(email, token) {
    const { data, error } = await this.supabase.auth.verifyOtp({
      email: String(email || '').trim(),
      token: String(token || '').trim(),
      type: 'email',
    });
    if (error) throw error;
    this.user = data?.user || null;
    if (this.user) {
      await this.#ensureProfile();
    }
    return this.user;
  }

  async signInWithPassword(email, password) {
    const { data, error } = await this.supabase.auth.signInWithPassword({
      email: String(email || '').trim(),
      password: String(password || ''),
    });
    if (error) throw error;
    this.user = data?.user || null;
    if (this.user) {
      await this.#ensureProfile();
    }
    return this.user;
  }

  async signUpWithPassword(email, password) {
    const { data, error } = await this.supabase.auth.signUp({
      email: String(email || '').trim(),
      password: String(password || ''),
    });
    if (error) throw error;
    this.user = data?.session?.user || null;
    if (data?.session && this.user) {
      await this.#ensureProfile();
    }
    return { user: data?.user || null, hasSession: Boolean(data?.session) };
  }

  async getOAuthProviders() {
    if (this.providerSettings && Date.now() - this.providerSettingsAt < 60000) {
      return this.providerSettings;
    }
    try {
      const response = await fetch(`${SUPABASE_URL}/auth/v1/settings`, {
        headers: { apikey: SUPABASE_ANON_KEY },
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) return [];
      const settings = await response.json();
      this.providerSettings = ['google', 'apple'].filter((name) => settings.external?.[name] === true);
      this.providerSettingsAt = Date.now();
      return this.providerSettings;
    } catch {
      // Email sign-in remains usable if provider discovery is unavailable.
      return [];
    }
  }

  async signInWithOAuth(provider) {
    if (!['google', 'apple'].includes(provider)) throw new Error('Unsupported sign-in provider.');
    const native = isNativeApp();
    const browser = window.Capacitor?.Plugins?.Browser;
    if (native && !browser) throw new Error('Please update the app to use Google or Apple sign-in.');
    const { data, error } = await this.supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: authRedirectUrl(), skipBrowserRedirect: native },
    });
    if (error) throw error;
    if (native) {
      if (!data?.url) throw new Error('Could not start sign-in. Please try again.');
      await browser.open({ url: data.url });
    }
  }

  async signOut() {
    const { error } = await this.supabase.auth.signOut();
    if (error) throw error;
    this.user = null;
    this.profile = null;
  }

  async #ensureProfile() {
    if (!this.user) return null;
    const { data, error } = await this.supabase
      .from('profiles')
      .select('id, display_name, home_city, completed_count')
      .eq('id', this.user.id)
      .maybeSingle();

    if (error) throw error;
    if (data) {
      this.profile = data;
      return data;
    }

    const fallbackName = (this.user.email || 'Human').split('@')[0].slice(0, 24) || 'Human';
    const { data: inserted, error: insErr } = await this.supabase
      .from('profiles')
      .insert({
        id: this.user.id,
        display_name: fallbackName,
        home_city: 'Oslo',
        completed_count: 0,
      })
      .select('id, display_name, home_city, completed_count')
      .single();

    if (insErr) throw insErr;
    this.profile = inserted;
    return inserted;
  }

  async getProfile() {
    if (!this.user) return null;
    if (!this.profile) {
      return this.#ensureProfile();
    }
    const { data, error } = await this.supabase
      .from('profiles')
      .select('id, display_name, home_city, completed_count')
      .eq('id', this.user.id)
      .single();
    if (error) throw error;
    this.profile = data;
    return data;
  }

  async updateProfile({ display_name, home_city }) {
    if (!this.user) throw new Error('Please sign in first.');
    const { data, error } = await this.supabase
      .from('profiles')
      .update({
        display_name: String(display_name || '').trim() || 'Human',
        home_city: String(home_city || '').trim() || 'Oslo',
      })
      .eq('id', this.user.id)
      .select('id, display_name, home_city, completed_count')
      .single();
    if (error) throw error;
    this.profile = data;
    return data;
  }

  async listActivities() {
    let { data: activities, error } = await this.supabase
      .from('activities')
      .select(
        'id, creator_id, title, category, categories, city, meeting_spot, is_phone_call, activity_date, start_time, end_time, max_people, status, started_at, completed_at, created_at, host:profiles!creator_id(display_name, completed_count)'
      )
      .order('activity_date', { ascending: true })
      .order('start_time', { ascending: true });

    // Graceful fallback if live DB hasn't applied `categories` migration yet
    if (error && /categories|42703|PGRST204/i.test(`${error.code || ''} ${error.message || ''}`)) {
      const retry = await this.supabase
        .from('activities')
        .select(
          'id, creator_id, title, category, city, meeting_spot, is_phone_call, activity_date, start_time, end_time, max_people, status, started_at, completed_at, created_at, host:profiles!creator_id(display_name, completed_count)'
        )
        .order('activity_date', { ascending: true })
        .order('start_time', { ascending: true });
      activities = retry.data;
      error = retry.error;
    }

    if (error) throw error;

    const { data: countRows } = await this.supabase
      .from('activity_participant_counts')
      .select('activity_id, participant_count');

    const countMap = new Map((countRows || []).map((r) => [r.activity_id, r.participant_count]));

    // Only fetch participant rows for activities the user is permitted to see (activities they joined)
    let participantMap = new Map();
    if (this.user) {
      const { data: myRows } = await this.supabase
        .from('participants')
        .select(
          'id, activity_id, user_id, role, status, checked_in_at, profile:profiles!user_id(display_name)'
        );
      for (const r of myRows || []) {
        if (!participantMap.has(r.activity_id)) participantMap.set(r.activity_id, []);
        participantMap.get(r.activity_id).push({
          ...r,
          display_name: r.profile?.display_name || 'Human',
        });
      }
    }

    const blockedIds = await this.#getBlockedUserIds();

    return (activities || [])
      .filter((a) => !blockedIds.has(a.creator_id))
      .map((a) => {
        const parts = (participantMap.get(a.id) || []).filter((p) => p.status !== 'left');
        const myPart = this.user ? parts.find((p) => p.user_id === this.user.id) || null : null;
        return {
          ...a,
          categories: Array.isArray(a.categories) && a.categories.length ? a.categories : [a.category || 'Other'],
          host_name: a.host?.display_name || 'Human',
          host_completed_count: a.host?.completed_count ?? 0,
          participant_count: countMap.get(a.id) ?? parts.length,
          participants: parts,
          my_participation: myPart,
        };
      });
  }

  async createActivity(input) {
    if (!this.user) throw new Error('Please sign in under the Me tab to post an activity.');
    const rawCats = Array.isArray(input.categories) && input.categories.length
      ? input.categories
      : [input.category || 'Other'];
    const isPhone = Boolean(input.is_phone_call || (rawCats.length === 1 && rawCats[0] === 'Phone Call'));
    const categories = isPhone && !rawCats.includes('Phone Call') ? ['Phone Call', ...rawCats] : rawCats;
    const primaryCat = categories[0] || 'Other';

    const payload = {
      creator_id: this.user.id,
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
    };

    let { data: activity, error } = await this.supabase
      .from('activities')
      .insert(payload)
      .select('*')
      .single();

    if (error && /categories|42703|PGRST204/i.test(`${error.code || ''} ${error.message || ''}`)) {
      const { categories: _drop, ...fallbackPayload } = payload;
      const retry = await this.supabase
        .from('activities')
        .insert(fallbackPayload)
        .select('*')
        .single();
      activity = retry.data;
      error = retry.error;
    }

    if (error) throw error;

    const { error: partErr } = await this.supabase.from('participants').insert({
      activity_id: activity.id,
      user_id: this.user.id,
      role: 'host',
      status: 'joined',
    });
    if (partErr) throw partErr;

    return activity;
  }

  async joinActivity(activityId) {
    if (!this.user) throw new Error('Please sign in under the Me tab to join an activity.');
    const { error } = await this.supabase.from('participants').upsert(
      {
        activity_id: activityId,
        user_id: this.user.id,
        role: 'guest',
        status: 'joined',
      },
      { onConflict: 'activity_id,user_id' }
    );
    if (error) throw error;
    return true;
  }

  async leaveActivity(activityId) {
    if (!this.user) return;
    const { error } = await this.supabase
      .from('participants')
      .update({ status: 'left' })
      .eq('activity_id', activityId)
      .eq('user_id', this.user.id);
    if (error) throw error;
  }

  /**
   * Upload live check-in photo ONLY to private safety-vault bucket at {activity_id}/{auth.uid()}.jpg.
   */
  async submitCheckIn(activityId, { lat, lng, photoBlob }) {
    if (!this.user) throw new Error('Please sign in first.');
    if (!photoBlob) throw new Error('Live photo capture is required.');

    const path = `${activityId}/${this.user.id}.jpg`;
    const { error: upErr } = await this.supabase.storage
      .from('safety-vault')
      .upload(path, photoBlob, {
        contentType: 'image/jpeg',
        upsert: false,
      });
    // safety-vault is strictly insert-only; ignore 409/already-exists if already uploaded for this activity
    if (upErr && !/already exists|duplicate/i.test(upErr.message || '') && upErr.statusCode !== '409') {
      throw upErr;
    }

    const nowIso = new Date().toISOString();
    const { error: partErr } = await this.supabase
      .from('participants')
      .update({
        checkin_lat: lat,
        checkin_lng: lng,
        checkin_photo_path: path,
        checked_in_at: nowIso,
        status: 'checked_in',
      })
      .eq('activity_id', activityId)
      .eq('user_id', this.user.id);

    if (partErr) throw partErr;

    // Check if at least 2 active participants are checked in; if so, transition activity to active
    const { data: parts } = await this.supabase
      .from('participants')
      .select('status')
      .eq('activity_id', activityId)
      .neq('status', 'left');

    const checkedInCount = (parts || []).filter((p) => p.status === 'checked_in').length;
    if (checkedInCount >= 2) {
      await this.supabase
        .from('activities')
        .update({ status: 'active', started_at: nowIso })
        .eq('id', activityId)
        .eq('status', 'open');
    }
    return true;
  }

  async startPhoneCallSession(activityId) {
    if (!this.user) throw new Error('Please sign in first.');
    const { error } = await this.supabase
      .from('activities')
      .update({ status: 'active', started_at: new Date().toISOString() })
      .eq('id', activityId);
    if (error) throw error;
  }

  async completeActivity(activityId) {
    if (!this.user) throw new Error('Please sign in first.');
    const { error } = await this.supabase.rpc('complete_activity', {
      p_activity_id: activityId,
    });
    if (error) throw error;
  }

  async walkAwayActivity(activityId) {
    if (!this.user) throw new Error('Please sign in first.');
    await this.supabase
      .from('participants')
      .update({ status: 'walked_away' })
      .eq('activity_id', activityId)
      .eq('user_id', this.user.id);

    const { error } = await this.supabase
      .from('activities')
      .update({ status: 'ended_early', completed_at: new Date().toISOString() })
      .eq('id', activityId);
    if (error) throw error;
  }

  async flagSafetyIssue(activityId, { reason, details, endSession = true }) {
    if (!this.user) throw new Error('Please sign in first.');
    const { error } = await this.supabase.from('safety_flags').insert({
      activity_id: activityId,
      reporter_id: this.user.id,
      reason,
      details: String(details || '').trim(),
      retain_vault_evidence: true,
    });
    if (error) throw error;

    if (endSession) {
      await this.supabase
        .from('activities')
        .update({ status: 'ended_early', completed_at: new Date().toISOString() })
        .eq('id', activityId);
    }
  }

  async listPublicMoments() {
    const { data, error } = await this.supabase
      .from('public_moments')
      .select(
        'id, activity_id, author_id, reflection, photo_url, approved_by, is_published, published_at, created_at, activity:activities(title, category, city, activity_date)'
      )
      .order('created_at', { ascending: false });

    if (error) throw error;

    const blockedIds = await this.#getBlockedUserIds();

    return (data || [])
      .filter((m) => !blockedIds.has(m.author_id))
      .map((m) => ({
        ...m,
        activity_title: m.activity?.title || 'Meetup',
        category: m.activity?.category || 'Other',
        city: m.activity?.city || '',
        activity_date: m.activity?.activity_date || '',
        participant_names: [],
        participant_ids: m.approved_by || [],
      }));
  }

  async createPublicMoment(activityId, { reflection, photoBlob = null }) {
    if (!this.user) throw new Error('Please sign in first.');

    let photoUrl = null;
    if (photoBlob) {
      const path = `${activityId}/${this.user.id}-${Date.now()}.jpg`;
      const { error: upErr } = await this.supabase.storage
        .from('public-moments')
        .upload(path, photoBlob, { contentType: 'image/jpeg' });
      if (upErr) throw upErr;
      const { data: pub } = this.supabase.storage.from('public-moments').getPublicUrl(path);
      photoUrl = pub?.publicUrl || null;
    }

    const { data, error } = await this.supabase
      .from('public_moments')
      .insert({
        activity_id: activityId,
        author_id: this.user.id,
        reflection: String(reflection || '').trim(),
        photo_url: photoUrl,
        approved_by: [this.user.id],
      })
      .select('*')
      .single();

    if (error) throw error;
    return data;
  }

  async approvePublicMoment(momentId) {
    if (!this.user) throw new Error('Please sign in first.');
    const { data: existing, error: fetchErr } = await this.supabase
      .from('public_moments')
      .select('id, approved_by')
      .eq('id', momentId)
      .single();
    if (fetchErr) throw fetchErr;

    const next = Array.from(new Set([...(existing.approved_by || []), this.user.id]));
    const { data, error } = await this.supabase
      .from('public_moments')
      .update({ approved_by: next })
      .eq('id', momentId)
      .select('*')
      .single();
    if (error) throw error;
    return data;
  }

  async #getBlockedUserIds() {
    if (!this.user) return new Set();
    const { data } = await this.supabase
      .from('blocked_users')
      .select('blocked_id')
      .eq('blocker_id', this.user.id);
    return new Set((data || []).map((r) => r.blocked_id));
  }

  async listBlockedUsers() {
    if (!this.user) return [];
    const { data, error } = await this.supabase
      .from('blocked_users')
      .select('id, blocked_id, created_at, blocked:profiles!blocked_id(display_name)')
      .eq('blocker_id', this.user.id)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data || []).map((r) => ({
      id: r.id,
      blocked_id: r.blocked_id,
      display_name: r.blocked?.display_name || 'Human',
      created_at: r.created_at,
    }));
  }

  async blockUser(blockedId) {
    if (!this.user) throw new Error('Please sign in first.');
    const { error } = await this.supabase.from('blocked_users').upsert(
      { blocker_id: this.user.id, blocked_id: blockedId },
      { onConflict: 'blocker_id,blocked_id' }
    );
    if (error) throw error;
    return true;
  }

  async unblockUser(blockedId) {
    if (!this.user) throw new Error('Please sign in first.');
    const { error } = await this.supabase
      .from('blocked_users')
      .delete()
      .eq('blocker_id', this.user.id)
      .eq('blocked_id', blockedId);
    if (error) throw error;
    return true;
  }

  async reportContent({ targetType, targetId, reason, details = '' }) {
    if (!this.user) throw new Error('Please sign in first.');
    const { error } = await this.supabase.from('content_reports').insert({
      reporter_id: this.user.id,
      target_type: targetType,
      target_id: String(targetId),
      reason,
      details: String(details || '').trim(),
    });
    if (error) throw error;
    return true;
  }

  async deleteAccount() {
    if (!this.user) throw new Error('Please sign in first.');
    const { data, error } = await this.supabase.functions.invoke('delete-account');
    if (error || data?.deleted !== true) {
      throw new Error('Account deletion could not be completed. Please try again later.');
    }
    await this.signOut();
    return true;
  }
}

export const liveStore = new LiveStore();

