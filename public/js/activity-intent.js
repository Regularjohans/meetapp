import { MAX_ACTIVITY_CATEGORIES } from './constants.js';
import { canonicalizeCategories, getActivityCategories } from './categories.js';
import { formatGroupCapacityLabel, isUnlimitedGroupSize } from './activity-order.js';

// An explicit, readable tag uses the existing storage contract, including older clients.
// Category choice alone never turns a plan into a request.
export const HELP_REQUEST_TAG = 'Looking for help';
const key = value => String(value ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
const HELP_CATEGORIES = new Set([
  'Humane Help', 'Help', 'Care', 'Caretaking', 'Lending a hand', 'Volunteering',
  'Urgent', 'Urgent help', 'Need help now', 'Emergency favor', 'Quick favor',
  'Moving help', 'House sitting', 'Plant care', 'Car ride / Lift', 'Grocery run',
  'Tech help', 'Repair / DIY', 'Assembly / IKEA', 'Babysitting', 'Senior support',
  'Bike repair', 'Tutoring', 'Jump start car', 'Lost item search', 'Errands',
  'Pet sitting', 'Cat care', 'Horse care', 'Barn chores', 'Dog walk', 'Dog training',
  'Shelter volunteering',
].map(key));

export function isHelpRequest(activity) {
  return getActivityCategories(activity).some(category => key(category) === key(HELP_REQUEST_TAG));
}

export function supportsHelpRequest(categories = []) {
  return [...categories].some(category => HELP_CATEGORIES.has(key(category)));
}

export function visibleActivityCategories(activity) {
  return getActivityCategories(activity).filter(category => key(category) !== key(HELP_REQUEST_TAG));
}

export function withHelpRequest(categories = [], requested = false) {
  const visible = [...categories].filter(category => key(category) !== key(HELP_REQUEST_TAG));
  const result = canonicalizeCategories(requested ? [...visible, HELP_REQUEST_TAG] : visible);
  if (result.length > MAX_ACTIVITY_CATEGORIES) {
    throw new Error(requested ? 'Choose up to 11 categories for a help request.' : 'Choose up to 12 categories.');
  }
  return result;
}

export function getActivityIntentLabels(activity) {
  const isHelp = isHelpRequest(activity);
  return {
    isHelp,
    join: isHelp ? 'I can help' : 'Join',
    joined: isHelp ? 'You’re helping' : 'Joined',
    leave: isHelp ? 'Cancel my help' : 'Leave activity',
    host: isHelp ? 'Requested by' : 'Hosted by',
    hostRole: isHelp ? 'Requester' : 'Host',
    confirmTitle: isHelp ? 'You’re helping!' : 'You’re in!',
    comment: isHelp ? 'Comment on request' : 'Comment on activity',
    createdTitle: isHelp ? 'Request posted!' : 'Activity posted!',
  };
}

export function formatParticipationLabel(activity, { count = activity?.participant_count, showNeeded = true } = {}) {
  if (!isHelpRequest(activity)) return formatGroupCapacityLabel({ count, max: activity?.max_people });
  // The requester occupies the existing host slot; helpers do not include them.
  const helpers = Math.max(0, Math.floor(Number(count) || 0) - 1);
  if (isUnlimitedGroupSize(activity?.max_people)) {
    return helpers ? `${helpers} helping` : (showNeeded ? 'Help wanted' : '0 helping');
  }
  const capacity = Math.max(1, Math.floor(Number(activity.max_people) || 2) - 1);
  if (!helpers && showNeeded) return `${capacity} helper${capacity === 1 ? '' : 's'} needed`;
  return `${helpers}/${capacity} helping`;
}
