Leaflet 1.9.4, the current stable release, vendored from the official npm package:
https://registry.npmjs.org/leaflet/-/leaflet-1.9.4.tgz

`leaflet.js` and `leaflet.css` are unchanged distribution files. See LICENSE.
The picker uses a custom SVG div marker and no image-dependent layer controls.
Local code/styles load only when choosing a meeting point. OpenStreetMap tiles
are requested only for the visible map with normal HTTP caching, visible
attribution, and web/native request identification. Tiles are not offline assets.
