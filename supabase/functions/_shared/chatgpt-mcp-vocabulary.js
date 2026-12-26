// Wanna Join? vocabulary for ChatGPT searches only.
// You can edit the words in quotes below. This does not rename app categories.
//
// Left side: an existing Wanna Join? category, spelled exactly as in the app.
// Right side: alternative words/phrases people might use for that category.
// Keep quotes around every phrase and commas between phrases/rows.
// Matching ignores capitalization and accents; phrases match as a whole.
//
// Example: add 'walking partner' inside the Walk list.
// After editing: run npm test, then redeploy ONLY chatgpt-mcp.
// Local edits do not change the deployed ChatGPT connection automatically.

export const MCP_SEARCH_ALIASES = {
  // 1. Loneliness, boredom, social & connection
  Companion: [
    'lonely', 'feeling lonely', 'i feel lonely', 'alone', 'alone tonight', 'all alone',
    'bored', 'so bored', 'bored tonight', 'need company', 'want company', 'company',
    'someone to hang out with', 'companion for an hour', 'no one to go with', 'need a friend',
    'want a friend', 'miss human contact', 'looking for company', 'go together',
    'ensom', 'føler meg ensom', 'alene', 'alene i kveld', 'kjeder meg', 'trenger selskap', 'selskap',
    'ingen å gå med', 'vil ha selskap', 'ensam', 'känner mig ensam', 'uttråkad', 'behöver sällskap', 'sällskap',
  ],
  Social: [
    'hang out', 'hangout', 'meet people', 'meet new people', 'socialize', 'socialise',
    'something to do', 'things to do', 'things to do tonight', 'plans tonight', 'weekend plans',
    'what to do tonight', 'get out of the house', 'go out and meet people', 'meet strangers',
    'møte folk', 'treffe folk', 'noe å gjøre', 'finne på noe', 'bli kjent med folk', 'komme meg ut',
    'träffa folk', 'något att göra', 'hitta på något', 'lära känna folk', 'komma ut',
  ],
  'Hanging out': [
    'chill together', 'just hang out', 'casual hangout', 'grab a spot', 'sit in the park',
    'low key hangout', 'no pressure hangout', 'henge', 'henge sammen', 'slappe av sammen', 'chille',
    'hänga', 'ta det lugnt ihop',
  ],
  'New in town': [
    'new here', 'just moved', 'new city', 'moved here recently', 'make friends', 'meet friends',
    'find friends', 'expat', 'international meetup', 'newcomer', 'dont know anyone', 'no friends here',
    'ny i byen', 'nettopp flyttet', 'få venner', 'bli kjent', 'kjenner ingen her',
    'ny i stan', 'nyinflyttad', 'skaffa vänner', 'känner ingen här',
  ],
  Talking: [
    'just talk', 'someone to talk to', 'chat in person', 'good conversation', 'have a chat',
    'talk with someone', 'need to talk', 'meet and talk', 'snakke', 'prate', 'ta en prat',
    'noen å snakke med', 'slå av en prat', 'prata', 'någon att prata med', 'snacka', 'tjöta',
  ],
  'Deep talks': [
    'meaningful conversation', 'life talk', 'philosophy chat', 'deep conversation', 'real talk',
    'heart to heart', 'dype samtaler', 'filosofi', 'meningsfull samtale', 'djupa samtal', 'livsfrågor',
  ],
  'Phone Call': [
    'voice call', 'call someone', 'quick call', 'talk on the phone', 'phone chat', 'friendly call',
    'ringes', 'telefonsamtale', 'prate på telefon', 'ringa', 'telefonsamtal', 'prata i telefon',
  ],
  'Language exchange': [
    'practice norwegian', 'practice english', 'practice swedish', 'language cafe', 'speak languages',
    'conversation practice', 'språkkafé', 'språkkafe', 'øve på norsk', 'språkutveksling', 'språkcafé', 'öva svenska',
  ],
  Networking: [
    'meet founders', 'professional meetup', 'career chat', 'build network', 'tech meetup',
    'nettverksbygging', 'møte bransjefolk', 'gründerkaffe', 'nätverka', 'nätverksträff',
  ],
  'Explore the city': [
    'explore town', 'city walk', 'sightseeing', 'tourist in my city', 'check out neighborhoods',
    'utforske byen', 'bytur', 'rusle i byen', 'oppdage byen', 'utforska stan', 'stadsvandring',
  ],
  Shopping: [
    'shopping buddy', 'go shopping', 'mall trip', 'window shopping', 'handle sammen',
    'gå i butikker', 'shoppingtur', 'shoppa ihop', 'gå på stan',
  ],
  Thrifting: [
    'second hand', 'vintage shopping', 'thrift store', 'thrift crawl', 'gjenbruk',
    'bruktbutikk', 'fretex', 'vintagebutikk', 'secondhand', 'loppis', 'myrorna',
  ],
  'Flea market': [
    'loppemarked', 'weekend market', 'vintage market', 'swap meet', 'loppmarknad', 'loppis',
  ],
  'Vinyl / Record shop': [
    'record store', 'crate digging', 'vinyl records', 'lp shop', 'platebutikk', 'vinylbutik', 'skivbutik',
  ],
  'Car meet': [
    'cars and coffee', 'car enthusiasts', 'cruise night', 'biltreff', 'bilentusiast', 'bilträff',
  ],

  // 2. Nightlife, music events & fun outings
  Party: [
    'going out', 'night out', 'party tonight', 'find a party', 'weekend party', 'lets party',
    'fest', 'ut på byen', 'utekveld', 'party i kveld', 'gå ut', 'fest i kväll', 'utekväll',
  ],
  'House party': [
    'home party', 'apartment party', 'flat party', 'hjemmefest', 'kollektivfest', 'hemmafest',
  ],
  Pregame: [
    'pre drinks', 'pre-drinks', 'warm up drinks', 'vorspiel', 'vors', 'förfest', 'forfest',
  ],
  Afterparty: [
    'after party', 'late night hangout', 'continue the night', 'nachspiel', 'nach', 'efterfest',
  ],
  Rave: [
    'techno', 'electronic music', 'club night', 'warehouse party', 'rave night', 'edm',
    'hard techno', 'underground party', 'technokveld', 'rave i kveld', 'technoklubb',
  ],
  Clubbing: [
    'nightclub', 'go clubbing', 'dance floor', 'club buddy', 'nattklubb', 'utested', 'klubb', 'dansa ute',
  ],
  Festival: [
    'music festival', 'festival buddy', 'summer festival', 'go to a festival', 'festivalvenn', 'festivalvän',
  ],
  'DJ set': [
    'dj night', 'listen to a dj', 'vinyl dj', 'house music', 'dj kveld', 'dj-sett', 'klubbkväll',
  ],
  'Rooftop hangout': [
    'rooftop drinks', 'rooftop bar', 'terrace hangout', 'takterrasse', 'takbar', 'takterrass',
  ],
  Concert: [
    'live show', 'gig buddy', 'someone to go to a concert with', 'concert buddy', 'live gig',
    'konsert', 'konsertkompis', 'dra på konsert', 'gå på konsert', 'konsertvän',
  ],
  'Live music': [
    'live band', 'acoustic night', 'jazz night', 'live jazz', 'livemusikk', 'liveband', 'livemusik',
  ],
  Karaoke: [
    'sing karaoke', 'karaoke night', 'karaoke room', 'karaokebar', 'karaokekveld', 'karaokekväll',
  ],
  'Open mic': [
    'open stage', 'comedy open mic', 'music open mic', 'åpen mikrofon', 'öppen scen',
  ],
  'Stand-up comedy': [
    'comedy night', 'comedy club', 'standup', 'stand up', 'laugh together', 'humorkveld', 'ståopp', 'standupkväll',
  ],
  Quiz: [
    'trivia night', 'quiz team', 'join a quiz', 'need a quiz partner', 'quizkveld', 'quizlag', 'frågesport',
  ],
  'Pub quiz': [
    'pub trivia', 'bar quiz', 'quiz night', 'quiz på pub', 'pubquiz', 'barquiz',
  ],
  'Mini golf': [
    'minigolf', 'putt putt', 'adventure golf', 'crazy golf', 'bangolf', 'minigolfkveld',
  ],
  'Laser tag': [
    'lasertag', 'laserdome', 'megazone', 'laser game', 'lasergame',
  ],
  Lottery: [
    'lotto', 'raffle', 'draw', 'lottery tickets', 'loddtrekning', 'lotteri', 'skrapelodd', 'skraplott',
  ],

  // 3. Outdoors & Nordic nature
  Outdoors: [
    'get outside', 'go outside', 'fresh air', 'outdoor activity', 'outdoor hangout',
    'friluftsliv', 'ut i frisk luft', 'utendørs', 'komme meg ut', 'utomhus', 'frisk luft',
  ],
  Walk: [
    'walking buddy', 'walk buddy', 'go for a walk', 'stroll', 'evening walk', 'morning walk',
    'lunch walk', 'sunday walk', 'quick walk', 'walk and talk', 'gå tur', 'turkompis',
    'ta en tur', 'kveldstur', 'søndagstur', 'promenad', 'gå en runda', 'kvällspromenad',
  ],
  Hiking: [
    'hiking buddy', 'trail hike', 'mountain hike', 'day hike', 'forest walk', 'nature hike',
    'fjelltur', 'skogstur', 'tur i marka', 'topptur', 'nordmarka', 'vandra', 'vandring', 'skogspromenad',
  ],
  Nature: [
    'nature walk', 'fresh air', 'park hangout', 'woods', 'forest', 'ut i naturen',
    'friluft', 'natur', 'ute i naturen', 'skogen',
  ],
  Beach: [
    'beach day', 'swimming spot', 'sunbathing', 'hang at the beach', 'strand', 'badeplass',
    'stranda', 'bada', 'sola', 'strandhäng',
  ],
  Sauna: [
    'badstue', 'bastu', 'fjord sauna', 'steam room', 'floating sauna', 'fellesbadstue',
    'oslo badstue', 'badstue og bad', 'bastubad',
  ],
  'Ice bath': [
    'cold plunge', 'winter swim', 'cold dip', 'cold water', 'isbading', 'isbad', 'vinterbading',
    'vinterbad', 'kallbad', 'dipp',
  ],
  Bonfire: [
    'campfire', 'fire pit', 'fire in the woods', 'bål', 'båltur', 'bålkos', 'grillbål', 'lägereld', 'grilla korv',
  ],
  Hammock: [
    'hammock hang', 'sleep in hammock', 'hengekøye', 'hengekøyetur', 'hängmatta',
  ],
  Fishing: [
    'go fishing', 'fishing trip', 'angle', 'fisketur', 'fiske', 'fiska', 'spinnfiske',
  ],
  'Ice fishing': [
    'winter fishing', 'isfiske', 'pilking', 'pimpla', 'isfiske på vannet',
  ],
  Camping: [
    'camp overnight', 'tent trip', 'wild camping', 'telttur', 'campingtur', 'tälta', 'sova ute',
  ],
  'Cabin trip': [
    'hyttetur', 'hytte', 'weekend cabin', 'mountain cabin', 'stugresa', 'stuga', 'hyttekos',
  ],
  'Day trip': [
    'day excursion', 'get out of town', 'half day trip', 'dagstur', 'utflukt', 'utflykt',
  ],
  'Road trip': [
    'scenic drive', 'day drive', 'weekend drive', 'roadtrip', 'biltur', 'köra bil', 'bilutflykt',
  ],
  'Boat trip': [
    'boat ride', 'ferry ride', 'island ferry', 'båttur', 'skjærgårdstur', 'båtutflykt', 'skärgård',
  ],
  'Island hopping': [
    'visit islands', 'fjord islands', 'øyhopping', 'hovedøya', 'gresholmen', 'båtluffa', 'öhoppa',
  ],
  Sailing: [
    'sail', 'sailboat', 'crew on boat', 'seiling', 'seiltur', 'seilbåt', 'segling', 'segla',
  ],
  'Sunset watching': [
    'watch the sunset', 'sunset viewpoint', 'golden hour', 'solnedgang', 'se solnedgang', 'solnedgång',
  ],
  'Sunrise watching': [
    'watch the sunrise', 'early sunrise', 'dawn hike', 'soloppgang', 'soluppgång',
  ],
  Stargazing: [
    'watch stars', 'meteor shower', 'night sky', 'stjernekikking', 'stjernehimmel', 'stjärnskådning',
  ],
  'Northern lights': [
    'aurora', 'aurora borealis', 'chase northern lights', 'nordlys', 'nordlysjakt', 'norrsken',
  ],
  Gardening: [
    'community garden', 'urban gardening', 'planting', 'hagearbeid', 'dyrking', 'trädgård', 'odling',
  ],
  Foraging: [
    'wild food', 'forage', 'sanke', 'sanking', 'villvekster', 'plocka vilt',
  ],
  'Berry picking': [
    'pick berries', 'blueberries', 'cloudberries', 'bærtur', 'blåbærtur', 'plukke bær', 'bärplockning', 'plocka blåbär',
  ],
  'Mushroom picking': [
    'pick mushrooms', 'chanterelles', 'sopptur', 'plukke sopp', 'kantareller', 'svampplockning', 'plocka svamp',
  ],
  Sledding: [
    'toboggan', 'sled hill', 'aking', 'korketrekkeren', 'kjelke', 'pulka', 'åkning',
  ],
  Geocaching: [
    'treasure hunt', 'gps hunt', 'cache hunt', 'skattejakt', 'skattjakt',
  ],
  'Metal detecting': [
    'metal detector', 'beach detecting', 'metallsøker', 'metallsökare',
  ],
  'Kite flying': [
    'fly a kite', 'kite in the park', 'drageflyging', 'flyga drake',
  ],
  'Urban exploring': [
    'urbex', 'hidden places', 'city adventure', 'urban utforskning', 'urbexing',
  ],
  'Motorcycle ride': [
    'motorbike', 'mc ride', 'ride together', 'mc-tur', 'motorsykkeltur', 'motorcykeltur',
  ],
  'Botanical garden': [
    'botanical park', 'arboretum', 'botanisk hage', 'tøyen botaniske', 'botaniska trädgården',
  ],

  // 4. Physical activity & sports
  'Physical activity': [
    'get active', 'move body', 'active hangout', 'be active', 'fysisk aktivitet', 'røre på seg', 'röra på sig',
  ],
  Sport: [
    'play sports', 'sports buddy', 'pickup game', 'spille sport', 'idrett', 'spela sport',
  ],
  Workout: [
    'workout buddy', 'training partner', 'exercise together', 'fitness buddy', 'outdoor workout',
    'trene', 'treningskompis', 'treningsøkt', 'träna', 'träningskompis', 'träningspass',
  ],
  Gym: [
    'gym buddy', 'gym partner', 'lift weights', 'strength training', 'hit the gym',
    'treningssenter', 'styrketrening', 'sats', 'evo', 'gymma', 'styrketräning',
  ],
  Running: [
    'running buddy', 'jog together', '5k run', '10k run', 'easy run', 'morning run',
    'løpe', 'løpetur', 'jogge', 'joggetur', 'løpegruppe', 'springa', 'löpning', 'jogga',
  ],
  'Trail running': [
    'trail run', 'forest run', 'stiløping', 'terrengløping', 'trailrunning', 'traillöpning',
  ],
  Movement: [
    'stretch and move', 'mobility session', 'bevegelse', 'mobilitet', 'rörlighet',
  ],
  Cycling: [
    'bike ride', 'cycling buddy', 'road bike', 'gravel ride', 'sykle', 'sykkeltur', 'landevei', 'cykla', 'cykeltur',
  ],
  Swimming: [
    'lap swim', 'pool swim', 'swimming pool', 'svømme', 'svømming', 'svømmehall', 'simma', 'simhall',
  ],
  'Wild swimming': [
    'open water swim', 'lake swim', 'sea swim', 'fjord dip', 'bade i sjøen', 'sjøbad', 'friluftsbading', 'sjöbad', 'havsbad',
  ],
  Snorkeling: ['snorkel', 'snorkle', 'snorkling', 'fridykk'],
  'Scuba diving': ['dive buddy', 'scuba', 'dykke', 'dykking', 'dyka', 'dykning'],
  Kayaking: ['kayak', 'sea kayak', 'kajakk', 'kajakktur', 'kajak', 'paddla kajak'],
  Canoeing: ['canoe', 'kano', 'kanotur', 'kanot', 'paddla kanot'],
  Paddleboarding: ['sup', 'stand up paddle', 'paddle board', 'sup-brett', 'padle sup', 'paddla sup'],
  Rowing: ['row boat', 'rowing club', 'roing', 'rotur', 'rodd', 'ro'],
  Rafting: ['white water', 'river rafting', 'elverafting', 'forsränning'],
  Surfing: ['surf', 'surf trip', 'bølgesurf', 'surfa', 'surftur'],
  Kitesurfing: ['kite surf', 'kiting', 'kitesurf', 'kitesurfa'],
  Yoga: ['yoga class', 'outdoor yoga', 'morning yoga', 'vinyasa', 'yogatime', 'yogapass'],
  Stretching: ['mobility', 'stretch session', 'tøye', 'utstrekking', 'stretcha'],
  Pilates: ['mat pilates', 'reformer pilates', 'pilates class', 'pilatestrening'],
  Dancing: ['dance', 'dance class', 'go dancing', 'danse', 'dansetime', 'dansa', 'dans'],
  Zumba: ['dance fitness', 'zumba class', 'zumbatime'],
  'Salsa / Bachata': ['salsa', 'bachata', 'latin dance', 'social dancing', 'salsakveld', 'bachatakväll'],
  'Swing dancing': ['lindy hop', 'swing dance', 'folkeswing', 'bugg'],
  Ballet: ['ballet class', 'adult ballet', 'ballett', 'balett'],
  Gymnastics: ['tumbling', 'handstand', 'turn', 'gymnastikk', 'gymnastik'],
  Tennis: ['tennis partner', 'tennis match', 'play tennis', 'spille tennis', 'spela tennis', 'tenniskamp'],
  Padel: ['padel partner', 'padel match', 'play padel', 'need a fourth for padel', 'spille padel', 'spela padel'],
  Badminton: ['play badminton', 'badminton partner', 'badminton match', 'spille badminton', 'spela badminton'],
  'Table tennis': ['ping pong', 'pingpong', 'bordtennis', 'spille bordtennis', 'spela pingis', 'pingis'],
  Pickleball: ['play pickleball', 'pickleball partner', 'spille pickleball'],
  Squash: ['play squash', 'squash partner', 'squash match', 'spille squash', 'spela squash'],
  Football: ['soccer', 'kickabout', '5 a side', 'pickup soccer', 'fotball', 'løkkefotball', 'fotboll', 'spela fotboll'],
  Basketball: ['pickup basketball', 'shoot hoops', '3x3 basketball', 'basket', 'spille basket', 'spela basket'],
  Volleyball: ['beach volleyball', 'indoor volleyball', 'sandvolleyball', 'spille volleyball', 'volleyboll'],
  Handball: ['play handball', 'håndball', 'handboll'],
  Rugby: ['touch rugby', 'rugby training', 'spille rugby'],
  Floorball: ['innebandy', 'play floorball', 'spille innebandy', 'spela innebandy'],
  'Ice hockey': ['hockey', 'pond hockey', 'ishockey', 'spille hockey', 'spela hockey'],
  Climbing: ['climbing partner', 'belay partner', 'top rope', 'lead climb', 'klatre', 'klatring', 'klättra'],
  Bouldering: ['boulder', 'bouldering buddy', 'buldre', 'buldring', 'buldrehall', 'bouldra'],
  Skating: ['skate session', 'roller skate', 'rulle', 'skating'],
  'Ice skating': ['skating rink', 'skøyter', 'gå på skøyter', 'spikersuppa', 'skridskor', 'åka skridskor'],
  Rollerblading: ['inline skating', 'blades', 'rulleskøyter', 'inlines'],
  Skateboarding: ['skatepark', 'skateboard', 'skate', 'rullebrett'],
  Skiing: ['ski buddy', 'slalom', 'alpine ski', 'downhill ski', 'stå på ski', 'alpin', 'skidåkning'],
  Snowboarding: ['snowboard', 'snowboard buddy', 'brett', 'stå på snowboard', 'åka snowboard'],
  'Cross-country skiing': ['langrenn', 'nordic ski', 'skitur', 'langrennstur', 'längdskidor', 'åka längd'],
  Snowshoeing: ['snowshoes', 'winter hike', 'truger', 'trugetur', 'snöskor'],
  Boxing: ['box', 'sparring', 'bag work', 'boksing', 'boksetrening', 'boxning'],
  Kickboxing: ['muay thai', 'thai boxing', 'kickboksing', 'kickboxning'],
  'Martial arts': ['karate', 'taekwondo', 'judo', 'mma', 'kampsport'],
  'Jiu-jitsu': ['bjj', 'brazilian jiu jitsu', 'grappling', 'rolling'],
  Wrestling: ['wrestle', 'bryting', 'brottning'],
  Golf: ['play golf', 'golf round', 'driving range', '9 holes', 'spille golf', 'spela golf', 'golfrunde'],
  'Disc golf': ['frisbeegolf', 'discgolf', 'frolf', 'spille frisbeegolf', 'spela discgolf'],
  Frisbee: ['ultimate frisbee', 'throw frisbee', 'kaste frisbee', 'kasta frisbee'],
  Orienteering: ['orientering', 'map run', 'kompass', 'orientera'],
  CrossFit: ['crossfit wod', 'wod', 'functional fitness', 'crossfit-økt'],
  Calisthenics: ['bodyweight workout', 'street workout', 'pullups', 'egenvektstrening', 'gatugym'],
  Parkour: ['freerunning', 'traceur', 'parkourjam'],
  'Jump rope': ['skipping rope', 'hoppetau', 'hopprep'],
  Powerlifting: ['squat bench deadlift', 'styrkeløft', 'styrkelyft'],
  Weightlifting: ['olympic lifting', 'snatch clean jerk', 'vektløfting', 'tyngdlyftning'],
  Spinning: ['indoor cycling', 'spin class', 'spinningtime', 'spinningpass'],
  Archery: ['bow and arrow', 'bueskyting', 'bågskytte'],
  Fencing: ['sword fencing', 'fekting', 'fäktning'],

  // 5. Food & drink
  'Drink / Coffee': [
    'coffee buddy', 'grab a coffee', 'cafe hangout', 'go for coffee', 'coffee chat',
    'fika', 'kaffe', 'ta en kaffe', 'kaffekopp', 'kafé', 'kaffedate', 'kafetur',
  ],
  'Coffee walk': ['walk and coffee', 'takeaway coffee walk', 'kaffetur', 'tur med kaffe', 'kaffepromenad'],
  Tea: ['tea time', 'afternoon tea', 'drink tea', 'te', 'ta en te', 'tetid'],
  Matcha: ['matcha latte', 'matcha date', 'kaffe og matcha', 'matchastund'],
  'Bubble tea': ['boba', 'boba tea', 'milk tea', 'bobate'],
  Smoothies: ['smoothie bowl', 'juice bar', 'ta en smoothie'],
  'Hot chocolate': ['hot cocoa', 'warm drink', 'kakao', 'varm sjokolade', 'varm choklad'],
  Food: [
    'eat together', 'grab food', 'meal buddy', 'someone to eat with', 'try a restaurant',
    'spise sammen', 'ta en matbit', 'spise ute', 'äta tillsammans', 'äta ute',
  ],
  Breakfast: ['breakfast club', 'early breakfast', 'frokost', 'spise frokost', 'frukost', 'äta frukost'],
  Brunch: ['sunday brunch', 'brunch buddy', 'brunsj', 'søndagsbrunsj', 'söndagsbrunch'],
  Lunch: ['lunch buddy', 'grab lunch', 'lunch break', 'lunsj', 'ta lunsj', 'spise lunsj', 'luncha', 'ta lunch'],
  Dinner: ['dinner buddy', 'grab dinner', 'dinner out', 'middag', 'spise middag', 'middagsvenn', 'äta middag'],
  Cooking: ['cook together', 'cooking night', 'make dinner together', 'lage mat sammen', 'matlaging', 'laga mat ihop'],
  Baking: ['bake together', 'bake bread', 'cinnamon buns', 'bake sammen', 'baking', 'baka', 'baka bullar'],
  Picnic: ['park picnic', 'blanket in the park', 'piknik', 'piknikk', 'picknick'],
  Barbecue: ['bbq', 'grill night', 'park grill', 'grilling', 'grilla', 'grillkveld', 'grillkväll'],
  Potluck: ['shared dinner', 'bring a dish', 'spleiselag', 'fellesmiddag', 'knytkalas'],
  Bakery: ['pastry run', 'cinnamon roll', 'bakeri', 'boller', 'bageri', 'kanelbulle'],
  Waffles: ['waffle hangout', 'vafler', 'vaffel', 'vaffelkveld', 'våfflor'],
  'Ice cream': ['gelato', 'grab ice cream', 'soft serve', 'is', 'ta en is', 'softis', 'glass', 'äta glass'],
  Dessert: ['sweet tooth', 'cake and coffee', 'kake', 'kake og kaffe', 'fika och kaka', 'efterrätt'],
  'Street food': ['food hall', 'mathall', 'streetfood', 'mathallen', 'gatumat'],
  'Food truck': ['food trucks', 'street tacos truck', 'matvogn', 'foodtruck'],
  'Farmers market': ['local market', 'bondens marked', 'torghandel', 'marknad'],
  Pizza: ['pizza night', 'grab pizza', 'slice', 'spise pizza', 'pizzakveld', 'pizzakväll'],
  Sushi: ['sushi night', 'grab sushi', 'spise sushi', 'sushikveld', 'sushikväll'],
  Tacos: ['taco night', 'fredagstaco', 'taco tuesday', 'tacokveld', 'tacokväll'],
  Ramen: ['ramen bowl', 'noodle soup', 'spise ramen', 'äta ramen'],
  Tapas: ['small plates', 'shared plates', 'tapaskveld', 'tapaskväll'],
  Burger: ['grab a burger', 'burger night', 'spise burger', 'hamburgare', 'burgerkveld'],
  Pasta: ['pasta night', 'italian food', 'spise pasta', 'pastakveld', 'pastakväll'],
  Dumplings: ['dim sum', 'gyoza', 'spise dumplings', 'äta dumplings'],
  Kebab: ['late night kebab', 'shawarma', 'döner', 'ta en kebab', 'rullekebab'],
  'Cheese tasting': ['cheese and wine', 'ostekveld', 'ost og kjeks', 'ostprovning'],
  'Pub / Bar': [
    'grab a beer', 'after work', 'drinks tonight', 'pint', 'go to a bar', 'dive bar',
    'ta en øl', 'lønningspils', 'utepils', 'pils', 'gå på pub', 'ta en öl', 'afterwork', 'aw',
  ],
  'Wine tasting': ['wine bar', 'natural wine', 'drink wine', 'vinsmaking', 'vinglass', 'vinprovning', 'vinbar'],
  'Craft beer': ['brewery', 'ipa', 'beer tasting', 'håndverksøl', 'mikrobryggeri', 'ølsmaking', 'hantverksöl', 'ölprovning'],
  Cocktails: ['cocktail bar', 'fancy drinks', 'cocktails tonight', 'cocktailbar', 'drinker', 'drinkar'],
  Mocktails: ['non alcoholic drinks', 'zero proof', 'alkoholfri', 'alkoholfri drink', 'mocktailbar'],

  // 6. Indoors, games, study & chill
  Indoors: ['stay inside', 'rainy day plan', 'indoor activity', 'innendørs', 'regnværsdag', 'inomhus', 'regndag'],
  'Board games': [
    'game night', 'tabletop games', 'boardgame cafe', 'brettspill', 'spillkveld',
    'brettspillkveld', 'brädspel', 'spela spel', 'spelkväll',
  ],
  'Card games': ['play cards', 'uno', 'bridge', 'kortspill', 'spille kort', 'kortspel', 'spela kort'],
  'Catan / Strategy games': ['catan', 'settlers', 'ticket to ride', 'carcassonne', 'eurogame', 'strategispill', 'strategispel'],
  Chess: ['play chess', 'chess partner', 'chess club', 'sjakk', 'spille sjakk', 'schack', 'spela schack'],
  Backgammon: ['play backgammon', 'spille backgammon', 'spela backgammon'],
  Mahjong: ['play mahjong', 'mahjong night', 'spille mahjong'],
  Poker: ['poker night', 'texas holdem', 'friendly poker', 'pokerkveld', 'pokerkväll'],
  Bingo: ['bingo night', 'bingokveld', 'spille bingo', 'spela bingo'],
  'Dungeons & Dragons': ['dnd', 'd&d', 'tabletop rpg', 'roleplay', 'rollespill', 'rollspel'],
  Puzzles: ['jigsaw puzzle', 'do a puzzle', 'puslespill', 'pusle', 'pussel', 'lägga pussel'],
  Lego: ['build lego', 'lego night', 'bygge lego', 'bygga lego'],
  'Video games': ['gaming buddy', 'co-op gaming', 'playstation', 'xbox', 'pc games', 'spille sammen', 'tv-spill', 'spela ihop', 'tv-spel'],
  'VR gaming': ['virtual reality', 'vr arcade', 'vr-spill', 'vr-spel'],
  'LAN party': ['lan night', 'pc party', 'gaming weekend', 'lan-party', 'spelhelg'],
  Arcade: ['retro games', 'pinball', 'arcade bar', 'arkade', 'flipper', 'arkadhall'],
  'Escape room': ['escape game', 'puzzle room', 'rømningsrom', 'escaperoom'],
  Bowling: ['go bowling', 'bowling night', 'bowle', 'bowlingkveld', 'bowlingkväll'],
  'Billiards / Pool': ['play pool', 'snooker', '8 ball', 'biljard', 'spille biljard', 'spela biljard'],
  Darts: ['play darts', 'dart board', 'dartkveld', 'spille dart', 'kasta pil'],
  Movies: ['movie night', 'cinema buddy', 'go to the cinema', 'watch a film', 'kino', 'filmkveld', 'gå på bio', 'filmkväll'],
  'Movie marathon': ['binge movies', 'film marathon', 'trilogy night', 'filmmaraton'],
  Anime: ['watch anime', 'anime club', 'anime night', 'animekveld', 'animekväll'],
  'Comics / Manga': ['read comics', 'manga club', 'comic shop', 'tegneserier', 'serietidningar'],
  Reading: ['read together', 'reading buddy', 'book hangout', 'lese sammen', 'lesing', 'läsa ihop'],
  'Silent reading': ['silent book club', 'quiet reading', 'stillelesing', 'tyst läsning'],
  'Book club': ['books discussion', 'book swap', 'lesesirkel', 'bokklubb', 'bokcirkel'],
  Study: ['study buddy', 'study session', 'library study', 'exam prep', 'lesesal', 'studere sammen', 'eksamenslesing', 'plugga ihop'],
  'Work together': ['coworking', 'co-working', 'body double', 'laptop cafe', 'jobbe sammen', 'hjemmekontor sammen', 'jobba ihop'],
  'Coding / Tech': ['hackathon', 'pair programming', 'build apps', 'side project', 'koding', 'programmering', 'koda ihop'],
  Museum: ['visit museum', 'history museum', 'art museum', 'gå på museum', 'munch', 'nasjonalmuseet', 'gå på museet'],
  Theater: ['go to the theater', 'stage play', 'musical', 'teater', 'forestilling', 'gå på teater'],
  Meditation: ['mindfulness', 'guided meditation', 'stillness', 'meditasjon', 'mindfulnesskveld', 'meditera'],
  'Spa / Wellness': ['spa day', 'wellness day', 'hot tub', 'massage', 'velvære', 'spadag', 'spakväll'],
  Breathwork: ['breathing session', 'wim hof', 'pusteteknikk', 'pusteøvelser', 'andningsövningar'],

  // 7. Creative & crafts
  Creative: ['creative hobby', 'make something', 'creative hangout', 'be creative', 'kreativ', 'kreativ hobby', 'skapa', 'skapa ihop'],
  Art: ['make art', 'art hangout', 'art session', 'kunst', 'kunstkveld', 'konst', 'konstkväll'],
  'Art gallery': ['gallery visit', 'exhibition', 'art opening', 'kunstgalleri', 'utstilling', 'vernissage', 'konstgalleri'],
  Drawing: ['draw together', 'life drawing', 'doodle', 'tegne', 'tegning', 'rita ihop', 'teckna'],
  Sketching: ['urban sketching', 'sketchbook walk', 'skissere', 'skisse', 'skissa'],
  Painting: ['paint together', 'watercolor', 'acrylics', 'sip and paint', 'male', 'maling', 'malekveld', 'måla', 'akvarell'],
  Pottery: ['ceramics', 'clay workshop', 'wheel throwing', 'keramikk', 'keramikkurs', 'keramik', 'dreja'],
  'Knitting / Crafts': ['craft night', 'knit together', 'diy crafts', 'strikke', 'strikkekafé', 'strikkekveld', 'handarbeid', 'sticka', 'stickcafé'],
  Crochet: ['crochet club', 'yarn hangout', 'hekle', 'heklekveld', 'virka'],
  Embroidery: ['stitching', 'cross stitch', 'broderi', 'brodere', 'brodera'],
  Sewing: ['sewing circle', 'mending clothes', 'sykveld', 'sysirkel', 'sy ihop', 'lappa kläder'],
  Woodworking: ['carpentry', 'woodshop', 'carving', 'snekring', 'sløyd', 'trearbeid', 'snickra', 'slöjd'],
  Origami: ['paper folding', 'papirbretting', 'vika origami'],
  Calligraphy: ['hand lettering', 'brush pen', 'kalligrafi', 'skjønnskrift'],
  '3D printing': ['3d printer', 'maker space', 'fablab', '3d-print', '3d-skrivare'],
  Writing: ['writing group', 'write together', 'creative writing', 'skrive', 'skrivgruppe', 'skriva', 'skrivträff'],
  Journaling: ['bullet journal', 'journal night', 'dagbok', 'skriva dagbok'],
  Poetry: ['spoken word', 'poetry slam', 'poems', 'poesi', 'lyrikk', 'diktkveld', 'poesikväll'],
  Brainstorming: ['idea session', 'creative workshop', 'brainstorm', 'idémyldring', 'spåna idéer'],
  Music: ['listen to music', 'music hangout', 'share playlists', 'musikk', 'lytte til musikk', 'musik'],
  Singing: ['sing together', 'vocal session', 'synge', 'sang', 'sjunga'],
  'Jam session': ['play music', 'jam together', 'acoustic jam', 'bring instruments', 'spille sammen', 'jamme', 'jamma'],
  Choir: ['sing in a choir', 'vocal group', 'kor', 'syng i kor', 'kör', 'sjunga i kör'],
  'Music production': ['make beats', 'ableton', 'synth session', 'musikkproduksjon', 'lage beats', 'musikproduktion'],
  Podcasting: ['record podcast', 'podcast chat', 'podkast', 'spela in podd'],
  Photography: ['photo walk', 'take photos', 'camera walk', 'fototur', 'fotografering', 'fotopromenad'],
  'Street photography': ['street photo', 'urban photography', 'gatefoto', 'gatufoto'],
  Filmmaking: ['shoot video', 'short film', 'video editing', 'filmskaping', 'lage kortfilm', 'filmskapande'],
  Improv: ['improvisation', 'improv comedy', 'theater games', 'impro', 'improteater'],

  // 8. Animals & pets
  'Animals / Pets': ['pet hangout', 'meet pets', 'animal lovers', 'dyr', 'kjæledyr', 'husdjur', 'djurvänner'],
  'Dog walk': ['walk my dog', 'dog walking buddy', 'walk dogs together', 'lufte hunden', 'hundetur', 'hundpromenad'],
  'Dog park': ['dog run', 'off leash park', 'hundepark', 'hundehage', 'hundgård'],
  'Dog meetup': ['puppy playdate', 'dog playdate', 'hundetreff', 'valpetreff', 'hundträff'],
  'Dog training': ['obedience training', 'puppy training', 'hundetrening', 'lydighet', 'hundträning'],
  'Pet sitting': ['watch my dog', 'dog sitter', 'cat sitter', 'need someone to watch my dog', 'hundepass', 'kattepass', 'djurpassning', 'hundvakt'],
  'Cat care': ['feed my cat', 'cat sitting', 'kattepass', 'kattpassning', 'kattvakt'],
  'Cat cafe': ['pet cats', 'coffee with cats', 'kattekafé', 'kattekafe', 'kattcafé'],
  'Horseback riding': ['ride horses', 'horse riding', 'trail ride', 'ridning', 'hestetur', 'ri', 'rida', 'ridtur'],
  'Horse care': ['stable help', 'grooming horses', 'hestestell', 'stall', 'hästskötsel'],
  'Barn chores': ['mucking stalls', 'farm chores', 'fjøs', 'stallarbeid', 'stalljobb'],
  Birdwatching: ['birding', 'spot birds', 'fugletitting', 'fuglesafari', 'fågelskådning'],
  'Farm visit': ['visit a farm', 'petting farm', 'gårdsbesøk', 'besøksgård', 'bondgård'],
  'Shelter volunteering': ['animal shelter', 'walk shelter dogs', 'dyrebeskyttelsen', 'dyrehjem', 'djurhem'],
  'Aquarium visit': ['visit aquarium', 'akvarium', 'akvariet'],
  'Zoo visit': ['go to the zoo', 'dyrepark', 'djurpark'],

  // 9. Help, care & urgent
  Help: ['need a hand', 'quick favor', 'someone to help', 'help with', 'ask for help', 'trenger hjelp', 'hjelp med', 'behöver hjälp', 'hjälp'],
  'Quick favor': ['small favor', 'tiny favor', 'help for 15 minutes', 'liten tjeneste', 'tjeneste', 'liten tjänst'],
  Care: ['check in on someone', 'kindness', 'support', 'omsorg', 'omtanke', 'støtte', 'stöd'],
  Caretaking: ['look after', 'watch over', 'tilsyn', 'passe på', 'ta hand om'],
  'Lending a hand': ['lend a hand', 'extra pair of hands', 'gi en hånd', 'ekstra hånd', 'hjälpa till'],
  Volunteering: ['volunteer', 'community help', 'give back', 'frivillig', 'dugnad', 'volontär', 'hjälpa andra'],
  Errands: ['run errands', 'errand buddy', 'ærend', 'gjøre ærend', 'ärenden', 'fixa ärenden'],
  'Moving help': ['help moving', 'carry furniture', 'move couch', 'move boxes', 'flyttehjelp', 'bærehjelp', 'flytthjälp'],
  'House sitting': ['watch apartment', 'watch house', 'pass av leilighet', 'huspass', 'husvakt'],
  'Plant care': ['water plants', 'repotting', 'vanne planter', 'plantestell', 'vattna växter'],
  'Car ride / Lift': ['need a ride', 'carpool', 'lift home', 'rideshare', 'skyss', 'haik', 'samkjøring', 'skjuts', 'samåkning'],
  'Grocery run': ['buy groceries', 'shopping help', 'handle mat', 'mathandel', 'handla mat'],
  'Tech help': ['fix laptop', 'phone help', 'wifi issue', 'printer help', 'pc-hjelp', 'datahjelp', 'teknikhjälp'],
  'Repair / DIY': ['fix something', 'handyman', 'borrow tools', 'reparasjon', 'fikse', 'verktøy', 'fixa hemma'],
  'Assembly / IKEA': ['build ikea', 'assemble furniture', 'skru ikea', 'montere møbler', 'montera ikea'],
  'Bike repair': ['fix bike', 'flat tire', 'sykkelreparasjon', 'lappe sykkel', 'laga cykel'],
  Babysitting: ['childcare', 'watch kids', 'barnevakt', 'barnvakt'],
  'Senior support': ['visit elderly', 'help senior', 'besøksvenn', 'eldrehjelp', 'äldrehjälp'],
  Tutoring: ['homework help', 'math help', 'teach me', 'leksehjelp', 'veiledning', 'läxhjälp'],
  'Urgent help': ['urgent', 'need help today', 'help right now', 'emergency help', 'haster', 'akutt hjelp', 'brådskande'],
  Urgent: ['asap', 'right away', 'right now', 'emergency', 'sos', 'akutt', 'nå med en gang', 'akut'],
  Hurry: ['in a rush', 'need someone fast', 'quick help', 'fort', 'kjapt', 'skynda', 'snabbt'],
  'Last minute': ['spontaneous today', 'tonight last minute', 'right now', 'i siste liten', 'sista minuten'],
  'Need help now': ['help asap', 'need help immediately', 'trenger hjelp nå', 'behöver hjälp nu'],
  'Emergency favor': ['emergency help', 'quick emergency', 'krisehjelp', 'nødstjeneste', 'krishjälp'],
  'Jump start car': ['dead battery', 'jumper cables', 'car wont start', 'startkabler', 'starthjelp bil', 'starthjälp bil'],
  'Lost item search': ['lost keys', 'lost phone', 'lost wallet', 'help find', 'mistet nøkler', 'mistet telefon', 'tappat nycklar'],

  // 10. People, level, cost & vibe
  'Group activity': ['group hangout', 'big group', 'gruppeaktivitet', 'gruppaktivitet'],
  'One on one': ['1 on 1', 'one-on-one', 'just two people', 'en til en', 'en mot en'],
  Pair: ['two people', 'duo', 'et par', 'två personer'],
  '2 on 2': ['2v2', 'doubles', 'two on two', 'to mot to', 'två mot två'],
  'Small group': ['3 to 5 people', 'small hangout', 'liten gruppe', 'liten grupp'],
  Beginner: ['newcomer', 'first time', 'never tried', 'nybegynner', 'nybörjare'],
  'All levels': ['everyone welcome', 'any skill level', 'alle nivåer', 'alla nivåer'],
  Free: ['no cost', 'free to do', 'budget friendly', 'gratis', 'kostnadsfritt'],
  Fun: ['something fun', 'have fun', 'moro', 'gøy', 'kul', 'roligt'],
  Relaxed: ['chill', 'easygoing', 'low pressure', 'rolig', 'avslappet', 'avslappnat', 'lugnt'],
  Quiet: ['calm', 'peaceful', 'introvert friendly', 'stille', 'fredelig', 'lugn'],
  Active: ['energetic', 'get moving', 'aktiv', 'aktivt'],
  Spontaneous: ['right now', 'on a whim', 'impromptu', 'spontan', 'impulsiv'],
};
