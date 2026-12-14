# Central Moscow

Map data (c) [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).
The derived database in `cities/moscow/map.json` is distributed under the
[Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
Use the city menu to download a copy of the database.

Run `python import_seattle.py --moscow` with Shapely 2.1+ and pyproj.
The importer caches OSM API v0.6 extracts in .export and projects them
to metres around 55.757 N, 37.620 E. East is +X and south is +Z.
The playable area extends 2,000 metres in each direction.

The map includes streets, paths, parks, trees, signals and available indoor
outlines. The atlas shows mapped ground-level indoor outlines at close zoom.
Building heights and uses are inferred where missing. The playable rooms,
furnishings and entrances are approximations. Ground is flat and waterways,
bridges and stacked roads are incomplete. Unsuitable for navigation.
