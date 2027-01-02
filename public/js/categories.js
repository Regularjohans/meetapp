import { CATEGORIES, CATEGORY_GROUPS, DISCOVERY_CATEGORIES, HIDDEN_CATEGORIES, MAX_CATEGORY_LENGTH } from './constants.js';
import { ACTIVITY_DICTIONARY, CATEGORY_ALIAS_EXTENSIONS } from './activity-dictionary.js';

// Aliases help discovery; selected category names (never aliases) are stored.
const ALIASES = {
  Walk: ['walking', 'stroll', 'gåtur', 'tur', 'promenad', 'caminar', 'paseo', 'مشي', 'تمشية', 'socod', 'lugayn', 'چلنا', 'سیر'],
  'Phone Call': ['phonecall', 'call', 'remote', 'telephone', 'ring', 'telefonsamtale', 'ringa', 'llamada', 'مكالمة', 'اتصال', 'wac', 'telefoon', 'فون', 'کال'],
  Sport: ['sports', 'exercise', 'idrett', 'trening', 'deporte', 'رياضة', 'ciyaaro', 'isboorti', 'کھیل'],
  Music: ['musikk', 'musik', 'música', 'موسيقى', 'muusig', 'موسیقی'],
  'Humane Help': ['helping', 'help others', 'community help'],
  'Drink / Coffee': ['coffee', 'cafe', 'café', 'tea', 'drinks', 'kaffe', 'kafe', 'fika', 'قهوة', 'qaxwo', 'bun', 'کافی', 'food and drink'],
  Food: ['eat', 'eating', 'meal', 'restaurant', 'mat', 'spise', 'äta', 'comida', 'comer', 'طعام', 'أكل', 'cunto', 'کھانا', 'food and drink'],
  Tea: ['te', 'té', 'شاي', 'shaah', 'چائے'],
  Dinner: ['middag', 'cena', 'عشاء', 'casho', 'رات کا کھانا'],
  Lunch: ['lunsj', 'almuerzo', 'غداء', 'qado', 'دوپہر کا کھانا'],
  Breakfast: ['frokost', 'frukost', 'desayuno', 'فطور', 'quraac', 'ناشتہ'],
  Barbecue: ['bbq', 'grill', 'grilling'],
  'Physical activity': ['physical', 'exercise', 'fitness'],
  Workout: ['work out', 'exercise', 'training', 'fitness', 'trene', 'trening', 'träning', 'entrenar', 'تمرين', 'jimicsi', 'ورزش'],
  Running: ['run', 'jog', 'jogging', 'løpe', 'løping', 'jogge', 'löpning', 'correr', 'جري', 'ركض', 'orod', 'دوڑ'],
  Movement: ['move', 'moving'],
  Hiking: ['hike', 'trek', 'trail', 'fjelltur', 'skogstur', 'vandring', 'senderismo', 'مشي جبلي', 'buur', 'ہائیکنگ'],
  Cycling: ['cycle', 'bike', 'biking', 'bicycle', 'sykle', 'sykling', 'cykla', 'ciclismo', 'bici', 'دراجة', 'baaskiil', 'سائیکل'],
  Swimming: ['swim', 'pool', 'svømme', 'svømming', 'bade', 'simma', 'nadar', 'سباحة', 'dabaal', 'تیراکی'],
  Gym: ['weights', 'strength training', 'treningssenter', 'styrke', 'gimnasio', 'نادي رياضي', 'جيم', 'جیم'],
  Yoga: ['يوغا', 'یوگا'],
  Dancing: ['dance', 'danse', 'dans', 'bailar', 'baile', 'رقص', 'ciyaar'],
  'Table tennis': ['ping pong', 'pingpong'],
  Football: ['soccer', 'fotball', 'fotboll', 'fútbol', 'كرة قدم', 'kubad', 'kubadda cagta', 'فٹبال'],
  Basketball: ['basket', 'baloncesto', 'كرة سلة', 'kubadda kolayga', 'باسکٹ بال'],
  Climbing: ['climb', 'bouldering'],
  Skating: ['skate', 'ice skating', 'roller skating'],
  Skiing: ['ski', 'cross country skiing'],
  Kayaking: ['kayak', 'canoe', 'paddling'],
  'Dog walk': ['dog walking', 'walk dog', 'dogs', 'hundetur', 'hund', 'hundpromenad', 'pasear perro', 'كلب', 'ey', 'کتا'],
  'Board games': ['boardgames', 'tabletop', 'brettspill', 'brädspel', 'juegos de mesa', 'ألعاب لوحية', 'بورڈ گیمز'],
  'Card games': ['cards', 'kortspill', 'kortspel', 'cartas', 'ورق', 'تاش'],
  'Video games': ['gaming', 'videogames', 'spill', 'spela', 'videojuegos', 'ألعاب فيديو', 'گیمنگ'],
  Chess: ['sjakk', 'schack', 'ajedrez', 'شطرنج'],
  Quiz: ['trivia'],
  Movies: ['movie', 'cinema', 'film', 'kino', 'bio', 'película', 'cine', 'أفلام', 'سينما', 'filim', 'فلم'],
  Reading: ['read', 'books', 'book club', 'lese', 'bøker', 'läsa', 'leer', 'libros', 'قراءة', 'كتب', 'akhris', 'مطالعہ'],
  Art: ['drawing', 'painting', 'crafts', 'kunst', 'tegne', 'male', 'konst', 'arte', 'فن', 'رسم', 'farshaxan', 'آرٹ'],
  Photography: ['photos', 'photo walk', 'camera'],
  Museum: ['museums', 'gallery', 'exhibition'],
  Concert: ['concerts', 'gig', 'live music'],
  Study: ['studying', 'homework', 'studere', 'lese sammen', 'plugga', 'estudiar', 'دراسة', 'مذاكرة', 'waxbarasho', 'پڑھائی'],
  'Work together': ['coworking', 'co working', 'co-working', 'work'],
  'Language exchange': ['languages', 'language practice', 'conversation practice', 'språkkafé', 'språkutveksling', 'intercambio', 'تبادل لغات', 'luqad', 'زبان'],
  Volunteering: ['volunteer', 'helping', 'community service'],
  Errands: ['errand', 'chores'],
  'Explore the city': ['exploring', 'sightseeing', 'city walk', 'guide', 'local guide', 'tour', 'tour guide', 'city tour', 'walking tour', 'tourist', 'visitor', 'solo traveler', 'solo traveller', 'backpacker', 'show around', 'show me around', 'hidden gems', 'utforske', 'byvandring', 'turist', 'omvisning', 'lokalkjent', 'vise rundt', 'stadsvandring', 'visa runt', 'explorar', 'turista', 'guia', 'guía', 'استكشاف المدينة', 'سياحة', 'سائح', 'مرشد', 'magaalo', 'dalxiis', 'شہر', 'سیاح', 'گائیڈ'],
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
  Free: ['no cost', 'free of charge', 'gratis', 'مجاني', 'bilaash', 'مفت'],
  Fee: ['paid', 'cost', 'ticket', 'entry fee'],
  Fun: ['playful'],
  Relaxed: ['relax', 'chill', 'easygoing', 'casual'],
  Social: ['socialize', 'socialise', 'meet people'],
  Quiet: ['calm', 'peaceful'],
  Active: ['energetic'],
  Creative: ['creativity'],
  Spontaneous: ['spontaneous', 'now', 'last minute'],
  Outdoors: ['outside', 'outdoor', 'ute', 'utendørs', 'utomhus', 'aire libre', 'في الخارج', 'bannaanka', 'باہر'],
  Indoors: ['inside', 'indoor', 'inne', 'innendørs', 'inomhus', 'interior', 'في الداخل', 'gudaha', 'اندر'],
  Talking: ['talk', 'chat', 'chatting', 'conversation', 'speak', 'prate', 'snakke', 'prat', 'hablar', 'charla', 'دردشة', 'كلام', 'sheeko', 'بات چیت'],
  'Hanging out': ['hang out', 'hangout', 'chill', 'henge', 'sosialt', 'hänga', 'pasar el rato', 'تجمع', 'جلسة', 'la joog', 'ملنا'],
  'Deep talks': ['meaningful talk', 'philosophy'],
  Sauna: ['badstue', 'bastu', 'steam', 'ساونا', 'سونا'],
  'Ice bath': ['cold plunge', 'winter swim', 'isbading'],
  'Billiards / Pool': ['pool', 'snooker', '8 ball'],
  'Cross-country skiing': ['langrenn', 'nordic ski'],
  'Knitting / Crafts': ['knit', 'crochet', 'diy', 'crafts'],
  'Stand-up comedy': ['comedy', 'standup'],
  Thrifting: ['second hand', 'vintage', 'loppis'],
  'Flea market': ['loppemarked', 'market'],
  'Jam session': ['jam', 'instruments', 'band'],
  'Pub / Bar': ['pub', 'bar', 'beer', 'wine', 'øl', 'utepils', 'cerveza', 'حانة', 'بیئر'],
  'Book club': ['books'],
  Meditation: ['mindfulness', 'breathing'],
  'Sunset watching': ['sunset', 'viewpoint'],
  'Day trip': ['excursion', 'outing', 'sightseeing', 'tour', 'tourist', 'dagstur', 'utflukt', 'utflykt', 'excursión'],
  'Road trip': ['drive', 'car ride'],
  'Dog park': ['dogs', 'puppy', 'dog'],
  'Horseback riding': ['horse', 'horses', 'riding', 'equestrian', 'ride'],
  'Horse care': ['horse', 'horses', 'stable', 'stables', 'barn', 'grooming', 'helping with horses'],
  'Pet sitting': ['dog sitting', 'watch my dog', 'cat sitting', 'dog sitter', 'pet care', 'babysit dog'],
  'Animals / Pets': ['animals', 'animal', 'pets', 'pet', 'dog', 'cat', 'horse'],
  'Urgent help': ['emergency', 'help needed', 'urgent', 'today', 'last minute help', 'sos', 'need help', 'haster', 'akutt', 'urgente', 'مساعدة عاجلة', 'degdeg', 'فوری مدد'],
  'Quick favor': ['favor', 'favour', 'quick help', 'lend a hand', 'small help'],
  Help: ['assist', 'assistance', 'support', 'help out', 'helping', 'help others', 'community help', 'hjelp', 'hjelpe', 'hjälp', 'ayuda', 'مساعدة', 'caawimo', 'caawi', 'مدد'],
  Care: ['caring', 'kindness', 'check in', 'caregiver', 'support'],
  Caretaking: ['caregiver', 'look after', 'watch over', 'house sitting', 'elder care', 'pet care'],
  'Lending a hand': ['lend a hand', 'favor', 'help move', 'help out'],
  Urgent: ['emergency', 'asap', 'right now', 'hurry', 'sos'],
  Hurry: ['urgent', 'rush', 'asap', 'fast', 'quick', 'emergency'],
  'Last minute': ['last-minute', 'spontaneous', 'now', 'tonight', 'today', 'urgent'],
  'Cat care': ['cat sitting', 'cats', 'kitten', 'feed cat'],
  'Dog training': ['puppy training', 'obedience', 'dogs'],
  'Barn chores': ['stable', 'horses', 'farm', 'mucking'],
  Birdwatching: ['birds', 'birding', 'nature'],
  'Farm visit': ['farm', 'animals', 'barn'],
  'Dog meetup': ['dogs', 'playdate', 'puppies'],
  'Need help now': ['urgent', 'emergency', 'asap', 'sos'],
  'Emergency favor': ['urgent', 'emergency', 'quick help', 'asap'],
  'Moving help': ['moving', 'carry', 'boxes', 'furniture', 'flytte'],
  'House sitting': ['watch house', 'home care', 'plants'],
  'Plant care': ['watering', 'repotting', 'plants', 'houseplants'],
  'Car ride / Lift': ['carpool', 'ride', 'lift', 'driving', 'skyss'],
  'Grocery run': ['groceries', 'shopping', 'handle'],
  'Tech help': ['computer', 'phone help', 'wifi', 'fix laptop'],
  'Repair / DIY': ['fix', 'tools', 'handyman', 'diy'],
  'Assembly / IKEA': ['ikea', 'furniture', 'build furniture', 'flatpack'],
  Babysitting: ['kids', 'childcare', 'barnevakt'],
  'Senior support': ['elderly', 'visit senior', 'company'],
  'Trail running': ['trail', 'running', 'sti'],
  Bouldering: ['climb', 'climbing', 'buldring'],
  Paddleboarding: ['sup', 'stand up paddle', 'paddle'],
  Rowing: ['row', 'boat', 'roing'],
  Sailing: ['sail', 'sailboat', 'seiling'],
  Foraging: ['wild food', 'sanke', 'nature'],
  'Berry picking': ['berries', 'blueberries', 'foraging', 'bær'],
  'Mushroom picking': ['sopp', 'mushrooms', 'foraging'],
  Rollerblading: ['inline', 'roller skating', 'blades'],
  Orienteering: ['orientering', 'map', 'compass'],
  CrossFit: ['cross fit', 'wod', 'workout'],
  Calisthenics: ['bodyweight', 'pullups', 'street workout'],
  Kickboxing: ['martial arts', 'muay thai', 'boxing'],
  Frisbee: ['ultimate', 'disc'],
  Pickleball: ['paddle', 'racket'],
  Handball: ['håndball', 'ball'],
  'Ice skating': ['skating', 'rink', 'skoyter', 'skøyter'],
  Sledding: ['aking', 'toboggan', 'snow', 'sled'],
  'Coffee walk': ['coffee', 'walk', 'fika', 'kaffetur'],
  Waffles: ['vaffel', 'vafler', 'waffle', 'cafe'],
  'Wine tasting': ['wine', 'vin', 'tasting'],
  'Craft beer': ['beer', 'brewery', 'ipa', 'øl'],
  Potluck: ['shared meal', 'dinner', 'spleiselag'],
  'Farmers market': ['market', 'bondens marked', 'produce'],
  'Hot chocolate': ['cocoa', 'kakao', 'warm drink'],
  'Live music': ['concert', 'gig', 'band'],
  'Escape room': ['puzzle', 'escape'],
  Arcade: ['retro games', 'pinball', 'gaming'],
  Pottery: ['ceramics', 'clay', 'keramikk'],
  Woodworking: ['carpentry', 'wood', 'sløyd'],
  Sewing: ['tailoring', 'mending', 'sy'],
  Sketching: ['drawing', 'sketch', 'pen'],
  'Street photography': ['camera', 'photos', 'street photo'],
  'Open mic': ['comedy', 'poetry', 'music', 'stage'],
  'Vinyl / Record shop': ['records', 'vinyl', 'music store', 'lp'],
  'Silent reading': ['books', 'reading', 'quiet'],
  Journaling: ['writing', 'diary', 'reflection'],
  'Coding / Tech': ['programming', 'developer', 'hackathon', 'code'],
  Brainstorming: ['ideas', 'creative', 'workshop'],
  Rave: ['techno', 'electronic', 'edm', 'club', 'clubbing', 'nightlife', 'dj'],
  Party: ['celebration', 'fest', 'nightlife', 'pregame', 'vorspiel', 'house party', 'fiesta', 'حفلة', 'xaflad', 'پارٹی'],
  Lottery: ['lotto', 'raffle', 'draw', 'lodd', 'scratch off'],
  Bingo: ['bingo night', 'numbers game', 'game night'],
  Clubbing: ['nightclub', 'club', 'nightlife', 'dance floor', 'dj'],
  Festival: ['music festival', 'festivals', 'summer festival'],
  'DJ set': ['dj', 'decks', 'mixing', 'electronic', 'house music', 'techno'],
  'House party': ['home party', 'hjemmefest', 'party'],
  Pregame: ['vorspiel', 'pre drinks', 'pre-drinks', 'warm up', 'party'],
  Afterparty: ['nachspiel', 'after party', 'late night', 'party'],
  'Rooftop hangout': ['rooftop', 'terrace', 'views', 'drinks'],
  'Pub quiz': ['quiz', 'trivia', 'pub', 'bar'],
  Improv: ['improvisation', 'comedy', 'acting', 'theater'],
  Poetry: ['poems', 'spoken word', 'slam poetry', 'writing'],
  'Music production': ['beats', 'synth', 'ableton', 'fl studio', 'studio'],
  Choir: ['singing', 'vocals', 'kor', 'harmony'],
  Filmmaking: ['video', 'short film', 'cinema', 'camera'],
  Podcasting: ['podcast', 'mic', 'recording', 'audio'],
  'Art gallery': ['gallery', 'exhibition', 'art show', 'vernissage'],
  'New in town': ['newcomer', 'expat', 'moved here', 'make friends', 'visitor', 'tourist', 'traveler', 'traveller', 'solo traveler', 'backpacker', 'exchange student', 'ny i byen', 'ny i stan', 'nuevo en la ciudad', 'جديد في المدينة'],
  'Car meet': ['cars', 'motorsport', 'drive', 'car enthusiasts'],
  Poker: ['texas holdem', 'cards', 'card game'],
  'Dungeons & Dragons': ['dnd', 'd&d', 'rpg', 'tabletop', 'roleplay'],
  Puzzles: ['jigsaw', 'puzzle'],
  Lego: ['bricks', 'building', 'model'],
  Crochet: ['yarn', 'knitting', 'hekle', 'crafts'],
  'Movie marathon': ['films', 'cinema', 'binge watch', 'movies'],
  Anime: ['manga', 'japanese animation', 'cosplay'],
  'Comics / Manga': ['comics', 'graphic novel', 'manga'],
  'Mini golf': ['minigolf', 'putt putt', 'golf'],
  'Catan / Strategy games': ['catan', 'strategy', 'board games', 'eurogame'],
  'VR gaming': ['virtual reality', 'quest', 'vr', 'gaming'],
  'LAN party': ['pc gaming', 'lan', 'gaming', 'esports'],
  'Spa / Wellness': ['spa', 'wellness', 'massage', 'relax', 'sauna'],
  Breathwork: ['breathing', 'wim hof', 'meditation'],
  Bonfire: ['bål', 'campfire', 'fire pit', 'fire'],
  'Wild swimming': ['open water', 'lake swim', 'sea swim', 'bading'],
  Canoeing: ['canoe', 'kano', 'paddling'],
  'Boat trip': ['boat', 'båttur', 'ferry', 'cruising'],
  'Northern lights': ['aurora', 'nordlys', 'night sky'],
  Geocaching: ['treasure hunt', 'gps', 'caching'],
  'Motorcycle ride': ['motorbike', 'mc', 'biker', 'riding'],
  'Cabin trip': ['hyttetur', 'hytte', 'cabin', 'weekend trip'],
  Snowshoeing: ['truger', 'snow', 'winter hike'],
  'Ice fishing': ['isfiske', 'fishing', 'winter'],
  'Salsa / Bachata': ['salsa', 'bachata', 'latin dance', 'dancing'],
  'Jiu-jitsu': ['bjj', 'grappling', 'martial arts'],
  Floorball: ['innebandy', 'hockey'],
  'Ice hockey': ['hockey', 'ishockey', 'skating'],
  Kitesurfing: ['kite', 'kiting', 'surfing'],
  'Bubble tea': ['boba', 'milk tea', 'tea'],
  Cocktails: ['drinks', 'mixology', 'bar'],
  Mocktails: ['non alcoholic', 'zero proof', 'drinks'],
  'Cat cafe': ['cats', 'coffee', 'katt'],
  'Shelter volunteering': ['animal shelter', 'dogs', 'cats', 'rescue', 'volunteer'],
  'Bike repair': ['bicycle', 'sykkel', 'fix bike', 'mechanic'],
  Tutoring: ['homework help', 'teaching', 'study help', 'mentor'],
  'Jump start car': ['dead battery', 'car battery', 'startkabler', 'roadside'],
  'Lost item search': ['lost keys', 'lost phone', 'missing', 'help find'],
  Challenge: ['challenges', 'utfordring', 'utmaning', 'dare', 'mission'],
  Dare: ['dares', 'friendly dare', 'playful dare', 'challenge', 'utfordring', 'utmaning'],
  'Bucket list': ['dream', 'goals', 'once in a lifetime', 'wish list'],
  'Try something new': ['first time', 'new experience', 'try new', 'rookie', 'prøve noe nytt', 'testa något nytt'],
  'Comfort zone': ['out of comfort zone', 'push yourself', 'brave', 'komfortsone'],
  'Scavenger hunt': ['treasure hunt', 'clues', 'skattejakt', 'skattjakt'],
  'Photo challenge': ['photo walk', 'camera challenge', 'fotoutfordring'],
  'Mystery plan': ['surprise', 'spontaneous', 'overraskelse', 'överraskning'],
  Bathing: ['bade', 'bading', 'bada', 'swim', 'fjord', 'lake swim', 'dip'],
  'Cold plunge': ['ice bath', 'cold swim', 'isbading', 'kaldbad', 'vinterbad'],
  'Step challenge': ['steps', 'walking goal', 'skritt', 'stegutmaning'],
  'Sunrise swim': ['morning swim', 'morgenbad', 'morgondopp', 'early swim'],
  'Food challenge': ['spicy food', 'taste test', 'matutfordring'],
  'Coffee crawl': ['cafe hopping', 'coffee tour', 'kaffetur', 'fika'],
  'Thrift challenge': ['second hand', 'vintage', 'loppis', 'gjenbruk'],
  'Skill swap': ['teach', 'learn', 'exchange skills', 'bytte kunnskap'],
  'Blind book swap': ['book exchange', 'books', 'bokbytte', 'bokbyte'],
  Playful: ['fun', 'silly', 'lighthearted', 'leken', 'lekfull'],
  Friendly: ['welcoming', 'kind', 'warm', 'vennlig', 'vänlig'],
};

const TEAL_CATEGORIES = new Set([
  'Physical activity', 'Sport', 'Workout', 'Running', 'Trail running', 'Movement', 'Cycling',
  'Swimming', 'Gym', 'Yoga', 'Stretching', 'Pilates', 'Boxing', 'Kickboxing', 'Martial arts',
  'CrossFit', 'Calisthenics', 'Tennis', 'Padel', 'Badminton', 'Table tennis', 'Pickleball',
  'Squash', 'Football', 'Basketball', 'Volleyball', 'Handball', 'Climbing', 'Bouldering',
  'Skating', 'Ice skating', 'Rollerblading', 'Skateboarding', 'Skiing', 'Snowboarding',
  'Cross-country skiing', 'Golf', 'Disc golf', 'Frisbee', 'Active',
  'Parkour', 'Jump rope', 'Powerlifting', 'Weightlifting', 'Spinning', 'Zumba',
  'Salsa / Bachata', 'Swing dancing', 'Ballet', 'Gymnastics', 'Archery', 'Fencing',
  'Jiu-jitsu', 'Wrestling', 'Rugby', 'Floorball', 'Ice hockey', 'Kitesurfing',
  'Kayaking', 'Surfing', 'Paddleboarding', 'Rowing', 'Orienteering',
  'Wild swimming', 'Snorkeling', 'Scuba diving', 'Canoeing', 'Rafting',
  'Snowshoeing', 'Dancing', 'Cold plunge', 'Step challenge',
  '2 on 2', 'All levels',
]);

const AMBER_CATEGORIES = new Set([
  'Food & Drink', 'Drink / Coffee', 'Food', 'Breakfast', 'Lunch', 'Dinner', 'Brunch', 'Cooking', 'Baking',
  'Picnic', 'Barbecue', 'Tea', 'Ice cream', 'Bakery', 'Street food', 'Pub / Bar',
  'Coffee walk', 'Waffles', 'Pizza', 'Sushi', 'Tacos', 'Ramen', 'Tapas', 'Wine tasting',
  'Craft beer', 'Potluck', 'Farmers market', 'Hot chocolate',
  'Matcha', 'Bubble tea', 'Smoothies', 'Mocktails', 'Cocktails', 'Burger', 'Pasta',
  'Dumplings', 'Kebab', 'Dessert', 'Cheese tasting', 'Food truck',
  'Food challenge', 'Coffee crawl',
  'Friendly', 'Companion', 'Intermediate', 'Fee',
]);

const BLUE_CATEGORIES = new Set([
  'Talking', 'Hanging out', 'Deep talks', 'Phone Call',
  'Concert', 'Live music', 'Karaoke', 'Open mic', 'Stand-up comedy',
  'Shopping', 'Thrifting', 'Flea market', 'Vinyl / Record shop',
  'Explore the city',
  'Language exchange', 'Networking', 'Social',
  'Rave', 'Party', 'Lottery', 'Clubbing', 'Festival', 'DJ set', 'House party', 'Pregame',
  'Afterparty', 'Rooftop hangout', 'Pub quiz', 'Quiz', 'Mini golf', 'Laser tag',
  'New in town', 'Car meet',
  'Bucket list', 'Try something new', 'Comfort zone',
  'Mystery plan', 'Thrift challenge',
  'Group activity',
]);

const ORANGE_CATEGORIES = new Set(['Challenge', 'Spontaneous']);
const MAGENTA_CATEGORIES = new Set(['Dare', 'Playful']);
const INDIGO_CATEGORIES = new Set(['Other', 'Small group']);

const GOLD_CATEGORIES = new Set([
  'Creative', 'Art', 'Drawing', 'Painting', 'Sketching', 'Knitting / Crafts', 'Pottery',
  'Woodworking', 'Sewing', 'Origami', 'Embroidery', 'Crochet', 'Calligraphy', '3D printing',
  'Writing', 'Journaling', 'Poetry', 'Brainstorming', 'Music', 'Singing', 'Jam session',
  'Choir', 'Music production', 'Podcasting', 'Photography', 'Street photography',
  'Filmmaking', 'Improv', 'Art gallery', 'Photo challenge', 'Skill swap',
  'Fun',
]);

const PLUM_CATEGORIES = new Set([
  'Indoors', 'Reading', 'Silent reading', 'Book club', 'Study', 'Work together',
  'Coding / Tech', 'Meditation', 'Quiet', 'Relaxed',
  'Board games', 'Card games', 'Video games', 'Movies', 'Chess',
  'Bowling', 'Billiards / Pool', 'Darts', 'Escape room', 'Arcade',
  'Museum', 'Theater',
  'Bingo', 'Poker', 'Dungeons & Dragons', 'Puzzles', 'Lego', 'Movie marathon', 'Anime', 'Comics / Manga',
  'Mahjong', 'Backgammon', 'Catan / Strategy games', 'VR gaming',
  'LAN party', 'Spa / Wellness', 'Breathwork', 'Blind book swap',
]);

const BROWN_CATEGORIES = new Set([
  'Dog walk', 'Dog park', 'Horseback riding', 'Horse care', 'Pet sitting', 'Animals / Pets',
  'Cat care', 'Dog training', 'Barn chores', 'Birdwatching', 'Farm visit', 'Dog meetup',
  'Cat cafe', 'Shelter volunteering', 'Aquarium visit', 'Zoo visit',
]);

const RED_CATEGORIES = new Set([
  'Urgent', 'Urgent help', 'Hurry', 'Last minute',
  'Need help now', 'Emergency favor',
  'Jump start car', 'Lost item search',
  'Advanced',
]);

const PINK_CATEGORIES = new Set([
  'Help', 'Care', 'Caretaking', 'Quick favor', 'Lending a hand', 'Volunteering', 'Humane Help',
  'Moving help', 'House sitting', 'Plant care', 'Car ride / Lift', 'Grocery run',
  'Tech help', 'Repair / DIY', 'Assembly / IKEA', 'Babysitting', 'Senior support', 'Errands',
  'Bike repair', 'Tutoring',
  'One on one', 'Pair',
]);

const EXTRA_TONES = {
  'Road trip': ['blue'], 'Day trip': ['blue'],
  'Explore the city': ['green'], 'Street photography': ['green'],
  'Coffee walk': ['green'], 'Picnic': ['green'], 'Barbecue': ['green'], 'Farmers market': ['green'],
  'Pub / Bar': ['blue'], 'Wine tasting': ['blue'], 'Craft beer': ['blue'],
  'Dog walk': ['green'], 'Dog park': ['green'], 'Horseback riding': ['green', 'teal'], 'Birdwatching': ['green'], 'Dog meetup': ['blue'],
  'Board games': ['blue'], 'Card games': ['blue'], 'Quiz': ['plum'], 'Bowling': ['blue'],
  'Art gallery': ['plum', 'blue'], 'Music production': ['plum'], 'Podcasting': ['plum'],
  'Jam session': ['blue'], 'Choir': ['blue'], 'Improv': ['blue'],
  'Museum': ['gold'], 'Theater': ['gold'], 'Concert': ['gold'], 'Live music': ['gold'], 'Open mic': ['gold'],
  'Pottery': ['plum'], 'Knitting / Crafts': ['plum'],
  'Billiards / Pool': ['blue'], 'Darts': ['blue'], 'Escape room': ['blue'], 'Arcade': ['blue'], 'Book club': ['blue'],
  'Hiking': ['teal'], 'Kayaking': ['green'], 'Paddleboarding': ['green'], 'Rowing': ['green'], 'Surfing': ['green'], 'Orienteering': ['green'],
  'Sailing': ['teal'], 'Sauna': ['plum'], 'Dancing': ['blue'],
  'Running': ['green'], 'Trail running': ['green'], 'Cycling': ['green'], 'Skiing': ['green'], 'Snowboarding': ['green'],
  'Cross-country skiing': ['green'], 'Golf': ['green'], 'Disc golf': ['green'], 'Frisbee': ['green'],
  'Rollerblading': ['green'], 'Skateboarding': ['green'], 'Ice skating': ['green'],
  'Urgent help': ['pink'], 'Emergency favor': ['pink'], 'Need help now': ['pink'],
  'Pub quiz': ['amber'],
  'Bingo': ['blue'], 'Poker': ['blue'], 'Dungeons & Dragons': ['blue'], 'Movie marathon': ['blue'],
  'Laser tag': ['teal', 'plum'], 'Mini golf': ['green', 'plum'], 'Mahjong': ['blue'], 'Backgammon': ['blue'],
  'Catan / Strategy games': ['blue'], 'VR gaming': ['blue'], 'LAN party': ['blue'],
  'Bonfire': ['blue'], 'Wild swimming': ['green'], 'Snorkeling': ['green'], 'Scuba diving': ['green'],
  'Canoeing': ['green'], 'Rafting': ['green'], 'Boat trip': ['blue'], 'Island hopping': ['blue'],
  'Urban exploring': ['blue'], 'Motorcycle ride': ['blue'], 'Cabin trip': ['blue'], 'Snowshoeing': ['green'],
  'Parkour': ['green'], 'Zumba': ['blue'], 'Salsa / Bachata': ['blue'], 'Swing dancing': ['blue'],
  'Rugby': ['green'], 'Kitesurfing': ['green'],
  'Mocktails': ['blue'], 'Cocktails': ['blue'], 'Cheese tasting': ['blue'], 'Food truck': ['green'],
  'Cat cafe': ['amber'], 'Shelter volunteering': ['pink'], 'Zoo visit': ['green'],
  'Jump start car': ['pink'], 'Lost item search': ['pink'],
  'Scavenger hunt': ['blue'], 'Photo challenge': ['green'],
  'Bathing': ['teal'], 'Cold plunge': ['green'], 'Step challenge': ['green'], 'Sunrise swim': ['teal'],
  'Food challenge': ['blue'], 'Coffee crawl': ['blue'],
  'Thrift challenge': ['gold'], 'Skill swap': ['blue'], 'Blind book swap': ['blue'],
  Challenge: ['blue'], Dare: ['blue'],
};

const STONE_CATEGORIES = new Set([
  'Other', 'Companion', 'Group activity', 'One on one', 'Pair', '2 on 2', 'Small group',
  'Beginner', 'Intermediate', 'Advanced', 'All levels', 'Free', 'Fee', 'Spontaneous', 'Fun',
  'Playful', 'Friendly',
]);

const PREDEFINED_MAP = new Map(CATEGORIES.map(category => [category.toLowerCase(), category]));
const DICTIONARY_MAP = new Map(ACTIVITY_DICTIONARY.map(entry => [entry.name.toLowerCase(), entry]));
const EXTENDED_ALIASES = new Map(Object.entries(CATEGORY_ALIAS_EXTENSIONS).map(([name, aliases]) => [name.toLowerCase(), aliases]));
const CONTROL_CHAR_RE = /[\u0000-\u001F\u007F]/;

export function normalizeCategoryTag(raw) {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.replace(/\s+/g, ' ').trim();
  if (!cleaned || cleaned.length > MAX_CATEGORY_LENGTH) return null;
  if (cleaned.includes('#') || CONTROL_CHAR_RE.test(cleaned)) return null;
  return PREDEFINED_MAP.get(cleaned.toLowerCase()) || cleaned;
}

export function canonicalizeCategories(rawValues, fallbackCategory = null) {
  const source = Array.isArray(rawValues) && rawValues.length
    ? rawValues
    : (fallbackCategory ? [fallbackCategory] : []);
  const predefined = new Set();
  const custom = new Map();
  for (const raw of source) {
    const tag = normalizeCategoryTag(raw);
    if (!tag) continue;
    if (PREDEFINED_MAP.has(tag.toLowerCase())) {
      predefined.add(PREDEFINED_MAP.get(tag.toLowerCase()));
    } else {
      const key = tag.toLowerCase();
      if (!custom.has(key)) custom.set(key, tag);
    }
  }
  const orderedPredefined = CATEGORIES.filter(category => predefined.has(category));
  const orderedCustom = [...custom.values()].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
  return [...orderedPredefined, ...orderedCustom];
}

export function getCategoryTone(category) {
  const normalized = PREDEFINED_MAP.get(String(category ?? '').trim().toLowerCase()) || String(category ?? '').trim();
  const suggestion = DICTIONARY_MAP.get(normalized.toLowerCase());
  if (suggestion) return suggestion.tone;
  if (INDIGO_CATEGORIES.has(normalized)) return 'indigo';
  if (ORANGE_CATEGORIES.has(normalized)) return 'orange';
  if (MAGENTA_CATEGORIES.has(normalized)) return 'magenta';
  if (RED_CATEGORIES.has(normalized)) return 'red';
  if (PINK_CATEGORIES.has(normalized)) return 'pink';
  if (BROWN_CATEGORIES.has(normalized)) return 'brown';
  if (TEAL_CATEGORIES.has(normalized)) return 'teal';
  if (AMBER_CATEGORIES.has(normalized)) return 'amber';
  if (BLUE_CATEGORIES.has(normalized)) return 'blue';
  if (GOLD_CATEGORIES.has(normalized)) return 'gold';
  if (PLUM_CATEGORIES.has(normalized)) return 'plum';
  if (PREDEFINED_MAP.has(normalized.toLowerCase())) return 'green';
  const lower = normalized.toLowerCase();
  if (/\b(urgent|hurry|emergency|asap|sos|now|rush)\b/.test(lower)) return 'red';
  if (/\b(dare|dares)\b/.test(lower)) return 'magenta';
  if (/\b(challenge|challenges)\b/.test(lower)) return 'orange';
  if (/\b(dog|dogs|puppy|cat|cats|kitten|horse|horses|pony|stable|pet|pets|animal|animals)\b/.test(lower)) return 'brown';
  if (/\b(help|care|caretaking|favor|favour|assist|volunteer|support|babysit|sitting|errand)\b/.test(lower)) return 'pink';
  if (/\b(workout|gym|run|running|jog|sport|sports|fitness|exercise|yoga|pilates|swim|swimming|climb|climbing|boulder|bouldering|tennis|padel|football|soccer|basketball|boxing|cycling|ski|skiing|crossfit)\b/.test(lower)) return 'teal';
  if (/\b(food|coffee|cafe|café|tea|eat|dinner|lunch|breakfast|brunch|bake|cook|pizza|sushi|drink|bar|pub)\b/.test(lower)) return 'amber';
  if (/\b(indoor|indoors|study|reading|board game|chess|coding|meditation|bingo|poker|mahjong)\b/.test(lower)) return 'plum';
  if (/\b(art|draw|drawing|paint|painting|sketch|pottery|craft|crafts|knitting|crochet|sewing|photo|photography|music|singing|writing|poetry|creative|ceramic|ceramics|film)\b/.test(lower)) return 'gold';
  if (/\b(rave|party|club|clubbing|festival|dj|nightlife|lottery|lotto|raffle)\b/.test(lower)) return 'blue';
  return 'rainbow';
}

export function normalizeSearchText(value) {
  return String(value ?? '')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/ø/g, 'o')
    .replace(/æ/g, 'ae')
    .replace(/ß/g, 'ss')
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}
const searchText = normalizeSearchText;

export function getActivityCategories(activity) {
  if (!activity) return [];
  const values = Array.isArray(activity.categories) && activity.categories.length
    ? activity.categories : [activity.category || 'Other'];
  return canonicalizeCategories(values);
}

export function getCardToneMeta(activity) {
  const cats = getActivityCategories(activity);
  const primaryCats = cats.filter(c => !META_MODIFIER_CATEGORIES.has(c) && c !== 'Other');
  const stripeSource = primaryCats.length ? primaryCats : cats;
  const allTones = stripeSource.map(c => getCategoryTone(c));
  const primaryTone = allTones.includes('red') ? 'red' : (allTones[0] || 'green');
  const stripeTones = [...new Set([primaryTone, ...allTones.filter(t => t !== 'stone')])].slice(0, 3);
  const stripeStyle = stripeTones.map((tone, i) => `--stripe-${i + 1}:var(--accent-${tone})`).join(';');
  return { primaryTone, stripeTones, stripeStyle };
}

export function getCategoryFilterTones(category) {
  const raw = String(category ?? '').trim();
  const suggestion = DICTIONARY_MAP.get(raw.toLowerCase());
  const normalized = PREDEFINED_MAP.get(raw.toLowerCase()) || suggestion?.name || raw;
  if (META_MODIFIER_CATEGORIES.has(normalized)) return [];
  const primary = getCategoryTone(normalized);
  const extras = [...(EXTRA_TONES[normalized] || []), ...(suggestion?.extraTones || [])];
  return [...new Set([primary, ...extras])];
}

export const QUICK_VIBE_FILTERS = [
  { key: '', tone: '', label: 'All' },
  { key: 'green', tone: 'green', label: 'Outdoors' },
  { key: 'teal', tone: 'teal', label: 'Physical activity' },
  { key: 'plum', tone: 'plum', label: 'Indoors' },
  { key: 'amber', tone: 'amber', label: 'Food & Drink' },
  { key: 'blue', tone: 'blue', label: 'Social' },
  { key: 'gold', tone: 'gold', label: 'Creative' },
  { key: 'brown', tone: 'brown', label: 'Animals' },
  { key: 'pink', tone: 'pink', label: 'Help' },
  { key: 'red', tone: 'red', label: 'Urgent' },
  { key: 'rainbow', tone: 'rainbow', label: 'Custom' },
];

export const PICKER_TONE_TABS = [
  { key: '', tone: '', label: 'All' },
  { key: 'green', tone: 'green', label: 'Outdoors' },
  { key: 'teal', tone: 'teal', label: 'Physical activity' },
  { key: 'plum', tone: 'plum', label: 'Indoors' },
  { key: 'amber', tone: 'amber', label: 'Food & Drink' },
  { key: 'blue', tone: 'blue', label: 'Social' },
  { key: 'gold', tone: 'gold', label: 'Creative' },
  { key: 'brown', tone: 'brown', label: 'Animals' },
  { key: 'pink', tone: 'pink', label: 'Help' },
  { key: 'red', tone: 'red', label: 'Urgent' },
];

const ACTIVITY_TONE_SECTIONS = [
  { tone: 'green', label: 'Outdoors', mainCategory: 'Outdoors' },
  { tone: 'teal', label: 'Physical activity', mainCategory: 'Physical activity' },
  { tone: 'plum', label: 'Indoors', mainCategory: 'Indoors' },
  { tone: 'amber', label: 'Food & Drink', mainCategory: 'Food & Drink', pinned: ['Drink / Coffee', 'Food'] },
  { tone: 'blue', label: 'Social', mainCategory: 'Social' },
  { tone: 'gold', label: 'Creative', mainCategory: 'Creative' },
  { tone: 'brown', label: 'Animals / Pets', mainCategory: 'Animals / Pets' },
  { tone: 'pink', label: 'Help', mainCategory: 'Help' },
  { tone: 'red', label: 'Urgent', mainCategory: 'Urgent' },
  { tone: 'indigo', label: 'Other', mainCategory: 'Other' },
];

export const MAIN_PICKER_CATEGORIES = new Set(
  ACTIVITY_TONE_SECTIONS.map(s => s.mainCategory).filter(Boolean).map(c => c.toLowerCase())
);

const PROMOTED_VIBE_MAIN = new Set(['Outdoors', 'Indoors', 'Social', 'Creative']);
const META_MODIFIER_CATEGORIES = new Set(
  CATEGORY_GROUPS.slice(1).flatMap(g => g.categories).filter(c => !PROMOTED_VIBE_MAIN.has(c))
);
const META_GROUP_TONES = { People: 'indigo', Level: 'teal', Cost: 'green', Vibe: 'gold' };

function orderSectionCategories(list, section) {
  const sorted = [...list].sort((a, b) => a.localeCompare(b));
  const front = [];
  if (section?.mainCategory && sorted.includes(section.mainCategory)) front.push(section.mainCategory);
  if (Array.isArray(section?.pinned)) {
    for (const tag of section.pinned) {
      if (sorted.includes(tag) && !front.includes(tag)) front.push(tag);
    }
  }
  if (!front.length) return sorted;
  const frontSet = new Set(front);
  return [...front, ...sorted.filter(c => !frontSet.has(c))];
}

export function buildCategoryPickerSections(matchedCategories, activeTone = '') {
  const matchedSet = matchedCategories instanceof Set ? matchedCategories : new Set(matchedCategories);
  const activityGroup = { ...CATEGORY_GROUPS[0], categories: [...CATEGORY_GROUPS[0].categories, ...ACTIVITY_DICTIONARY.map(entry => entry.name)] };
  const metaGroups = CATEGORY_GROUPS.slice(1);
  if (activeTone) {
    const meta = ACTIVITY_TONE_SECTIONS.find(s => s.tone === activeTone);
    if (!meta) return [];
    const seen = new Set();
    const categories = [];
    for (const group of [activityGroup, ...metaGroups]) {
      for (const category of group.categories) {
        if (!matchedSet.has(category) || seen.has(category)) continue;
        if (getCategoryFilterTones(category).includes(activeTone)) {
          seen.add(category);
          categories.push(category);
        }
      }
    }
    const ordered = orderSectionCategories(categories, meta);
    const mainCategory = meta.mainCategory || null;
    return ordered.length ? [{ key: activeTone, tone: activeTone, label: meta.label, mainCategory, categories: ordered }] : [];
  }
  const TONE_BUCKET_MAP = { orange: 'blue', magenta: 'blue' };
  const buckets = new Map(ACTIVITY_TONE_SECTIONS.map(s => [s.tone, []]));
  const seen = new Set();
  for (const category of [...activityGroup.categories, ...PROMOTED_VIBE_MAIN]) {
    if (!matchedSet.has(category) || seen.has(category)) continue;
    seen.add(category);
    const tone = getCategoryTone(category);
    const bucketTone = TONE_BUCKET_MAP[tone] || tone;
    const key = buckets.has(bucketTone) ? bucketTone : 'indigo';
    buckets.get(key).push(category);
  }
  const sections = [];
  for (const section of ACTIVITY_TONE_SECTIONS) {
    const bucket = buckets.get(section.tone);
    if (!bucket.length) continue;
    const ordered = orderSectionCategories(bucket, section);
    const mainCategory = section.mainCategory || null;
    sections.push({ key: section.tone, tone: section.tone, label: section.label, mainCategory, categories: ordered });
  }
  for (const group of metaGroups) {
    const categories = group.categories.filter(category => matchedSet.has(category) && !PROMOTED_VIBE_MAIN.has(category));
    if (!categories.length) continue;
    sections.push({ key: group.label.toLowerCase(), tone: META_GROUP_TONES[group.label] || 'indigo', label: group.label, mainCategory: null, categories });
  }
  return sections;
}

export function matchesActivityTone(activity, key) {
  if (!key) return true;
  return getActivityCategories(activity).some(c => getCategoryFilterTones(c).includes(key));
}

export function matchesActivityCategories(activity, selected = []) {
  const categories = new Set(getActivityCategories(activity).map(category => category.toLowerCase()));
  return [...selected].every(category => {
    const norm = normalizeCategoryTag(category);
    return norm ? categories.has(norm.toLowerCase()) : false;
  });
}

export function searchCategories(query = '', extraCategories = []) {
  const normalizedQuery = searchText(query);
  const terms = normalizedQuery.split(/\s+/).filter(Boolean);
  const seen = new Set();
  const pool = [];
  for (const category of DISCOVERY_CATEGORIES) {
    if (HIDDEN_CATEGORIES.has(category)) continue;
    const key = category.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    pool.push(category);
  }
  for (const raw of extraCategories) {
    const tag = normalizeCategoryTag(raw);
    if (!tag || HIDDEN_CATEGORIES.has(tag)) continue;
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    pool.push(tag);
  }
  const matches = pool.filter(category => {
    const key = category.toLowerCase();
    const canonical = PREDEFINED_MAP.get(key) || category;
    const text = searchText([category, ...(ALIASES[canonical] || []), ...(EXTENDED_ALIASES.get(key) || []), ...(DICTIONARY_MAP.get(key)?.aliases || [])].join(' '));
    return terms.every(term => text.includes(term));
  });
  if (!normalizedQuery) return matches;
  // Exact names lead substring/alias matches, without changing browse order.
  return matches.sort((a, b) => Number(searchText(b) === normalizedQuery) - Number(searchText(a) === normalizedQuery));
}

export function matchesActivitySearch(activity, rawQuery = '') {
  const q = normalizeSearchText(rawQuery);
  if (!q) return true;
  const cats = getActivityCategories(activity);
  const haystack = normalizeSearchText([
    activity?.title,
    activity?.description,
    activity?.meeting_spot,
    activity?.venue_tag,
    activity?.venue_tag ? `@${activity.venue_tag}` : '',
    activity?.city,
    activity?.category,
    ...cats,
  ].filter(Boolean).join(' '));
  const terms = q.split(' ').filter(Boolean);
  if (terms.every(term => haystack.includes(term))) return true;
  const catSet = new Set(cats.map(c => c.toLowerCase()));
  if (searchCategories(q).some(c => catSet.has(c.toLowerCase()))) return true;
  return terms.every(term => haystack.includes(term) || searchCategories(term).some(c => catSet.has(c.toLowerCase())));
}
