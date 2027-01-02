import { cleanOAuthQueryAndHash } from './activity-links.js';
import { uuid } from './constants.js';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../config.js';
import { authRedirectUrl, isAuthCallback, isNativeApp } from './auth.js';
import { activityChanges, normalizeNewActivity } from './activity-data.js';
import { normalizeCancellationMessage } from './activity-cancellation.js';

const endedSessionCodes = new Set([
  'refresh_token_not_found', 'refresh_token_already_used', 'session_expired', 'session_not_found',
]);
const isEndedSession = error => error?.name === 'AuthSessionMissingError' || endedSessionCodes.has(error?.code);

function sessionRestoreError(error) {
  const failure = new Error('Could not restore your sign-in. Please try again.');
  failure.name = 'SessionRestoreError';
  failure.code = 'SESSION_RESTORE_RETRYABLE';
  failure.retryable = true;
  failure.reason = error?.name === 'LockAcquireTimeoutError' ? 'busy'
    : error?.name === 'AbortError' || error?.code === 'request_timeout' ? 'timeout'
    : error?.name === 'AuthRetryableFetchError' && !error?.status ? 'network'
    : 'unavailable';
  return failure;
}

/**
 * LiveStore connects directly to Supabase when credentials are provided in public/config.js.
 * The pinned Supabase bundle ships with the app and loads only in Live Mode.
 */
export class LiveStore {
  constructor() {
    this.supabase = null;
    this.user = null;
    this.profile = null;
    this.profileTask = null;
    this.onAuthChangeCallback = null;
    this.initTask = null;
    this.authSubscription = null;
    this.authRevision = 0;
  }

  setAuthChangeHandler(fn) {
    this.onAuthChangeCallback = fn;
  }

  init() {
    if (!this.initTask) {
      this.initTask = this.#initialize().catch(error => {
        throw error?.code === 'SESSION_RESTORE_RETRYABLE' ? error : sessionRestoreError(error);
      }).finally(() => { this.initTask = null; });
    }
    return this.initTask;
  }

  async #initialize() {
    if (!this.supabase) {
      const mod = await import('../vendor/supabase.js');
      this.supabase = mod.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: !isNativeApp(),
          flowType: 'pkce',
        },
      });

    }

    if (!this.authSubscription) {
      this.authSubscription = this.supabase.auth.onAuthStateChange((event, session) => {
        // The SDK also emits INITIAL_SESSION(null) when an offline refresh
        // fails. Only getSession's result can resolve startup in that case.
        if (event === 'INITIAL_SESSION') return;
        this.authRevision++;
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
            if (this.user?.id !== nextUser?.id) return;
            if (nextUser) this.#prepareProfile().catch(() => {});
            this.onAuthChangeCallback(event, nextUser);
          }, 0);
        }
      });
    }

    const revision = this.authRevision;
    let result = await this.#readSession();
    if (isEndedSession(result.error) && revision === this.authRevision) {
      // Refresh rejection normally removes the expired SDK session. Re-read
      // once so a newer sign-in/rotation is never cleared by an older error.
      result = await this.#readSession();
    }
    const { data, error } = result;
    if (revision === this.authRevision) {
      if (error && !isEndedSession(error)) throw sessionRestoreError(error);
      // A missing refresh token can throw rather than return session:null.
      // It requires a new sign-in, not repeated refreshes or global sign-out.
      this.user = error ? null : data?.session?.user || null;
      if (this.profile?.id !== this.user?.id) this.profile = null;
    }
    this.#cleanAuthParamsFromUrl();
    if (this.user) {
      // Account setup must not stop the Activities screen from opening. Writes
      // wait for it below; a failed read can be retried without losing sign-in.
      this.#prepareProfile().catch(() => {});
      if (data?.session?.user?.id === this.user.id) this.saveAppleSignIn(data.session).catch(() => {});
    }
    return this.user;
  }

  async #readSession() {
    try { return await this.supabase.auth.getSession(); }
    catch (error) { return { data: { session: null }, error }; }
  }

  #cleanAuthParamsFromUrl() {
    const cleaned = cleanOAuthQueryAndHash(window.location.search || '', window.location.hash || '');
    if (cleaned.changed) {
      window.history.replaceState({}, document.title, `${window.location.pathname}${cleaned.search}${cleaned.hash}`);
    }
  }

  async getSessionUser() {
    // UI routing uses the SDK-restored session, kept current by auth events.
    // Supabase still verifies credentials and RLS on every protected request.
    return this.user;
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
      await this.saveAppleSignIn(data?.session).catch(() => {});
    } else {
      // OAuth uses PKCE; never accept sessions supplied directly in a link.
      return null;
    }
    if (this.user) await this.#prepareProfile();
    return this.user;
  }

  async saveAppleSignIn(session) {
    let provider = this.oauthProvider;
    try { provider ||= globalThis.window?.localStorage?.getItem('wannajoin.oauth-provider'); } catch {}
    provider ||= session?.user?.app_metadata?.provider;
    if (provider !== 'apple' || !session?.provider_refresh_token) return;
    const { data, error } = await this.supabase.functions.invoke('save-apple-signin', {
      body: { refresh_token: session.provider_refresh_token },
    });
    if (error || data?.saved !== true) throw new Error('Could not finish Apple sign-in. Please try again.');
  }

  async signInWithOAuth(provider) {
    if (!['google', 'apple'].includes(provider)) throw new Error('Unsupported sign-in provider.');
    const native = isNativeApp();
    const browser = window.Capacitor?.Plugins?.Browser;
    if (native && !browser) throw new Error('Please update the app to use Google or Apple sign-in.');
    this.oauthProvider = provider;
    try { window.localStorage?.setItem('wannajoin.oauth-provider', provider); } catch {}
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
    this.oauthProvider = null;
    try { window.localStorage?.removeItem('wannajoin.oauth-provider'); } catch {}
  }

  #prepareProfile() {
    if (!this.user) return Promise.resolve(null);
    if (this.profile?.id === this.user.id) return Promise.resolve(this.profile);
    if (this.profileTask?.userId === this.user.id) return this.profileTask.promise;
    const user = this.user;
    const task = { userId: user.id };
    task.promise = this.#ensureProfile(user).then(profile => {
      if (this.user?.id !== user.id) throw new Error('Your sign-in changed. Please try again.');
      return profile;
    }).finally(() => {
      if (this.profileTask === task) this.profileTask = null;
    });
    this.profileTask = task;
    return task.promise;
  }

  async #ensureProfile(user) {
    const { data, error } = await this.supabase
      .from('profiles')
      .select('id, display_name, home_city, completed_count')
      .eq('id', user.id)
      .maybeSingle();

    if (error) throw error;
    if (data) {
      if (this.user?.id === user.id) this.profile = data;
      return data;
    }

    const fallbackName = String(user.user_metadata?.full_name || user.user_metadata?.name || 'Human').trim().slice(0, 24) || 'Human';
    const { data: inserted, error: insErr } = await this.supabase
      .from('profiles')
      .insert({
        id: user.id,
        display_name: fallbackName,
        home_city: 'Oslo',
        completed_count: 0,
      })
      .select('id, display_name, home_city, completed_count')
      .single();

    if (insErr?.code === '23505') {
      // Another callback or device may have created the same account meanwhile.
      const existing = await this.supabase.from('profiles')
        .select('id, display_name, home_city, completed_count').eq('id', user.id).single();
      if (existing.error) throw existing.error;
      if (this.user?.id === user.id) this.profile = existing.data;
      return existing.data;
    }
    if (insErr) throw insErr;
    if (this.user?.id === user.id) this.profile = inserted;
    return inserted;
  }

  async getProfile() {
    if (!this.user) return null;
    if (!this.profile) {
      return this.#prepareProfile();
    }
    const userId = this.user.id;
    const { data, error } = await this.supabase
      .from('profiles')
      .select('id, display_name, home_city, completed_count')
      .eq('id', userId)
      .single();
    if (error) throw error;
    if (this.user?.id !== userId) throw new Error('Your sign-in changed. Please try again.');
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
    const { data: activities, error } = await this.supabase
      .from('activities')
      .select(
        'id, creator_id, title, description, category, categories, city, meeting_spot, meeting_lat, meeting_lng, venue_tag, external_url, is_phone_call, activity_date, start_time, end_time, max_people, status, started_at, completed_at, cancelled_at, cancellation_message, cancellation_comment_id, created_at, updated_at, host:profiles!creator_id(display_name, completed_count)'
      )
      .is('deleted_at', null)
      .order('activity_date', { ascending: true })
      .order('start_time', { ascending: true });

    if (error) throw error;

    const { data: countRows } = await this.supabase
      .from('activity_participant_counts')
      .select('activity_id, participant_count');

    const countMap = new Map((countRows || []).map((r) => [r.activity_id, r.participant_count]));
    const [likeCounts, ownLikes] = this.user ? await Promise.all([
      this.supabase.from('activity_like_counts').select('activity_id,like_count'),
      this.supabase.from('activity_likes').select('activity_id').eq('user_id', this.user.id),
    ]) : [{ data: [] }, { data: [] }];
    if (likeCounts.error) throw likeCounts.error;
    if (ownLikes.error) throw ownLikes.error;
    const likeCountMap = new Map((likeCounts.data || []).map(row => [row.activity_id, Number(row.like_count)]));
    const likedIds = new Set((ownLikes.data || []).map(row => row.activity_id));

    // Only fetch participant rows for activities the user is permitted to see (activities they joined)
    let participantMap = new Map();
    if (this.user) {
      const { data: myRows } = await this.supabase
        .from('participants')
        .select(
          'id, activity_id, user_id, role, status, checked_in_at, met_confirmed_at, profile:profiles!user_id(display_name)'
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
    const commentCountMap = new Map();
    if (this.user) {
      const commentRows = await Promise.resolve(
        this.supabase.from('activity_comments').select('activity_id, author_id')
      ).catch(() => ({ data: [] }));
      for (const r of commentRows?.data || []) {
        if (!blockedIds.has(r.author_id)) {
          commentCountMap.set(r.activity_id, (commentCountMap.get(r.activity_id) || 0) + 1);
        }
      }
    }

    return (activities || [])
      .filter((a) => !blockedIds.has(a.creator_id))
      .map((a) => {
        const parts = (participantMap.get(a.id) || []).filter((p) => p.status !== 'left');
        const myPart = this.user ? parts.find((p) => p.user_id === this.user.id) || null : null;
        return {
          ...a,
          description: a.description || '',
          like_count: likeCountMap.get(a.id) || 0,
          liked_by_me: likedIds.has(a.id),
          comment_count: commentCountMap.get(a.id) || 0,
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
    await this.#prepareProfile();
    const payload = {
      creator_id: this.user.id,
      ...normalizeNewActivity(input),
    };

    const { data: activity, error } = await this.supabase
      .from('activities')
      .insert(payload)
      .select('*')
      .single();

    if (error) throw error;

    const { error: partErr } = await this.supabase.from('participants').insert({
      activity_id: activity.id,
      user_id: this.user.id,
      role: 'host',
      status: 'joined',
    });
    if (partErr) {
      await this.deleteActivity(activity.id).catch(() => {});
      throw partErr;
    }

    return activity;
  }

  async updateActivity(activityId, input, expectedUpdatedAt = null) {
    if (!this.user) throw new Error('Sign in to edit your activity.');
    const { data, error } = await this.supabase.rpc('update_activity', {
      p_activity_id: activityId, p_changes: activityChanges(input), p_expected_updated_at: expectedUpdatedAt,
    });
    if (error) throw error;
    const activity = Array.isArray(data) ? data[0] : data;
    if (!activity) throw new Error('Activity not found.');
    return { ...activity, changed: expectedUpdatedAt == null || activity.updated_at !== expectedUpdatedAt };
  }

  async setActivityLiked(activityId, liked) {
    if (!this.user) throw new Error('Sign in to like an activity.');
    await this.#prepareProfile();
    const userId = this.user.id;
    const mutation = liked
      ? this.supabase.from('activity_likes').insert({ activity_id: activityId, user_id: userId })
      : this.supabase.from('activity_likes').delete().eq('activity_id', activityId).eq('user_id', userId);
    const { error } = await mutation;
    // Repeating a desired "liked" state is safe even after an interrupted request.
    if (error && !(liked && error.code === '23505')) throw error;
    const [count, own] = await Promise.all([
      this.supabase.from('activity_like_counts').select('like_count').eq('activity_id', activityId).maybeSingle(),
      this.supabase.from('activity_likes').select('activity_id').eq('activity_id', activityId).eq('user_id', userId).maybeSingle(),
    ]);
    if (count.error) throw count.error;
    if (own.error) throw own.error;
    return { liked_by_me: Boolean(own.data), like_count: Number(count.data?.like_count || 0) };
  }

  async joinActivity(activityId) {
    if (!this.user) throw new Error('Please sign in under the Me tab to join an activity.');
    await this.#prepareProfile();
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

  async submitCheckIn(activityId, { lat, lng, accuracy, capturedAt } = {}) {
    if (!this.user) throw new Error('Please sign in first.');
    const { data, error } = await this.supabase.rpc('confirm_meetup', {
      p_activity_id: activityId,
      p_lat: lat ?? null, p_lng: lng ?? null,
      p_accuracy: accuracy ?? null, p_captured_at: capturedAt ?? null,
    });
    if (error) throw error;
    return data;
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
    const { error } = await this.supabase.rpc('end_meetup', { p_activity_id: activityId });
    if (error) throw error;
  }

  async flagSafetyIssue(activityId, { reason, details, endSession = true }) {
    if (!this.user) throw new Error('Please sign in first.');
    const { error } = await this.supabase.from('safety_flags').insert({
      activity_id: activityId,
      reporter_id: this.user.id,
      reason,
      details: String(details || '').trim(),
      retain_vault_evidence: false,
    });
    if (error) throw error;

    if (endSession) {
      try { await this.walkAwayActivity(activityId); }
      catch { throw new Error('Your report was saved, but the meetup could not be ended. Please use End Meetup again.'); }
    }
  }

  async listActivityComments(activityId, { before, limit = 50 } = {}) {
    if (!this.user) throw new Error('Sign in to read comments.');
    const blocked = await this.#getBlockedUserIds();
    let query = this.supabase.from('activity_comments')
      .select('id,activity_id,author_id,body,parent_comment_id,created_at,updated_at,author:profiles!author_id(display_name)')
      .eq('activity_id', activityId).order('created_at', { ascending: false }).order('id', { ascending: false })
      .limit(Math.min(100, Math.max(1, Number(limit) || 50)));
    if (blocked.size) query = query.not('author_id', 'in', `(${[...blocked].join(',')})`);
    if (before) {
      const time = String(before.created_at || '');
      const id = String(before.id || '');
      if (!/^\d{4}-\d{2}-\d{2}T[\d:.+-]+Z?$/.test(time) || !/^[a-f\d-]{36}$/i.test(id)) throw new Error('Invalid comment cursor.');
      query = query.or(`created_at.lt.${time},and(created_at.eq.${time},id.lt.${id})`);
    }
    const { data, error } = await query;
    if (error) throw error;
    const rows = (data || []).filter(row => !blocked.has(row.author_id)).reverse();
    const counts = new Map();
    const mine = new Set();
    if (rows.length) {
      try {
        const { data: likes, error: likeErr } = await this.supabase.from('activity_comment_likes')
          .select('comment_id,user_id').in('comment_id', rows.map(r => r.id));
        if (!likeErr && likes) {
          for (const l of likes) {
            counts.set(l.comment_id, (counts.get(l.comment_id) || 0) + 1);
            if (l.user_id === this.user.id) mine.add(l.comment_id);
          }
        }
      } catch { /* Graceful fallback if likes query is unavailable. */ }
    }
    return rows.map(row => ({
      ...row,
      display_name: row.author?.display_name || 'Participant',
      like_count: counts.get(row.id) || 0,
      liked_by_me: mine.has(row.id),
    }));
  }

  async addActivityComment(activityId, body, clientId, parentCommentId = null) {
    if (!this.user) throw new Error('Sign in to comment.');
    const text = String(body || '').trim();
    if (!text || text.length > 2000) throw new Error('Write a comment between 1 and 2000 characters.');
    await this.#prepareProfile();
    const payload = { activity_id: activityId, author_id: this.user.id, body: text };
    if (clientId) payload.id = clientId;
    if (parentCommentId) payload.parent_comment_id = parentCommentId;
    const { data, error } = await this.supabase.from('activity_comments')
      .insert(payload).select('*,author:profiles!author_id(display_name)').single();
    if (error?.code === '23505' && clientId) {
      const retry = await this.supabase.from('activity_comments')
        .select('*,author:profiles!author_id(display_name)').eq('id', clientId)
        .eq('author_id', this.user.id).eq('activity_id', activityId).single();
      if (!retry.error && retry.data?.body === text) {
        return { ...retry.data, display_name: retry.data.author?.display_name || 'Participant', like_count: 0, liked_by_me: false };
      }
    }
    if (error) throw error;
    return { ...data, display_name: data.author?.display_name || 'Participant', like_count: 0, liked_by_me: false };
  }

  async setActivityCommentLike(commentId, liked) {
    if (!this.user) throw new Error('Sign in to like comments.');
    await this.#prepareProfile();
    if (liked) {
      const { error } = await this.supabase.from('activity_comment_likes')
        .insert({ comment_id: commentId, user_id: this.user.id });
      if (error && error.code !== '23505') throw error;
    } else {
      const { error } = await this.supabase.from('activity_comment_likes')
        .delete().eq('comment_id', commentId).eq('user_id', this.user.id);
      if (error) throw error;
    }
    const { count, error: countError } = await this.supabase.from('activity_comment_likes')
      .select('user_id', { count: 'exact', head: true }).eq('comment_id', commentId);
    if (countError) throw countError;
    return { like_count: count ?? 0, liked_by_me: Boolean(liked) };
  }

  async updateActivityComment(commentId, body) {
    if (!this.user) throw new Error('Sign in to edit your comment.');
    const text = String(body || '').trim();
    if (!text || text.length > 2000) throw new Error('Write a comment between 1 and 2000 characters.');
    const { data, error } = await this.supabase.from('activity_comments').update({ body: text })
      .eq('id', commentId).eq('author_id', this.user.id).select('*').single();
    if (error) throw error;
    return data;
  }

  async deleteActivityComment(commentId) {
    if (!this.user) throw new Error('Sign in to delete your comment.');
    const { data, error } = await this.supabase.from('activity_comments').delete()
      .eq('id', commentId).eq('author_id', this.user.id).select('id').single();
    if (error) throw error;
    return data;
  }

  async listPostComments(postId, { before, limit = 50 } = {}) {
    if (!this.user) throw new Error('Sign in to read comments.');
    const blocked = await this.#getBlockedUserIds();
    let query = this.supabase.from('post_comments')
      .select('id,post_id,author_id,body,parent_comment_id,created_at,updated_at,author:profiles!author_id(display_name)')
      .eq('post_id', postId).order('created_at', { ascending: false }).order('id', { ascending: false })
      .limit(Math.min(100, Math.max(1, Number(limit) || 50)));
    if (blocked.size) query = query.not('author_id', 'in', `(${[...blocked].join(',')})`);
    if (before) {
      const time = String(before.created_at || '');
      const id = String(before.id || '');
      if (!/^\d{4}-\d{2}-\d{2}T[\d:.+-]+Z?$/.test(time) || !/^[a-f\d-]{36}$/i.test(id)) throw new Error('Invalid comment cursor.');
      query = query.or(`created_at.lt.${time},and(created_at.eq.${time},id.lt.${id})`);
    }
    const { data, error } = await query;
    if (error) throw error;
    const rows = (data || []).filter(row => !blocked.has(row.author_id)).reverse();
    const counts = new Map();
    const mine = new Set();
    if (rows.length) {
      try {
        const { data: likes, error: likeErr } = await this.supabase.from('post_comment_likes')
          .select('comment_id,user_id').in('comment_id', rows.map(r => r.id));
        if (!likeErr && likes) {
          for (const l of likes) {
            counts.set(l.comment_id, (counts.get(l.comment_id) || 0) + 1);
            if (l.user_id === this.user.id) mine.add(l.comment_id);
          }
        }
      } catch { /* Graceful fallback if likes query is unavailable. */ }
    }
    return rows.map(row => ({
      ...row,
      display_name: row.author?.display_name || 'Participant',
      like_count: counts.get(row.id) || 0,
      liked_by_me: mine.has(row.id),
    }));
  }

  async addPostComment(postId, body, clientId, parentCommentId = null) {
    if (!this.user) throw new Error('Sign in to comment.');
    const text = String(body || '').trim();
    if (!text || text.length > 2000) throw new Error('Write a comment between 1 and 2000 characters.');
    await this.#prepareProfile();
    const payload = { post_id: postId, author_id: this.user.id, body: text };
    if (clientId) payload.id = clientId;
    if (parentCommentId) payload.parent_comment_id = parentCommentId;
    const { data, error } = await this.supabase.from('post_comments').insert(payload).select('*,author:profiles!author_id(display_name)').single();
    if (error?.code === '23505' && clientId) {
      const retry = await this.supabase.from('post_comments').select('*,author:profiles!author_id(display_name)').eq('id', clientId)
        .eq('author_id', this.user.id).eq('post_id', postId).single();
      if (!retry.error && retry.data?.body === text) {
        return { ...retry.data, display_name: retry.data.author?.display_name || 'Participant', like_count: 0, liked_by_me: false };
      }
    }
    if (error) throw error;
    return { ...data, display_name: data.author?.display_name || 'Participant', like_count: 0, liked_by_me: false };
  }

  async setPostCommentLike(commentId, liked) {
    if (!this.user) throw new Error('Sign in to like comments.');
    await this.#prepareProfile();
    if (liked) {
      const { error } = await this.supabase.from('post_comment_likes')
        .insert({ comment_id: commentId, user_id: this.user.id });
      if (error && error.code !== '23505') throw error;
    } else {
      const { error } = await this.supabase.from('post_comment_likes')
        .delete().eq('comment_id', commentId).eq('user_id', this.user.id);
      if (error) throw error;
    }
    const { count, error: countError } = await this.supabase.from('post_comment_likes')
      .select('user_id', { count: 'exact', head: true }).eq('comment_id', commentId);
    if (countError) throw countError;
    return { like_count: count ?? 0, liked_by_me: Boolean(liked) };
  }

  async deletePostComment(commentId) {
    if (!this.user) throw new Error('Sign in to remove your comment.');
    const { data, error } = await this.supabase.from('post_comments').delete()
      .eq('id', commentId).eq('author_id', this.user.id).select('id').maybeSingle();
    if (error) throw error;
    if (!data?.id) throw new Error('Comment unavailable, or you are not its author.');
    return data;
  }

  async listNotifications() {
    if (!this.user) return [];
    const data = [];
    let before = null;
    // Fetch unread rows only. Keyset pagination keeps other activities visible even
    // when one busy activity has accumulated hundreds of recent notifications.
    while (true) {
      let query = this.supabase.from('activity_notifications')
        .select('id,activity_id,post_id,comment_id,actor_id,kind,change_fields,summary,event_id,created_at,read_at,actor:profiles!actor_id(display_name),activity:activities(title),comment:activity_comments(body)')
        .eq('user_id', this.user.id).is('read_at', null)
        .order('created_at', { ascending: false }).order('id', { ascending: false }).limit(100);
      if (before) query = query.or(`created_at.lt.${before.created_at},and(created_at.eq.${before.created_at},id.lt.${before.id})`);
      const { data: page, error } = await query;
      if (error) throw error;
      data.push(...(page || []));
      if (!page || page.length < 100) break;
      before = page[page.length - 1];
    }
    const blocked = await this.#getBlockedUserIds();
    return (data || []).filter(row => !blocked.has(row.actor_id)).map(row => ({ ...row,
      actor_name: row.actor?.display_name || 'Participant', activity_title: row.activity?.title || 'Activity',
      body: row.kind === 'activity_updated' ? row.summary || 'Activity details updated'
        : row.kind === 'activity_liked' ? row.summary || 'Liked your activity.'
          : row.kind === 'activity_joined' ? row.summary || 'Joined your activity.'
            : row.kind === 'activity_created' ? row.summary || 'Posted a new activity.'
              : row.kind === 'post_published' ? row.summary || 'Shared a new post.'
                : row.kind === 'post_approval_requested' ? 'Review a shared experience.' : row.comment?.body || '' }));
  }

  async markActivityCommentsRead(activityId, throughCreatedAt) {
    if (!this.user || !throughCreatedAt) return;
    const { error } = await this.supabase.rpc('mark_activity_comments_read', { p_activity_id: activityId, p_through_created_at: throughCreatedAt });
    if (error) throw error;
  }

  async markActivityUpdatesRead(activityId, throughUpdatedAt) {
    if (!this.user || !throughUpdatedAt) return;
    const { error } = await this.supabase.rpc('mark_activity_updates_read', { p_activity_id: activityId, p_through_created_at: throughUpdatedAt });
    if (error) throw error;
  }

  async markActivityEngagementRead(activityId, throughCreatedAt) {
    if (!this.user || !throughCreatedAt) return;
    const { error } = await this.supabase.rpc('mark_activity_engagement_read', { p_activity_id: activityId, p_through_created_at: throughCreatedAt });
    if (error) throw error;
  }

  async markActivityDiscoveryRead(activityId, throughCreatedAt) {
    if (!this.user || !throughCreatedAt) return;
    const { error } = await this.supabase.rpc('mark_activity_discovery_read', { p_activity_id: activityId, p_through_created_at: throughCreatedAt });
    if (error) throw error;
  }

  async markPostNotificationsRead(postId, throughCreatedAt) {
    if (!this.user || !throughCreatedAt) return;
    const { error } = await this.supabase.rpc('mark_post_notifications_read', { p_post_id: postId, p_through_created_at: throughCreatedAt });
    if (error) throw error;
  }

  async markPostApprovalRequestsRead(postId, throughCreatedAt) {
    if (!this.user || !throughCreatedAt) return;
    const { error } = await this.supabase.rpc('mark_post_approval_requests_read', { p_post_id: postId, p_through_created_at: throughCreatedAt });
    if (error) throw error;
  }

  async getNotificationPreferences() {
    if (!this.user) throw new Error('Sign in to change notifications.');
    const { data, error } = await this.supabase.rpc('get_notification_preferences');
    if (error) throw error;
    return Array.isArray(data) ? data[0] : data;
  }

  async setNotificationPreferences(preferences) {
    if (!this.user) throw new Error('Sign in to change notifications.');
    await this.#prepareProfile();
    const { data, error } = await this.supabase.rpc('set_notification_preferences', {
      p_enabled: preferences.enabled, p_new_activities: preferences.new_activities,
      p_new_posts: preferences.new_posts, p_activity_categories: preferences.activity_categories,
    });
    if (error) throw error;
    return Array.isArray(data) ? data[0] : data;
  }

  async getActivityMuted(activityId) {
    if (!this.user) return false;
    const { data, error } = await this.supabase.from('activity_comment_preferences').select('muted')
      .eq('activity_id', activityId).eq('user_id', this.user.id).maybeSingle();
    if (error) throw error;
    return Boolean(data?.muted);
  }

  async setActivityMuted(activityId, muted) {
    if (!this.user) throw new Error('Sign in first.');
    await this.#prepareProfile();
    const { error } = await this.supabase.rpc('set_activity_comment_muted', { p_activity_id: activityId, p_muted: Boolean(muted) });
    if (error) throw error;
  }

  #subscribeCommentChanges(table, filter, callback) {
    if (!this.supabase || !this.user) return () => {};
    const channel = this.supabase.channel(`${table}-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table, filter }, () => callback())
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table, filter }, () => callback())
      // Postgres DELETE events cannot be filtered; refresh without exposing their payload.
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table }, () => callback())
      .subscribe(status => { if (status === 'SUBSCRIBED') callback(); });
    // Refresh after transient WebSocket loss and on devices returning from sleep.
    const timer = setInterval(() => { if (!globalThis.document?.hidden) callback(); }, 20000);
    const onVisible = () => { if (!globalThis.document?.hidden) callback(); };
    globalThis.document?.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      globalThis.document?.removeEventListener('visibilitychange', onVisible);
      this.supabase.removeChannel(channel);
    };
  }

  subscribeActivityComments(activityId, callback) {
    return this.#subscribeCommentChanges('activity_comments', `activity_id=eq.${activityId}`, callback);
  }

  async registerPushDevice({ platform, token }) {
    if (!this.user) throw new Error('Sign in to enable notifications.');
    await this.#prepareProfile();
    const { error } = await this.supabase.rpc('register_push_device', { p_platform: platform, p_token: token });
    if (error) throw error;
  }

  async unregisterPushDevice({ platform, token }) {
    if (!this.user) return;
    const { error } = await this.supabase.rpc('unregister_push_device', { p_platform: platform, p_token: token });
    if (error) throw error;
  }

  subscribeNotifications(callback) {
    if (!this.user) return () => {};
    return this.#subscribeCommentChanges('activity_notifications', `user_id=eq.${this.user.id}`, callback);
  }

  async listPublicMoments() {
    const { data, error } = await this.supabase
      .from('public_moments')
      .select(
        'id, activity_id, author_id, reflection, participant_ids, location_confirmed, approved_by, declined_by, content_revision, is_published, published_at, created_at, author:profiles!author_id(display_name), activity:activities(title, category, categories, city, activity_date, is_phone_call, meeting_lat, meeting_lng)'
      )
      .order('created_at', { ascending: false });

    if (error) throw error;

    const blockedIds = await this.#getBlockedUserIds();
    const commentCountMap = new Map();
    const postLikeCountMap = new Map();
    const myLikedPosts = new Set();
    if (this.user) {
      const [commentRows, likeRows] = await Promise.all([
        Promise.resolve(this.supabase.from('post_comments').select('post_id, author_id')).catch(() => ({ data: [] })),
        Promise.resolve(this.supabase.from('post_likes').select('post_id, user_id')).catch(() => ({ data: [] })),
      ]);
      for (const r of commentRows?.data || []) {
        if (!blockedIds.has(r.author_id)) {
          commentCountMap.set(r.post_id, (commentCountMap.get(r.post_id) || 0) + 1);
        }
      }
      for (const r of likeRows?.data || []) {
        postLikeCountMap.set(r.post_id, (postLikeCountMap.get(r.post_id) || 0) + 1);
        if (r.user_id === this.user.id) myLikedPosts.add(r.post_id);
      }
    }

    return (data || [])
      .filter((m) => !blockedIds.has(m.author_id))
      .map((m) => ({
        ...m,
        author_name: m.author?.display_name || 'Participant',
        activity_title: m.activity?.title || 'Meetup',
        category: m.activity?.category || 'Other',
        categories: m.activity?.categories?.length ? m.activity.categories : [m.activity?.category || 'Other'],
        city: m.activity?.city || '',
        activity_date: m.activity?.activity_date || '',
        is_phone_call: Boolean(m.activity?.is_phone_call),
        meeting_lat: m.activity?.meeting_lat ?? null,
        meeting_lng: m.activity?.meeting_lng ?? null,
        comment_count: commentCountMap.get(m.id) || 0,
        like_count: postLikeCountMap.get(m.id) || 0,
        liked_by_me: myLikedPosts.has(m.id),
        participant_names: [],
        participant_ids: m.participant_ids || [],
        declined_by: m.declined_by || [],
      }));
  }

  async setPostLiked(postId, liked) {
    if (!this.user) throw new Error('Sign in to like posts.');
    await this.#prepareProfile();
    if (liked) {
      const { error } = await this.supabase.from('post_likes')
        .insert({ post_id: postId, user_id: this.user.id });
      if (error && error.code !== '23505') throw error;
    } else {
      const { error } = await this.supabase.from('post_likes')
        .delete().eq('post_id', postId).eq('user_id', this.user.id);
      if (error) throw error;
    }
    const { count, error: countError } = await this.supabase.from('post_likes')
      .select('user_id', { count: 'exact', head: true }).eq('post_id', postId);
    if (countError) throw countError;
    return { like_count: count ?? 0, liked_by_me: Boolean(liked) };
  }

  async createPublicMoment(activityId, { reflection }) {
    if (!this.user) throw new Error('Please sign in first.');
    const { data, error } = await this.supabase.from('public_moments').insert({
      activity_id: activityId, author_id: this.user.id,
      reflection: String(reflection || '').trim(), approved_by: [this.user.id],
    }).select('*').single();
    if (error?.code === '23505') throw new Error('You have already shared a post for this activity.');
    if (error) throw error;
    return data;
  }

  async approvePublicMoment(momentId, expectedRevision) {
    if (!this.user) throw new Error('Please sign in first.');
    if (!expectedRevision) throw new Error('Open the post before approving.');
    const { data, error } = await this.supabase.rpc('approve_public_moment', { p_moment_id: momentId, p_expected_revision: expectedRevision });
    if (error) throw error;
    return data;
  }

  async declinePublicMoment(momentId, expectedRevision) {
    if (!this.user) throw new Error('Please sign in first.');
    if (!expectedRevision) throw new Error('Open the post before declining.');
    const { data, error } = await this.supabase.rpc('decline_public_moment', { p_moment_id: momentId, p_expected_revision: expectedRevision });
    if (error) throw error;
    return data;
  }

  async updatePublicMoment(momentId, { reflection }, expectedRevision) {
    if (!this.user) throw new Error('Please sign in first.');
    if (!expectedRevision) throw new Error('Open the post before editing.');
    const { data, error } = await this.supabase.rpc('update_public_moment', {
      p_moment_id: momentId, p_reflection: String(reflection || '').trim(), p_expected_revision: expectedRevision,
    });
    if (error) throw error;
    return data;
  }

  async deletePublicMoment(momentId) {
    if (!this.user) throw new Error('Sign in first.');
    const { data, error } = await this.supabase.from('public_moments')
      .delete().eq('id', momentId).eq('author_id', this.user.id).select('id').maybeSingle();
    if (error) throw error;
    if (!data?.id) throw new Error('Post unavailable, or you are not its author.');
    return data;
  }

  async cancelActivity(activityId, { message = '' } = {}) {
    if (!this.user) throw new Error('Sign in to cancel your activity.');
    const { data, error } = await this.supabase.rpc('cancel_activity', {
      p_activity_id: activityId,
      p_message: normalizeCancellationMessage(message),
    });
    if (error) throw error;
    return data;
  }

  async deleteActivity(activityId) {
    if (!this.user) throw new Error('Sign in to delete your activity.');
    const { data, error } = await this.supabase.rpc('delete_activity', {
      p_activity_id: activityId,
    });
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
    await this.#prepareProfile();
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

  async reportContent({ targetType, targetId, reason, details = '', reportedUserId = null, screenshotFile = null }) {
    if (!this.user) throw new Error('Please sign in first.');
    await this.#prepareProfile();
    let screenshotPath = null;
    if (screenshotFile) {
      if (screenshotFile.size > 5 * 1024 * 1024) {
        throw new Error('Screenshot must be 5 MB or smaller.');
      }
      const extMap = {
        'image/png': 'png',
        'image/webp': 'webp',
        'image/heic': 'heic',
        'image/heif': 'heif',
        'image/jpeg': 'jpg',
      };
      const ext = extMap[screenshotFile.type] || 'jpg';
      const path = `${this.user.id}/${uuid()}.${ext}`;
      const { error: uploadError } = await this.supabase.storage
        .from('report-evidence')
        .upload(path, screenshotFile, {
          contentType: screenshotFile.type || 'image/jpeg',
          upsert: false,
        });
      if (uploadError) {
        throw new Error('Could not upload screenshot. Please try a smaller image or submit without one.');
      }
      screenshotPath = path;
    }
    const { error } = await this.supabase.from('content_reports').insert({
      reporter_id: this.user.id,
      target_type: targetType,
      target_id: String(targetId),
      reason,
      details: String(details || '').trim(),
      reported_user_id: reportedUserId || null,
      screenshot_path: screenshotPath,
    });
    if (error) throw error;
    return true;
  }

  async deleteAccount() {
    if (!this.user) throw new Error('Please sign in first.');
    const { data: sessionData, error: sessionError } = await this.supabase.auth.getSession();
    if (sessionError) throw new Error('Could not verify your sign-in. Please try again.');
    const session = sessionData?.session;
    let provider = this.oauthProvider;
    try { provider ||= globalThis.window?.localStorage?.getItem('wannajoin.oauth-provider'); } catch {}
    provider ||= session?.user?.app_metadata?.provider;
    // Use only the token already in this session; never persist additional provider credentials.
    const token = provider === 'google' && session?.user?.id === this.user.id ? session.provider_token : null;
    const { data, error } = await this.supabase.functions.invoke('delete-account', {
      body: typeof token === 'string' && token ? { google_access_token: token } : {},
    });
    if (error || data?.deleted !== true) {
      throw new Error('Account deletion could not be completed. Please try again later.');
    }
    // The server has already removed the account and revoked its sessions.
    // A network error in local sign-out must not claim the deletion failed.
    await this.supabase.auth.signOut({ scope: 'local' }).catch(() => {});
    this.user = null;
    this.profile = null;
    const manual = {
      ...(data.appleManualRevocation ? { appleManualRevocation: true } : {}),
      ...(data.googleManualRevocation ? { googleManualRevocation: true } : {}),
    };
    return Object.keys(manual).length ? manual : true;
  }
}

export const liveStore = new LiveStore();

