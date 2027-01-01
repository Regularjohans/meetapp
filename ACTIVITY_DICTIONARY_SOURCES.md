# Activity dictionary — 1 January 2027

Johan requested Bruce's sports/activities and those of similar apps in Wanna Join's activity/category dictionary. This is a Web PWA discovery update, not a studio-booking integration or native release.

## Sources and scope

- **Bruce Studios:** public category checkboxes on [Oslo](https://www.brucestudios.com/studios/oslo), cross-checked against [Stockholm](https://www.brucestudios.com/studios/stockholm) and [Copenhagen](https://www.brucestudios.com/studios/copenhagen). All public activity categories are represented by an existing choice, a new suggestion or a search alias. This does not claim to enumerate every changing studio class or the signed-in native app.
- **ClassPass:** [Oslo activity index](https://classpass.com/search-index/oslo) and [official workout overview](https://blog.classpass.com/why-you-should-sign-up-for-classpass/). Adds aerial yoga alongside overlapping Bruce choices; yoga/Pilates styles become searchable aliases. No cosmetic services or claimed local availability added.
- **Meetup:** [public topics](https://www.meetup.com/topics/) and [craft topics](https://www.meetup.com/topics/nature-crafts/). Adds missing creative, conversational, dance, games and outdoor activities. This is a relevant activity selection, not a copy of its entire demographic/business/interest taxonomy.
- **Timeleft:** [official format guide](https://timeleft.com/blog/how-does-timeleft-work/). Dinner, coffee, drinks and walks were already covered. Adds everyday social search phrases without duplicating categories.

## New choices

63 suggestions extend the existing 319-tag catalog to 382 discoverable choices (381 shown because legacy Humane Help remains hidden). Of these, 39 fill Bruce gaps and 24 add broader ClassPass/Meetup coverage.

- Training and sport: Barre, Bootcamp, Cardio, Circuit training, Functional training, Group workout, HIIT, HYROX, Mobility, Obstacle course, Personal training, Strength training, Strength & cardio, Strongman, Suspension training, Capoeira, Hot yoga, Reformer Pilates, Megaformer, MMA, Muay Thai, Pole dancing, Qigong, Self-defence, Aerial yoga, Ball sports, Racket sports, Water sports, Winter sports, Mountain biking, Mountaineering, Backpacking, Beach volleyball, Dodgeball.
- Wellness/visits: Infrared sauna, Massage visit, Naprapathy visit, Sound bath.
- Social/learning: Workshop, Lecture, Personal development, Storytelling, Public speaking, Debate.
- Creative/dance/games: Life drawing, Collage, Candle making, Beadwork, Soap making, Mosaics, Leatherwork, Drum circle, Songwriting, Tango, Ballroom dancing, Line dancing, Belly dancing, Bridge, LARP.
- Workout formats: Family workout, Senior fitness, Prenatal fitness, Postnatal fitness. The existing 18+ account requirement remains; names do not assert medical suitability or professional qualifications.

## Mappings and exclusions

Use the common activity name in the picker; source wording remains searchable. Examples: Reformer → Reformer Pilates; Poledance / pole fitness → Pole dancing; TRX → Suspension training; Strong(wo)man → Strongman; Thaiboxing → Muay Thai; Sound Healing → Sound bath; Brazilian Jiu-Jitsu → existing Jiu-jitsu. Massage & Naprapathy and Pregnancy & Postnatal each find their two relevant choices. Existing Dance, Bath, Outdoor, Fighting and Private Gym variants point to Dancing, Bathing, Outdoors, Martial arts and Gym.

Bruce's B2B and “by Bruce Studios” are commercial metadata, not activities. Online and Event are delivery/general listing formats, not extra activity types. Other already exists. Repeated Spa is one existing Spa / Wellness choice. Provider names, copied descriptions, logos and booked sessions are not added. Wellness labels do not carry healing claims.

Search aliases include English plus selected Norwegian/Swedish terms, such as terrengsykling, sandvolleyball, låtskriving and kroki. This is not a complete translation of the UI.

## Compatibility contract

- `public/js/activity-dictionary.js` contains suggestion metadata and alternate names.
- The original `CATEGORIES`, canonical order and 319-name SQL catalog stay unchanged. New suggestions use the existing valid-custom-tag path: 30-character maximum, 12 tags per activity. No migration or backend function deployment is required.
- Historical custom casing is preserved. Case-insensitive display/search does not rewrite stored tags or notification preferences.
- Search and the existing color-group picker show all suggestions. Exact names lead substring results, so MMA comes before unrelated substring matches.
- Existing exact selected-category filters remain AND; broad color filters and new-activity notification interests keep their existing behavior. This task does not merge the separately previewed discovery redesign.
- Cache shell v127 includes the new module for offline use. Android 23 and iOS 24 remain frozen; this is for the first normal mobile update after launch.
