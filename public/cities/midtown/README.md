# New York – Midtown Manhattan

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).
The derived map database in `cities/midtown/map.json` is distributed under the
[Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
Source extract from [BBBike](https://download.bbbike.org/osm/bbbike/NewYork/).

The playable area spans 4 km by 4 km near Bryant Park. Coordinates are in
metres with +X east and +Z south. The game retains whole footprints along the
boundary. Heights and uses may be inferred. Terrain, entrances, interior
layouts, furniture, traffic and stacked roads are simplified for play.
The database is unsuitable for navigation.

Download the database using the city menu or rebuild it with
`python import_seattle.py --city midtown` using osmium 4, shapely 2.1+ and pyproj.
