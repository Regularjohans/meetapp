import { CATEGORY_GROUPS } from './constants.js';
import { getActivityCategories, getCategoryFilterTones, normalizeCategoryTag, searchCategories } from './categories.js';
import { HELP_REQUEST_TAG, isHelpRequest, supportsHelpRequest } from './activity-intent.js';

const normalized = value => String(value ?? '').trim().toLowerCase();
const promoted = new Set(['Outdoors', 'Indoors', 'Social', 'Creative']);
const modifiers = new Set([
  ...CATEGORY_GROUPS.slice(1).flatMap(group => group.categories).filter(category => !promoted.has(category)),
  HELP_REQUEST_TAG,
].map(normalized));

export const DISCOVERY_INTERESTS = [
  { key: 'outdoors', label: 'Outdoors', tone: 'green', tones: ['green'], categories: [], prefillCategories: ['Outdoors'] },
  { key: 'social', label: 'Coffee / Social', tone: 'blue', tones: ['blue'], categories: ['Drink / Coffee', 'Coffee walk', 'Coffee crawl', 'Tea', 'Bakery', 'Brunch', 'Pub / Bar'], prefillCategories: ['Social'] },
  { key: 'sports', label: 'Sports', tone: 'teal', tones: ['teal'], categories: [], prefillCategories: ['Physical activity'] },
  { key: 'games', label: 'Games', tone: 'plum', tones: [], categories: ['Board games', 'Card games', 'Video games', 'Quiz', 'Pub quiz', 'Chess', 'Billiards / Pool', 'Darts', 'Bowling', 'Escape room', 'Arcade', 'Bingo', 'Poker', 'Dungeons & Dragons', 'Puzzles', 'Lego', 'Laser tag', 'Mini golf', 'Mahjong', 'Backgammon', 'Catan / Strategy games', 'VR gaming', 'LAN party', 'Bridge', 'LARP'], prefillCategories: ['Board games'] },
  { key: 'music', label: 'Music', tone: 'gold', tones: [], categories: ['Music', 'Jam session', 'Music production', 'Songwriting', 'Drum circle', 'Singing', 'Choir', 'Live music', 'Concert', 'Karaoke', 'DJ set', 'Open mic', 'Vinyl / Record shop'], prefillCategories: ['Music'] },
  { key: 'movies', label: 'Movies', tone: 'plum', tones: [], categories: ['Movies', 'Movie marathon'], prefillCategories: ['Movies'] },
  { key: 'food', label: 'Food & Drink', tone: 'amber', tones: ['amber'], categories: [], prefillCategories: ['Food'] },
  { key: 'creative', label: 'Creative', tone: 'gold', tones: ['gold'], categories: [], prefillCategories: ['Creative'] },
  { key: 'indoors', label: 'Indoors', tone: 'plum', tones: ['plum'], categories: [], prefillCategories: ['Indoors'] },
  { key: 'pets', label: 'Pets', tone: 'brown', tones: ['brown'], categories: [], prefillCategories: ['Animals / Pets'] },
  { key: 'learning', label: 'Learning', tone: 'blue', tones: [], categories: ['Study', 'Work together', 'Skill swap', 'Language exchange', 'Tutoring', 'Coding / Tech', 'Workshop', 'Lecture', 'Public speaking', 'Debate', 'Personal development'], prefillCategories: ['Study'] },
  { key: 'help', label: 'Help', tone: 'pink', tones: [], categories: [], prefillCategories: ['Help'] },
  { key: 'urgent', label: 'Urgent', tone: 'red', tones: ['red'], categories: [], prefillCategories: ['Urgent'] },
  { key: 'custom', label: 'Custom', tone: 'rainbow', tones: ['rainbow'], categories: [], prefillCategories: [] },
];
const byKey = new Map(DISCOVERY_INTERESTS.map(interest => [interest.key, interest]));
const byLabel = new Map(DISCOVERY_INTERESTS.map(interest => [normalized(interest.label), interest.key]));
const broadCategoryKeys = new Map(Object.entries({
  Outdoors: 'outdoors', 'Physical activity': 'sports', Sport: 'sports', Indoors: 'indoors',
  'Food & Drink': 'food', Social: 'social', Creative: 'creative', 'Animals / Pets': 'pets',
  Help: 'help', Urgent: 'urgent',
}).map(([category, interest]) => [normalized(category), interest]));
const toneKeys = { green: 'outdoors', teal: 'sports', plum: 'indoors', amber: 'food', blue: 'social', gold: 'creative', brown: 'pets', pink: 'help', red: 'urgent', rainbow: 'custom' };

export function discoveryInterestForCategory(category) { return broadCategoryKeys.get(normalized(category)) || null; }
export function interestForTone(tone) { return toneKeys[tone] || null; }
export function isDiscoveryModifier(category) { return modifiers.has(normalized(category)); }

const selectionInterestForCategory = category => discoveryInterestForCategory(category) || byLabel.get(normalized(category)) || null;

// Detailed pills supplement the main interests without repeating their labels.
export function getDiscoveryBrowseCategories() {
  const seen = new Set();
  return searchCategories('').filter(category => {
    const key = normalized(category);
    if (isDiscoveryModifier(category) || selectionInterestForCategory(category) || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function isDiscoveryInterestSelected(key, interests, categories) {
  return interests.has(key) || [...categories].some(category => selectionInterestForCategory(category) === key);
}

export function toggleDiscoveryInterest(key, interests, categories) {
  if (isDiscoveryInterestSelected(key, interests, categories)) {
    interests.delete(key);
    for (const category of categories) {
      if (selectionInterestForCategory(category) === key && !isDiscoveryModifier(category)) categories.delete(category);
    }
  } else {
    interests.add(key);
  }
}

export function isDiscoveryCategorySelected(category, interests, categories) {
  const interest = selectionInterestForCategory(category);
  if (interest) return isDiscoveryInterestSelected(interest, interests, categories);
  const key = normalized(category);
  return [...categories].some(selected => normalized(selected) === key);
}

export function toggleDiscoveryCategory(category, interests, categories) {
  const tag = normalizeCategoryTag(category);
  if (!tag) return;
  const interest = discoveryInterestForCategory(tag);
  const sameLabel = byLabel.get(normalized(tag));
  if (interest || (sameLabel && isDiscoveryInterestSelected(sameLabel, interests, categories))) {
    toggleDiscoveryInterest(interest || sameLabel, interests, categories);
    return;
  }
  const key = normalized(tag);
  if (isDiscoveryCategorySelected(tag, interests, categories)) {
    for (const selected of categories) {
      if (normalized(selected) === key) categories.delete(selected);
    }
  } else categories.add(tag);
}

export function clearDiscoveryInterests(interests, categories) {
  interests.clear();
  for (const category of categories) {
    if (!isDiscoveryModifier(category)) categories.delete(category);
  }
}

export function getDiscoveryCategorySuggestions(query, interests, categories, limit = 8) {
  const trimmedQuery = String(query ?? '').trim();
  if (!trimmedQuery) return [];
  return searchCategories(trimmedQuery)
    .filter(category => !isDiscoveryCategorySelected(category, interests, categories))
    .slice(0, Math.max(0, Math.min(8, limit)));
}

export function matchesDiscoveryInterest(activity, interestKey) {
  const interest = byKey.get(interestKey);
  if (!interest) return false;
  const categories = getActivityCategories(activity);
  if (interestKey === 'help') return isHelpRequest(activity) || supportsHelpRequest(categories);
  const names = new Set(interest.categories.map(normalized));
  return categories.some(category => names.has(normalized(category)) ||
    getCategoryFilterTones(category).some(tone => interest.tones.includes(tone)));
}

// Broad interests are alternatives; specific activity types are alternatives.
// Selecting both narrows the chosen interests to those types. Every selected
// cost/level/people/mood/intent modifier must also match.
export function matchesDiscoveryFilters(activity, { interests = [], categories = [] } = {}) {
  const actual = new Set(getActivityCategories(activity).map(normalized));
  const types = [];
  const selectedInterests = new Set(interests);
  for (const raw of categories) {
    const category = normalizeCategoryTag(raw);
    if (!category) return false;
    if (isDiscoveryModifier(category)) {
      if (!actual.has(normalized(category))) return false;
    } else {
      const broad = discoveryInterestForCategory(category);
      if (broad) selectedInterests.add(broad);
      else types.push(category);
    }
  }
  const matchesInterest = !selectedInterests.size ||
    [...selectedInterests].some(interest => matchesDiscoveryInterest(activity, interest));
  const matchesType = !types.length || types.some(category => actual.has(normalized(category)));
  return matchesInterest && matchesType;
}
