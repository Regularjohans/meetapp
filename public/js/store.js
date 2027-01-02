import { isLiveConfigured } from '../config.js';
import { demoStore } from './demo-store.js';
import { liveStore } from './live-store.js';

class StoreFacade {
  constructor() {
    this.mode = isLiveConfigured() ? 'live' : 'demo';
    this.impl = this.mode === 'live' ? liveStore : demoStore;
    this.listeners = new Set();
  }

  isDemoMode() {
    return this.mode === 'demo';
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  notify() {
    for (const fn of this.listeners) {
      fn();
    }
  }

  async init() {
    return this.impl.init();
  }

  async getSessionUser() {
    return this.impl.getSessionUser();
  }

  async getProfile() {
    return this.impl.getProfile();
  }

  async updateProfile(payload) {
    const res = await this.impl.updateProfile(payload);
    this.notify();
    return res;
  }

  async listActivities() {
    return this.impl.listActivities();
  }

  async createActivity(payload) {
    const res = await this.impl.createActivity(payload);
    this.notify();
    return res;
  }

  async updateActivity(activityId, payload, expectedUpdatedAt) {
    const res = await this.impl.updateActivity(activityId, payload, expectedUpdatedAt);
    this.notify();
    return res;
  }

  async cancelActivity(activityId, options) {
    const res = await this.impl.cancelActivity(activityId, options);
    this.notify();
    return res;
  }

  async deleteActivity(activityId) {
    const res = await this.impl.deleteActivity(activityId);
    this.notify();
    return res;
  }

  async setActivityLiked(activityId, liked) {
    const res = await this.impl.setActivityLiked(activityId, liked);
    this.notify();
    return res;
  }

  async joinActivity(activityId) {
    const res = await this.impl.joinActivity(activityId);
    this.notify();
    return res;
  }

  async leaveActivity(activityId) {
    const res = await this.impl.leaveActivity(activityId);
    this.notify();
    return res;
  }

  async submitCheckIn(activityId, payload) {
    const res = await this.impl.submitCheckIn(activityId, payload);
    this.notify();
    return res;
  }

  async simulatePartnerCheckIn(activityId) {
    if (!this.isDemoMode()) throw new Error('Only available in Demo Mode.');
    const res = await this.impl.simulatePartnerCheckIn(activityId);
    this.notify();
    return res;
  }

  async completeActivity(activityId) {
    const res = await this.impl.completeActivity(activityId);
    this.notify();
    return res;
  }

  async walkAwayActivity(activityId) {
    const res = await this.impl.walkAwayActivity(activityId);
    this.notify();
    return res;
  }

  async flagSafetyIssue(activityId, payload) {
    const res = await this.impl.flagSafetyIssue(activityId, payload);
    this.notify();
    return res;
  }

  async listActivityComments(activityId, options) { return this.impl.listActivityComments(activityId, options); }
  async addActivityComment(activityId, body, clientId, parentCommentId = null) {
    const result = await this.impl.addActivityComment(activityId, body, clientId, parentCommentId); this.notify(); return result;
  }
  async setActivityCommentLike(commentId, liked) {
    const result = await this.impl.setActivityCommentLike(commentId, liked); this.notify(); return result;
  }
  async updateActivityComment(commentId, body) {
    const result = await this.impl.updateActivityComment(commentId, body); this.notify(); return result;
  }
  async deleteActivityComment(commentId) {
    const result = await this.impl.deleteActivityComment(commentId); this.notify(); return result;
  }
  async listPostComments(postId, options) { return this.impl.listPostComments(postId, options); }
  async addPostComment(postId, body, clientId, parentCommentId = null) {
    const result = await this.impl.addPostComment(postId, body, clientId, parentCommentId); this.notify(); return result;
  }
  async setPostCommentLike(commentId, liked) {
    const result = await this.impl.setPostCommentLike(commentId, liked); this.notify(); return result;
  }
  async deletePostComment(commentId) {
    const result = await this.impl.deletePostComment(commentId); this.notify(); return result;
  }
  async listNotifications() { return this.impl.listNotifications(); }
  async markActivityCommentsRead(activityId, throughCreatedAt) {
    await this.impl.markActivityCommentsRead(activityId, throughCreatedAt); this.notify();
  }
  async markActivityUpdatesRead(activityId, throughUpdatedAt) {
    await this.impl.markActivityUpdatesRead(activityId, throughUpdatedAt); this.notify();
  }
  async markActivityEngagementRead(activityId, throughCreatedAt) {
    await this.impl.markActivityEngagementRead(activityId, throughCreatedAt); this.notify();
  }
  async markActivityDiscoveryRead(activityId, throughCreatedAt) {
    await this.impl.markActivityDiscoveryRead(activityId, throughCreatedAt); this.notify();
  }
  async markPostNotificationsRead(postId, throughCreatedAt) {
    await this.impl.markPostNotificationsRead(postId, throughCreatedAt); this.notify();
  }
  async markPostApprovalRequestsRead(postId, throughCreatedAt) {
    await this.impl.markPostApprovalRequestsRead(postId, throughCreatedAt); this.notify();
  }
  async getNotificationPreferences() { return this.impl.getNotificationPreferences(); }
  async setNotificationPreferences(preferences) {
    const result = await this.impl.setNotificationPreferences(preferences); this.notify(); return result;
  }
  async getActivityMuted(activityId) { return this.impl.getActivityMuted(activityId); }
  async setActivityMuted(activityId, muted) { return this.impl.setActivityMuted(activityId, muted); }
  subscribeActivityComments(activityId, callback) { return this.impl.subscribeActivityComments(activityId, callback); }
  async registerPushDevice(device) { return this.impl.registerPushDevice(device); }
  async unregisterPushDevice(device) { return this.impl.unregisterPushDevice(device); }
  subscribeNotifications(callback) { return this.impl.subscribeNotifications(callback); }

  async listPublicMoments() {
    return this.impl.listPublicMoments();
  }

  async setPostLiked(postId, liked) {
    const result = await this.impl.setPostLiked(postId, liked);
    this.notify();
    return result;
  }

  async createPublicMoment(activityId, payload) {
    const res = await this.impl.createPublicMoment(activityId, payload);
    this.notify();
    return res;
  }

  async approvePublicMoment(momentId, expectedRevision) {
    const res = await this.impl.approvePublicMoment(momentId, expectedRevision);
    this.notify();
    return res;
  }

  async declinePublicMoment(momentId, expectedRevision) {
    const res = await this.impl.declinePublicMoment(momentId, expectedRevision);
    this.notify();
    return res;
  }

  async updatePublicMoment(momentId, payload, expectedRevision) {
    const res = await this.impl.updatePublicMoment(momentId, payload, expectedRevision);
    this.notify();
    return res;
  }

  async deletePublicMoment(momentId) {
    const res = await this.impl.deletePublicMoment(momentId);
    this.notify();
    return res;
  }

  async simulatePartnerApproval(momentId) {
    if (!this.isDemoMode()) throw new Error('Only available in Demo Mode.');
    const res = await this.impl.simulatePartnerApproval(momentId);
    this.notify();
    return res;
  }

  resetDemo() {
    if (!this.isDemoMode()) return;
    this.impl.resetDemo();
    this.notify();
  }

  onAuthChange(fn) {
    if (this.isDemoMode()) return;
    this.impl.setAuthChangeHandler(fn);
  }

  async signInWithOAuth(provider) {
    if (this.isDemoMode()) return;
    return this.impl.signInWithOAuth(provider);
  }

  async handleAuthCallbackUrl(url) {
    if (this.isDemoMode()) return null;
    const user = await this.impl.handleAuthCallbackUrl(url);
    if (user) this.notify();
    return user;
  }

  async signOut() {
    if (this.isDemoMode()) return;
    await this.impl.signOut();
    this.notify();
  }

  async listBlockedUsers() {
    return this.impl.listBlockedUsers();
  }

  async blockUser(blockedId, displayName) {
    const res = await this.impl.blockUser(blockedId, displayName);
    this.notify();
    return res;
  }

  async unblockUser(blockedId) {
    const res = await this.impl.unblockUser(blockedId);
    this.notify();
    return res;
  }

  async reportContent(payload) {
    return this.impl.reportContent(payload);
  }

  async deleteAccount() {
    const res = await this.impl.deleteAccount();
    this.notify();
    return res;
  }
}

export const store = new StoreFacade();

