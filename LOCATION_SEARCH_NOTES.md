# Web location search — 2 January 2027

Create/Edit uses one directly editable input each for city and meeting place. Suggestions appear below the same field. Escape restores the committed snapshot; leaving the field or submitting commits manual edits, with no second input or confirmation button. Selecting a different city clears the previous meeting place and pin. A manually typed description remains supported and explicitly has no pin. The existing map picker lets the host set or adjust the exact point without requesting GPS automatically.

Oslo street-address lookup uses Kartverket's complete online address register, scoped to municipality 0301. It is **not a bundled/offline download**, and does not promise all informal meeting places, park entrances or error-free surveyed coordinates. Results request EPSG:4326 and preserve latitude/longitude order. Named places and worldwide city lookup retain Photon; existing local city centers provide immediate suggestions even if Photon fails. The public Photon demo returned HTTP 403 during this session; Kartverket returned 200 with CORS and worked in the browser. Manual description and map selection remain available. Before substantial traffic, use a production geocoding service/self-hosted Photon; its public demo has no availability guarantee and permits very occasional searches only. No paid account, API key or backend was created.

Sources:
- https://api.kartverket.no/adresser/v1/openapi.json
- https://kartverket.no/api-og-data/eiendomsdata/brukarrettleiing-adresse-api
- https://github.com/komoot/photon#demo-server

Frognerparken main entrance is an explicit local suggestion, labelled **Kirkeveien · pedestrian gate**. Coordinates 59.9249038,10.7077260 come from OpenStreetMap gate node 3454582294 (foot=yes, wheelchair=yes), at the main iron gate complex. This is a mapped pedestrian gate, not a park centroid, not an independently surveyed position or guarantee of current access. Nearby central iron gates are mapped access=no; do not use those as the pedestrian meeting pin.
- https://www.openstreetmap.org/node/3454582294
- https://www.openstreetmap.org/api/0.6/map?bbox=10.705,59.924,10.708,59.926 (checked 2027-01-02)
- https://www.vigeland.museum.no/en/vigelandpark/smijernskunsten

Google Maps links already prioritized stored meeting coordinates; meeting-place text is now itself a link in Activities, Meetups and plan details. This opens the specified pin, where users can choose Directions. Text-only historical records still use a text query: this change does not silently geocode or rewrite existing activities. Existing demo records saying “main entrance” without coordinates are not converted automatically.

Search requests contain query text and area context, no account ID or email. The website privacy page now describes the additional Kartverket request. No backend or native package changes. Android 23/iOS 24 submissions remain frozen.

## v152 correction

City is a strict result constraint, not only a geographic bias. Photon results with another/unknown city are excluded before the result limit; Oslo also rejects foreign country codes and conflicting municipalities. Kartverket response records must have municipality 0301. Map-picker search receives the same city constraint. Places never overwrite a nonempty city. Missing spaces before house numbers are normalized; numbered official queries constrain the house number to prevent e.g. 1 returning 104. Street-name prefixes remain supported. Official results render independently of Photon latency, and stale responses from a previous city are ignored. No provider additions or store changes.
