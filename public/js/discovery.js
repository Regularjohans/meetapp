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
const broadCategoryKeys = new Map(Object.entries({
  Outdoors: 'outdoors', 'Physical activity': 'sports', Sport: 'sports', Indoors: 'indoors',
  'Food & Drink': 'food', Social: 'social', Creative: 'creative', 'Animals / Pets': 'pets',
  Help: 'help', Urgent: 'urgent',
}).map(([category, interest]) => [normalized(category), interest]));
const toneKeys = { green: 'outdoors', teal: 'sports', plum: 'indoors', amber: 'food', blue: 'social', gold: 'creative', brown: 'pets', pink: 'help', red: 'urgent', rainbow: 'custom' };

export function discoveryInterestForCategory(category) { return broadCategoryKeys.get(normalized(category)) || null; }
export function interestForTone(tone) { return toneKeys[tone] || null; }
export function isDiscoveryModifier(category) { return modifiers.has(normalized(category)); }

export function isDiscoveryInterestSelected(key, interests, categories) {
  return interests.has(key) || [...categories].some(category => discoveryInterestForCategory(category) === key);
}

export function toggleDiscoveryInterest(key, interests, categories) {
  if (isDiscoveryInterestSelected(key, interests, categories)) {
    interests.delete(key);
    for (const category of categories) {
      if (discoveryInterestForCategory(category) === key && !isDiscoveryModifier(category)) categories.delete(category);
    }
  } else {
    interests.add(key);
  }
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
  const selectedCategories = new Set([...categories].map(normalized));
  return searchCategories(trimmedQuery).filter(category => {
    if (selectedCategories.has(normalized(category))) return false;
    const broad = discoveryInterestForCategory(category);
    return !broad || !isDiscoveryInterestSelected(broad, interests, categories);
  }).slice(0, Math.max(0, Math.min(8, limit)));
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

// Activity types and broad interests are alternatives in one OR pool.
// Every selected cost/level/people/mood/intent modifier must also match.
export function matchesDiscoveryFilters(activity, { interests = [], categories = [] } = {}) {
  const actual = new Set(getActivityCategories(activity).map(normalized));
  const types = [];
  for (const raw of categories) {
    const category = normalizeCategoryTag(raw);
    if (!category) return false;
    if (isDiscoveryModifier(category)) {
      if (!actual.has(normalized(category))) return false;
    } else types.push(category);
  }
  const selectedInterests = [...interests];
  if (!types.length && !selectedInterests.length) return true;
  return selectedInterests.some(interest => matchesDiscoveryInterest(activity, interest)) ||
    types.some(category => {
      const broad = discoveryInterestForCategory(category);
      return broad ? matchesDiscoveryInterest(activity, broad) : actual.has(normalized(category));
    });
}
