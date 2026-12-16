# The Beautiful Syndicate

Build a browser shooter with Three.js. Use a close over-the-shoulder camera with FPS-style aiming. Keep the playable woman visible on the left and the center sightline clear.

## Art direction

Review the JPG and MP4 in examples/ before changing the look. Preserve those files. Aim for a sunlit modern city with long asphalt avenues, reflective glass towers, street trees, parked traffic and strong shadows. Give the protagonist short dark hair and black tactical gear. Keep the HUD compact with translucent dark panels, cyan health accents, a circular radar and a coral aiming ring.

## Gameplay

Run `python export_voices.py` with FFmpeg installed before starting Vite or building to install the class reactions from Human Vocals Vol1 by Liron Peer, Mashmashu Studio. The optional argument is the path to the library's Women folder. Keep the processed WAVs in ignored `public/local/`. Without them the game uses pitch variations of the bundled recordings.

Start with Soldier, Mage, Martial Artist or Medic. Mage and Martial Artist use pistols. Medic uses an SMG and pistol with First Aid, Regeneration and Sedative. Rebuild the animated Medic with node retarget-medic.mjs and the original Medic.glb from the-hollow-city/examples. Use K or Y at the briefing to reselect. During play, K or right stick click opens class selection and choosing a class restarts the first contract. Free roam has infinite stamina. Cycle powers with Z/X, the wheel or D-pad left/right. G or D-pad down activates a power. V dashes and B rolls for the Martial Artist. Copy mage.glb, martialartist3.glb and audio/Player_Cast_Fire_01.wav from the local tbc-rust assets/tbc directory into public/local before building. Preserve public/class-credits.txt.

- Mr Johnson gives missions. Make objectives, progress, success and retries clear.
- Support WASD and mouse plus Xbox 360 controllers through the browser Gamepad API. Keep the entire mission loop accessible with either input method.
- Give street thugs, aliens, monsters, flying drones and skeletal mechanical constructs distinct silhouettes and behavior.
- Keep movement and simulation independent of frame rate. Check aiming, camera clearance and collisions when changing geometry.

## Development

Lighting uses Three.js WebGPURenderer on secure origins with a native GPU adapter. Test the WebGL2 path with `?renderer=webgl` or a plain HTTP LAN URL. The GPU path uses a compute pass for automatic exposure. Keep foreground sights separate from the temporal history and the HUD outside the tone mapper.

Rebuild static lightmaps from the repository root using Blender 5.1 with `--background --factory-startup --python-exit-code 1 --python bake-lightmaps.py`. Add `-- seattle` to bake a single city. Node and Python with Pillow must be on PATH. Regenerate after changing footprints, heights or map order. Commit the linear RGB PNGs under `public/lightmaps/`. Classic uses a ground bake, imported cities also use a wall atlas, and arbitrary procedural seeds use dynamic lighting. The Blender scene approximates buildings with vertical walls, including courtyard and tower edges. It excludes moving props, furniture and interiors.

Seattle is available from the opening screen or `?city=seattle`. The checked-in
`cities/seattle/map.json` is sufficient for offline builds. To intentionally
refresh the map, install Shapely 2.1+ and pyproj and run `python import_seattle.py`.
It reuses the four local XML extracts in `.export/seattle??.osm` when present.
Keep raw XML out of Git. Preserve attribution and the database license in the
city directory. Run `node --test lots.test.js seattle.test.js` after changes.

O opens Options and pauses active gameplay. From class selection or pause, controller X opens Options, D-pad left/right adjusts mouse speed and A/B closes. The NET indicator samples a same-origin HTTP HEAD request every five seconds.

The city picker uses cities.js. Berlin, Midtown Manhattan, Warsaw and Paris
use 4 km by 4 km OpenStreetMap extracts. With osmium 4, shapely 2.1+ and
pyproj installed, run python import_seattle.py --city ID with berlin,
midtown, warsaw or paris. Regional PBFs and clipped extracts are cached in
.export. Ship only the derived map.json and its attribution. The original
Seattle and Moscow import commands are still supported.

Tab or controller Back opens the district map during play. Pan with WASD or the D-pad and zoom with the wheel or right stick. Each site supplies its own footprint, entrances and floor list. Keep the map, lift panel and collision checks tied to that data.

Run Blender 5.1 with `--background --factory-startup --disable-autoexec --python export_citizens.py` to regenerate the four civilian rigs from the Customisable Basemesh archives on I:. Rebuild after export. The generated GLBs belong in ignored `public/local/`.

For the local first-person pistol grip, run `export_hands.py` in the source Unreal project and then `python pack_hands.py` with FFmpeg available. Restart Vite or rebuild after adding the assets in `public/local/`. Keep these files out of Git.

Use 1 / 2 or Y to change weapons and H or B to holster or draw. F or Back at a briefing toggles free roam. Use E or RB inside a lift. Check both floors, doorways, stairs, traffic lights, collision and per-weapon ammunition when changing the world.

The expansion uses the original Unreal project. Run `export_expansion.py`, `export_details.py` and `export_office.py` as Unreal Python scripts in that order for a fresh export. Convert the intermediate TGA files in `.export/` to 1024-pixel-wide JPG files under `public/kit/` and copy the two ThirdPerson GLBs there. Run `retarget_pistol.py` in Blender 5.1 against the original TBC rig and copy `.export/agent.glb` to `public/models/warrior3.glb`. These tools are optional when using the bundled assets.

One world unit equals one metre. The district spans −500 to +500 on X and Z. Use the City Seed form or `?seed=delta-23` to reproduce a layout. An empty seed or `classic` selects the original layout. The 100 m planning tiles can share a larger block. Use `cityPlan` in `city-plan.js` for streets, traffic, terrain and maps. Keep the central mission avenues clear. Use independent seeded streams for new scenery and run `node --test lots.test.js` after generator changes. Shift or left stick click sprints, Space or A jumps, and holding C or LB orbits the camera.

The browser loads local GLBs under `public/`. The Soldier asset warrior3 supplies the animated character and warrior-rifle supplies the hand attachment. Measure skinned models after updating the posed skeleton. The optional Unreal Python script `export_city.py` regenerates geometry from City_Assets_Kit and Mega_City. Three.js supplies the facade and street materials.

Run `npm ci` then `npm run dev`. Run `npm run build` before handing off changes. Test the opening view, mission acceptance, movement, aiming, firing, reloading, defeat and completion in a WebGL browser. Report any hardware checks you could not perform.
