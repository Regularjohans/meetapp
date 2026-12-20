import { CATEGORIES } from './constants.js';

// Aliases help discovery; only the predefined category names are stored.
const ALIASES = {
  Walk: ['walking', 'stroll'],
  'Phone Call': ['phonecall', 'call', 'remote', 'telephone'],
  Sport: ['sports', 'exercise'],
  'Humane Help': ['helping', 'help others', 'community help'],
  'Drink / Coffee': ['coffee', 'cafe', 'café', 'tea', 'drinks'],
  Food: ['eat', 'eating', 'meal', 'restaurant'],
  Barbecue: ['bbq', 'grill', 'grilling'],
  'Physical activity': ['physical', 'exercise', 'fitness'],
  Workout: ['work out', 'exercise', 'training', 'fitness'],
  Running: ['run', 'jog', 'jogging'],
  Movement: ['move', 'moving'],
  Hiking: ['hike', 'trek', 'trail'],
  Cycling: ['cycle', 'bike', 'biking', 'bicycle'],
  Swimming: ['swim', 'pool'],
  Gym: ['weights', 'strength training'],
  Dancing: ['dance'],
  'Table tennis': ['ping pong', 'pingpong'],
  Football: ['soccer'],
  Climbing: ['climb', 'bouldering'],
  Skating: ['skate', 'ice skating', 'roller skating'],
  Skiing: ['ski', 'cross country skiing'],
  Kayaking: ['kayak', 'canoe', 'paddling'],
  'Dog walk': ['dog walking', 'walk dog', 'dogs'],
  'Board games': ['boardgames', 'tabletop'],
  'Card games': ['cards'],
  'Video games': ['gaming', 'videogames'],
  Quiz: ['trivia'],
  Movies: ['movie', 'cinema', 'film'],
  Reading: ['read', 'books', 'book club'],
  Art: ['drawing', 'painting', 'crafts'],
  Photography: ['photos', 'photo walk', 'camera'],
  Museum: ['museums', 'gallery', 'exhibition'],
  Concert: ['concerts', 'gig', 'live music'],
  Study: ['studying', 'homework'],
  'Work together': ['coworking', 'co working', 'co-working', 'work'],
  'Language exchange': ['languages', 'language practice', 'conversation practice'],
  Volunteering: ['volunteer', 'helping', 'community service'],
  Errands: ['errand', 'chores'],
  'Explore the city': ['exploring', 'sightseeing', 'city walk'],
  Companion: ['company', 'companionship', 'buddy'],
  'Group activity': ['group', 'groups', 'team'],
  'One on one': ['one-on-one', 'oneonone', '1 on 1', '1on1', '1v1', 'one to one'],
  Pair: ['pairs', 'couple', 'two people', 'duo'],
  '2 on 2': ['2on2', '2-on-2', 'two on two', 'two-on-two', '2v2', '2vs2', 'doubles'],
  'Small group': ['small groups'],
  Beginner: ['beginners', 'newcomer', 'first time', 'starting out'],
  Intermediate: ['some experience'],
  Advanced: ['experienced', 'expert'],
  'All levels': ['any level', 'all abilities', 'all skill levels'],
  Free: ['no cost', 'free of charge'],
  Fee: ['paid', 'cost', 'ticket', 'entry fee'],
  Fun: ['playful'],
  Relaxed: ['relax', 'chill', 'easygoing', 'casual'],
  Social: ['socialize', 'socialise', 'meet people'],
  Quiet: ['calm', 'peaceful'],
  Active: ['energetic'],
  Creative: ['creativity'],
  Spontaneous: ['spontaneous', 'now', 'last minute'],
  Outdoors: ['outside', 'outdoor'],
  Indoors: ['inside', 'indoor'],
};

function searchText(value) {
  return String(value ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
}

export function getActivityCategories(activity) {
  if (!activity) return [];
  const values = Array.isArray(activity.categories) && activity.categories.length
    ? activity.categories : [activity.category || 'Other'];
  return CATEGORIES.filter(category => values.includes(category));
}

export function matchesActivityCategories(activity, selected = []) {
  const categories = new Set(getActivityCategories(activity));
  return [...selected].every(category => categories.has(category));
}

export function searchCategories(query = '') {
  const terms = searchText(query).split(/\s+/).filter(Boolean);
  return CATEGORIES.filter(category => {
    const text = searchText([category, ...(ALIASES[category] || [])].join(' '));
    return terms.every(term => text.includes(term));
  });
}
