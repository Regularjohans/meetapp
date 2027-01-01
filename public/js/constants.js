import { ACTIVITY_DICTIONARY } from './activity-dictionary.js';

export const CATEGORY_GROUPS = [
  { label: 'Activity', categories: [
    // Keep the original seven first so existing category sets retain their primary category.
    'Walk', 'Phone Call', 'Sport', 'Music', 'Humane Help', 'Drink / Coffee', 'Other',
    'Food', 'Breakfast', 'Lunch', 'Dinner', 'Brunch', 'Cooking', 'Baking', 'Picnic', 'Barbecue',
    'Physical activity', 'Workout', 'Running', 'Movement', 'Hiking', 'Cycling', 'Swimming',
    'Gym', 'Yoga', 'Stretching', 'Dancing', 'Tennis', 'Padel', 'Badminton', 'Table tennis',
    'Football', 'Basketball', 'Volleyball', 'Climbing', 'Skating', 'Skiing', 'Kayaking',
    'Dog walk', 'Nature', 'Beach', 'Board games', 'Card games', 'Video games', 'Quiz',
    'Movies', 'Reading', 'Art', 'Photography', 'Museum', 'Concert', 'Karaoke', 'Shopping',
    'Study', 'Work together', 'Language exchange', 'Volunteering', 'Errands', 'Explore the city',
    'Talking', 'Hanging out', 'Deep talks', 'Tea', 'Ice cream', 'Bakery', 'Street food',
    'Pub / Bar', 'Sauna', 'Ice bath', 'Pilates', 'Boxing', 'Martial arts', 'Golf', 'Disc golf',
    'Bowling', 'Billiards / Pool', 'Darts', 'Chess', 'Squash', 'Skateboarding', 'Surfing',
    'Snowboarding', 'Cross-country skiing', 'Fishing', 'Camping', 'Stargazing', 'Drawing',
    'Painting', 'Knitting / Crafts', 'Writing', 'Singing', 'Jam session', 'Theater',
    'Stand-up comedy', 'Thrifting', 'Flea market', 'Gardening', 'Day trip', 'Road trip',
    'Meditation', 'Book club', 'Networking', 'Dog park', 'Sunset watching',
    'Horseback riding', 'Horse care', 'Pet sitting', 'Animals / Pets',
    'Urgent help', 'Quick favor',
    'Help', 'Care', 'Caretaking', 'Lending a hand', 'Urgent', 'Hurry', 'Last minute',
    'Cat care', 'Dog training', 'Barn chores', 'Birdwatching', 'Farm visit', 'Dog meetup',
    'Need help now', 'Emergency favor',
    'Moving help', 'House sitting', 'Plant care', 'Car ride / Lift', 'Grocery run',
    'Tech help', 'Repair / DIY', 'Assembly / IKEA', 'Babysitting', 'Senior support',
    'Trail running', 'Bouldering', 'Paddleboarding', 'Rowing', 'Sailing', 'Foraging',
    'Berry picking', 'Mushroom picking', 'Rollerblading', 'Orienteering', 'CrossFit',
    'Calisthenics', 'Kickboxing', 'Frisbee', 'Pickleball', 'Handball', 'Ice skating', 'Sledding',
    'Coffee walk', 'Waffles', 'Pizza', 'Sushi', 'Tacos', 'Ramen', 'Tapas', 'Wine tasting',
    'Craft beer', 'Potluck', 'Farmers market', 'Hot chocolate',
    'Live music', 'Escape room', 'Arcade', 'Pottery', 'Woodworking', 'Sewing',
    'Sketching', 'Street photography', 'Open mic', 'Vinyl / Record shop',
    'Silent reading', 'Journaling', 'Coding / Tech', 'Brainstorming',
    'Rave', 'Party', 'Lottery', 'Clubbing', 'Festival', 'DJ set', 'House party', 'Pregame',
    'Afterparty', 'Rooftop hangout', 'Pub quiz', 'Improv', 'Poetry', 'Music production',
    'Choir', 'Filmmaking', 'Podcasting', 'Art gallery', 'New in town', 'Car meet',
    'Bingo', 'Poker', 'Dungeons & Dragons', 'Puzzles', 'Lego', 'Origami', 'Embroidery',
    'Crochet', 'Calligraphy', '3D printing', 'Movie marathon', 'Anime', 'Comics / Manga',
    'Laser tag', 'Mini golf', 'Mahjong', 'Backgammon', 'Catan / Strategy games', 'VR gaming',
    'LAN party', 'Spa / Wellness', 'Breathwork',
    'Bonfire', 'Hammock', 'Wild swimming', 'Snorkeling', 'Scuba diving', 'Canoeing', 'Rafting',
    'Boat trip', 'Island hopping', 'Sunrise watching', 'Northern lights', 'Geocaching',
    'Metal detecting', 'Kite flying', 'Urban exploring', 'Motorcycle ride', 'Cabin trip',
    'Snowshoeing', 'Ice fishing', 'Botanical garden',
    'Parkour', 'Jump rope', 'Powerlifting', 'Weightlifting', 'Spinning', 'Zumba',
    'Salsa / Bachata', 'Swing dancing', 'Ballet', 'Gymnastics', 'Archery', 'Fencing',
    'Jiu-jitsu', 'Wrestling', 'Rugby', 'Floorball', 'Ice hockey', 'Kitesurfing',
    'Matcha', 'Bubble tea', 'Smoothies', 'Mocktails', 'Cocktails', 'Burger', 'Pasta',
    'Dumplings', 'Kebab', 'Dessert', 'Cheese tasting', 'Food truck',
    'Cat cafe', 'Shelter volunteering', 'Aquarium visit', 'Zoo visit',
    'Bike repair', 'Tutoring', 'Jump start car', 'Lost item search',
    'Challenge', 'Dare', 'Bucket list', 'Try something new', 'Comfort zone',
    'Scavenger hunt', 'Photo challenge', 'Mystery plan', 'Bathing', 'Cold plunge',
    'Step challenge', 'Sunrise swim', 'Food challenge', 'Coffee crawl', 'Thrift challenge',
    'Skill swap', 'Blind book swap',
  ] },
  { label: 'People', categories: ['Companion', 'Group activity', 'One on one', 'Pair', '2 on 2', 'Small group'] },
  { label: 'Level', categories: ['Beginner', 'Intermediate', 'Advanced', 'All levels'] },
  { label: 'Cost', categories: ['Free', 'Fee'] },
  { label: 'Vibe', categories: ['Fun', 'Relaxed', 'Social', 'Quiet', 'Active', 'Creative', 'Spontaneous', 'Outdoors', 'Indoors', 'Playful', 'Friendly'] },
];

export const CATEGORIES = CATEGORY_GROUPS.flatMap(group => group.categories);
// Discovery suggestions remain custom tags in the persisted 319-category schema.
export const DISCOVERY_CATEGORIES = [...CATEGORIES, ...ACTIVITY_DICTIONARY.map(entry => entry.name)];
export const MAX_ACTIVITY_CATEGORIES = 12;
export const MAX_CATEGORY_LENGTH = 30;
export const HIDDEN_CATEGORIES = new Set(['Humane Help']);

export const SAFETY_FLAG_REASONS = [
  'No-show or wrong person',
  'Felt uncomfortable or unsafe',
  'Boundary crossed / harassment',
  'Unsafe meeting location',
  'Other safety concern',
];

export const REPORT_REASONS = [
  'Harassment or abusive behavior',
  'Spam or misleading activity',
  'Unsafe or inappropriate content',
  'Impersonation or scam',
  'Other',
];

export const DEMO_CITY_COORDS = {
  Oslo: { lat: 59.9139, lng: 10.7522 },
  Stockholm: { lat: 59.3293, lng: 18.0686 },
  Bergen: { lat: 60.3913, lng: 5.3221 },
  Gothenburg: { lat: 57.7089, lng: 11.9746 },
  Copenhagen: { lat: 55.6761, lng: 12.5683 },
};

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Only permit https:// URLs or JPEG/PNG/WebP data URIs in <img> src attributes.
 */
export function safeImageUrl(url) {
  const s = String(url ?? '').trim();
  if (/^https:\/\//i.test(s)) return s;
  if (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(s)) return s;
  return null;
}

/**
 * Returns local calendar date formatted as YYYY-MM-DD, offset by offsetDays.
 */
export function localDateISO(offsetDays = 0) {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function isToday(dateStr) {
  return dateStr === localDateISO(0);
}

/**
 * True if dateStr falls between today and 6 days from today (inclusive).
 */
export function isThisWeek(dateStr) {
  if (!dateStr) return false;
  const start = localDateISO(0);
  const end = localDateISO(6);
  return dateStr >= start && dateStr <= end;
}

export function formatFriendlyDate(dateStr) {
  if (!dateStr) return '';
  if (dateStr === localDateISO(0)) return 'Today';
  if (dateStr === localDateISO(1)) return 'Tomorrow';
  const [y, m, d] = String(dateStr).split('-').map(Number);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return String(dateStr);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

export function formatDuration(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

export function uuid() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

