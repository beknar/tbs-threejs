# The Beautiful Syndicate

Build a browser shooter with Three.js. Use a close over-the-shoulder camera with FPS-style aiming. Keep the playable woman visible on the left and the center sightline clear.

## Art direction

Review the JPG and MP4 in examples/ before changing the look. Preserve those files. Aim for a sunlit modern city with long asphalt avenues, reflective glass towers, street trees, parked traffic and strong shadows. Give the protagonist short dark hair and black tactical gear. Keep the HUD compact with translucent dark panels, cyan health accents, a circular radar and a coral aiming ring.

## Gameplay

- Mr Johnson gives missions. Make objectives, progress, success and retries clear.
- Support WASD and mouse plus Xbox 360 controllers through the browser Gamepad API. Keep the entire mission loop accessible with either input method.
- Give street thugs, aliens, monsters, flying drones and skeletal mechanical constructs distinct silhouettes and behavior.
- Keep movement and simulation independent of frame rate. Check aiming, camera clearance and collisions when changing geometry.

## Development

For the local first-person pistol grip, run `export_hands.py` in the source Unreal project and then `python pack_hands.py` with FFmpeg available. Restart Vite or rebuild after adding the assets in `public/local/`. Keep these files out of Git.

Use 1 / 2 or Y to change weapons and H or B to holster or draw. F or Back at a briefing toggles free roam. Use E or RB inside a lift. Check both floors, doorways, stairs, traffic lights, collision and per-weapon ammunition when changing the world.

The expansion uses the original Unreal project. Run `export_expansion.py`, `export_details.py` and `export_office.py` as Unreal Python scripts in that order for a fresh export. Convert the intermediate TGA files in `.export/` to 1024-pixel-wide JPG files under `public/kit/` and copy the two ThirdPerson GLBs there. Run `retarget_pistol.py` in Blender 5.1 against the original TBC rig and copy `.export/agent.glb` to `public/models/warrior3.glb`. These tools are optional when using the bundled assets.

One world unit equals one metre. The district spans −500 to +500 on X and Z. Keep streets, collision, and radar aligned on the 100 m grid. Shift or left stick click sprints, Space or A jumps, and holding C or LB orbits the camera.

The browser loads local GLBs under `public/`. Warrior3 supplies the animated character and warrior-rifle supplies the hand attachment. Measure skinned models after updating the posed skeleton. The optional Unreal Python script `export_city.py` regenerates geometry from City_Assets_Kit and Mega_City. Three.js supplies the facade and street materials.

Run `npm ci` then `npm run dev`. Run `npm run build` before handing off changes. Test the opening view, mission acceptance, movement, aiming, firing, reloading, defeat and completion in a WebGL browser. Report any hardware checks you could not perform.
