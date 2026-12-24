# The Beautiful Syndicate in Unreal Engine 5.9: plan

Written 2026-12-21. Figures marked **measured** come from this machine or from the
measurements recorded in `E:\code\claude-ue5`. Figures marked **target** are goals
that nothing has tested yet.

**Status on 2026-12-24:** Phases 0 to 4 are built, in the separate project
[tbs-unreal](https://github.com/beknar/tbs-unreal). Phase 5 has not started. Section 6 has the results;
where they differ from the plan's other sections, the results are what was built.

## 1. Summary

**It is feasible, as a rebuild rather than a port.** The rules, tuning, map data and
most of the art carry over. The renderer, movement, UI and city builder are new code.

**The main finding is that you already have most of the hard parts.** `E:\code\claude-ue5`
is a working UE 5.9 game. It already runs Lumen, Nanite, virtual shadow maps, MegaLights
and Substrate together. It has a modern city (Heaven) with towers, lifts, traffic and
crowds, plus spells, a Martial Artist, gamepad input, scripted tests and packaging.

**The main limit is the RTX 3060.** Heaven runs at about 34 to 40 fps at noon at 4K while
drawing only a third of the resolution on each axis (measured). Everything at Epic quality
and 60 fps is not realistic on this card, so the goal is 30 fps with every feature on.

**The approach:** make a separate Unreal project, reuse pieces of `claude-ue5`, and
build one playable slice of Seattle first. Decide on the full game from its look and
its measured frame rate.

**Decided on 2026-12-21:** a new project, separate from `claude-ue5`; one 30 fps mode with
everything on; no update to the installed UE 5.9 for now.

**It will be a Windows desktop game.** 5.9's browser export is experimental and does not
support Nanite, virtual shadow maps or hardware ray tracing. Keep the Three.js version
for the web.

## 2. What was checked

| Item | Result |
|---|---|
| Engine | 5.9.0, changelist 60738873. `claude-ue5/docs/ue59_report.md` calls this build Preview 2. The full release is reported as 10 December 2026. Stay on the installed build for now |
| GPU | RTX 3060, 12 GB |
| CPU and memory | Ryzen 5 5600G, 64 GB |
| Disk | E: 492 GB free, I: 1,411 GB, G: 3,047 GB |
| Compiler | Build Tools 2026, MSVC 14.50.35727: accepted by 5.9, and just past the banned range that ends at 14.50.35722 |
| Windows SDK | 10.0.26100, the version 5.9 prefers |
| Visual Studio IDE | Community 2022 is 17.8 with no C++ toolset; 5.9 needs 17.14 or newer. Builds work without it. Install VS 2026 or Rider if you want a debugger |
| Proof it builds | `claude-ue5`'s editor and Shipping targets were both built on 2026-12-21 |
| Source art | 11 of the 12 packs checked are in `claude-ue5`. `ShopsAndRestaurants` is only in this repo's `.export/Retail` (a 5.8 project, 5.3 GB) |

### This game

- About 9,300 non-blank lines, including tools and tests.
- 4 classes, 3 weapons, 5 enemy types, 2 contracts and free roam.
- 62 powers: 36 Mage, 23 Martial Artist, 3 Medic. They use 35 effect types.
- One seeded city generator and six imported cities.

### The cities

| City | Buildings | With doors | Storeys | Tallest | 3 m facade modules | Walls under 1 m |
|---|---|---|---|---|---|---|
| Seattle | 1,203 | 1,184 | 9,600 | 286 m | 0.55 million | 895 |
| Warsaw | 6,195 | 5,805 | 24,460 | 310 m | 1.26 million | 12,951 |
| Moscow | 8,403 | 8,153 | 28,193 | 148 m | 1.42 million | 2,024 |
| Berlin | 10,007 | 7,117 | 35,191 | 115 m | 1.45 million | 10,304 |
| Midtown | 12,027 | 11,829 | 98,021 | 472 m | 4.32 million | 3,289 |
| Paris | 21,255 | 19,417 | 98,617 | 100 m | 3.32 million | 22,200 |

The module count is each wall length divided by 3 m, times its storeys. It shows why
Seattle comes first and why Midtown and Paris come last.

## 3. Project setup

**Create a new project at `E:\code\tbs-unreal`.** Do not build inside `claude-ue5`: its
`Content` folder is about 450 GB and its C++ module is 162,000 lines for a different game.

- Migrate only the packs this game uses: about 32 GB before any trimming.
- Follow the same repository rule: commit C++, scripts, config and map JSON, not
  third-party content.
- Write C++ for the rules and city builder. Use Blueprints for asset assignment,
  animation graphs and widget layout.
- **Do not update or change the installed UE 5.9.** Other projects in development use it and
  would need re-testing. Put every plugin and setting inside the new project, including DLSS,
  and never edit files in the engine folder.
- Record the engine changelist (60738873) in the project's README and in every perf report.
  When the engine is updated later, rerun the tests and perf places before and after.

### Reuse from claude-ue5

| Piece | Use |
|---|---|
| `Config/DefaultEngine.ini` | Starting renderer settings, already proven together |
| `RDHeaven*.cpp`, `RDTower24.cpp`, `RDTownPlan.cpp` | Reference for towers, lifts, street lights, road graph and traffic rules |
| `RDCrowd24`, `RDList25b`, `RDList25c` | Crowd pooling, animation budget and significance by distance |
| `pipeline/build_cpp.ps1`, `package_mistward.ps1`, `perf_mistward.ps1` | Build, package and measurement scripts to adapt |
| Spell and Chi effects, `docs/classes.md` | Source of this game's power statistics, with matching effects |

Copy selected parts, not the module. Much of it depends on that game's dungeon generator.

## 4. Which Unreal features to use

The flags come from the plugin files in the installed engine and Epic's release notes.

| Feature | Decision | Reason |
|---|---|---|
| Nanite | **Use** for all opaque buildings, props and vehicles | Already proven here. Translucent glass cannot be Nanite |
| Lumen GI and reflections | **Use**, hardware ray tracing on | Replaces 56 MB of baked lightmaps and works for typed seeds |
| Virtual shadow maps | **Use** | One sun, long avenues and strong shadows suit them |
| MegaLights | **Use** for shops, interiors and street lights | Many small lights; `claude-ue5` runs with it on |
| Substrate | **Use** | Car paint, coated glass, leather, wet asphalt |
| TSR, with DLSS optional | **Use** | Needed on this GPU. The DLSS plugin has NVIDIA's own licence |
| World Partition and HLOD | **Use** | Streams the 2 km and 4 km cities |
| PCG | **Use** for street dressing | Not marked experimental |
| Gameplay Ability System | **Use** for powers, health, mana and stamina | Not marked experimental |
| StateTree | **Use** for enemies and civilians | Not marked experimental |
| Motion matching (Pose Search) | **Use** for the player after the slice | Not marked experimental, but needs a good clip set |
| Niagara, MetaSounds, Enhanced Input, UMG | **Use** | Standard |
| Chaos destruction | **Use sparingly**: shop glass, street props | Cosmetic; add late |
| Nanite foliage | **Trial** | Experimental, though `claude-ue5` uses it |
| Lumen World Cache, Fast Geometry Streaming | **Trial after the slice** | Experimental |
| Mover | **Avoid**: use Character Movement | Experimental |
| Mass Crowd, Mass AI, Mass Characters | **Avoid at first**: use a pooled crowd | Experimental |
| Chaos Vehicles | **Avoid**: traffic follows routes | Experimental and unnecessary, as nobody drives |
| Web export | **Avoid** | Drops the features this version is for |

## 5. How each system moves over

### Coordinates and camera

- Unreal position = (`x`, `z`, `y`) × 100. This converts metres to centimetres and keeps
  east, south and building angles correct without mirroring.
- Three.js field of view is vertical and Unreal's is normally horizontal. At 16:9:
  51° becomes **80.6°**, rifle aim 32° becomes **54.0°**, pistol aim 39° becomes **64.4°**.
- Camera: 0.73 m right, 1.78 m back, 1.49 m above the feet. The aim blend takes 0.26 s.
- Keep the woman on the left and the centre clear. Test this at 16:9, 21:9 and 16:10.

### Player

| Value | Now | In Unreal |
|---|---|---|
| Walk, aim, sprint | 3.6, 2, 8 m/s | 360, 200, 800 cm/s |
| Jump | 6.6 m/s with 17 m/s² gravity | Jump velocity 660, gravity scale 1.73 |
| Health | 120 | Attribute |
| Stamina | 100, drains 20/s, recovers 16/s after 0.8 s, sprint returns at 25 | Attribute and effects |

### Weapons

| Weapon | Magazine and reserve | Interval | Damage |
|---|---|---|---|
| Rifle | 28 / 140 | 0.112 s | 1 |
| SMG | 32 / 160 | 0.078 s | 1 |
| Pistol | 12 / 60, semi-automatic | 0.32 s | 2 |

Reload takes 1.25 s. Shots are traced from the camera, so also trace from the muzzle to
stop shots passing through nearby cover.

### Enemies

| Type | Health | Speed | Ranged damage | Reach | Wind-up | Character |
|---|---|---|---|---|---|---|
| Thug | 3 | 1.55 m/s | 10 | 21 m | 0.75 s | Arcing thrown blade |
| Alien | 4 | 2.5 m/s | 11 | 24 m | 0.8 s | Electric bolt |
| Monster | 8 | 1.25 m/s | 16 | 28 m | 1 s | Fire, roar, 26 melee |
| Construct | 6 | 1 m/s | 9 | 32 m | 0.65 s | Heavy tracer |
| Drone | 2 | 2 m/s | 6 | 27 m | 0.65 s | Hovering tracer |

Enemies currently walk straight at the player. Give each type a StateTree and navigation:
thugs flank and use cover, aliens rush, monsters break light props, constructs hold
sightlines and drones circle above street furniture. Keep the warning before each ranged
attack. Replace the scripted falls with physical ragdolls.

### Powers

Store the 62 powers in a data table and build them on eight shared ability types:

1. Projectile, including chaining and piercing
2. Area burst
3. Lasting zone
4. Drain
5. Ward or timed buff
6. Movement: dash, roll, flash, leap and teleport
7. Summon and corpse powers
8. Melee strike

Power damage is divided by 12 before it reaches enemy health. Keep that conversion in one
damage calculation. Port the exceptions too: sedation does not affect machines, dodge has
0.45 s of immunity, and Undying Pact works once.

### Characters

| Character | Source | Work |
|---|---|---|
| Soldier | `SK_JRPG_Warrior3` | Matches the browser model's name; confirm by eye |
| Mage | `SK_JRPG_Caster` | Add pistol handling |
| Martial Artist | `SK_JRPG_MartialArtist` | Confirm it is version 3; `MartialArtist3.glb` is available |
| Medic | `Medic.glb` in `the-hollow-city` | Import, skeleton, retarget: no Unreal version found |
| Thug, alien, construct, drone | Their original packs | Migrate with full materials |
| Monster | `dungeon-monster.glb` | Original source not identified |
| Civilians | Four Blender rigs, or `NPC_Characters_Pack` | Prefer the pack: better quality and already rigged |

The reference picture shows a more detailed heroine than the current model, with strand
hair, stitched leather and full webbing. **Matching it is an art task that engine features
will not solve.** Start with Warrior3, then decide on a new hero model or a MetaHuman.

### City builder

This is the largest and riskiest part. **Use one C++ builder for both kinds of city.** It
reads a plan and outputs instances of prebuilt Nanite pieces.

- **Imported cities:** run it in the editor and save the result into World Partition.
- **Typed seeds:** run it at load time. Meshes generated during play do not get Nanite, but
  instances of prebuilt Nanite pieces do, so typed seeds keep the full look.

| Part | Approach |
|---|---|
| Facades | Five styles in 3 m modules, stretched slightly to fit. Filler pieces for short walls |
| Wall thickness | About 20 cm of real depth. Today's walls are flat planes, which leak light in Lumen |
| Shop windows | Real openings with translucent glass, not Nanite |
| Upper windows | Opaque reflective glass with a fake room behind it |
| Shared walls | Port `sharedWallSpans` so neighbours do not overlap |
| Roofs and floors | Unique polygons: bake for imported cities, simple shapes for seeds |
| Distance | HLOD, keeping skyline silhouettes from the ends of the avenues |
| Interiors | Port the room, shop and restaurant rules. Load only the current storey and nearby ground floors, as now |
| Streets | Raised kerbs and sidewalks, decals for paint and wear |
| Trees | Real models replacing the current spheres on cylinders |

**Seeds must match the browser game.** The generator uses 32-bit integer maths that C++ can
reproduce exactly. Two details need care: use stable sorting, and apply the same Unicode
normalisation to typed seeds. Export JSON plans from the JavaScript version and compare
them in automated tests.

### Lighting

- One movable sun, sky atmosphere, volumetric clouds and light height fog.
- Start from the reference: blue sky, warm sun, deep street shadows, strong glass reflections.
- Replace the custom exposure pass with Unreal's, using narrow limits to stop pumping at
  doorways.
- Time of day and rain become possible. Leave both until the daytime look is approved.

### Interface and input

- Rebuild the dark translucent panels, cyan bars, circular radar and coral ring in UMG.
- Draw each city's map once to a texture. The radar and district map both sample it.
- Use Enhanced Input for keyboard, mouse and Xbox controller, with the current bindings.
- Rebuild class selection, briefings, options, the lift panel, the city picker and seed entry.
- Drop the NET indicator and the in-browser recorder.

### Audio

Import the existing WAVs and music. Add distance, occlusion and separate interior and
street sound. Keep each class's injury and death voices.

## 6. Phases

Each phase ends with a packaged build and a check. Do not start the next until it passes.

### Phase 0: setup
- Create the project on the installed 5.9 build, migrate the packs, adapt the scripts.
- Copy packs out of `claude-ue5`; do not move, re-save or change anything in that project.
- **Passes when** an empty map packages and a perf run writes its report.

**Passed on 2026-12-22.** The project is at `E:\code\tbs-unreal`; its README has the commands.

- 4,558 files (30.3 GB) copied and checked by hash. Two references are missing, and both are
  missing in the source project too.
- The first package took 10.2 minutes and a repeat 2.3. It is 1.3 GB.
- Shipping build at 1440p, drawing 67 %, every feature on, Lumen and shadows at Epic:

| View | FPS | GPU |
|---|---|---|
| Empty ground and sky | 72.6 | 13.1 ms |
| Characters | 62.5 | 15.3 ms |
| Props | 60.0 | 16.0 ms |
| Street line-up | 61.6 | 15.5 ms |

The renderer alone therefore uses about 13 ms of the 33.3 ms budget. Other programs
already held 3.6 GB of video memory, and the total peaked at 7.2 GB.

What the line-up showed for Phase 1:
- **`Mega_City` is worn concrete science fiction, up to 2.5 km tall as authored.** It does not
  match the reference's glass towers. The `City` pack's glass families (185 files, 0.88 GB) were
  copied in for that: panels 4 m wide, upper floors 4 m high, ground floors 6 to 14 m.
- **The heroes are anime-styled.** Warrior3 has long hair, shorts and bare arms, not the short
  hair and black tactical gear in the art direction.
- **The NPC pack's first character is a medieval villager.** Thugs and civilians need modern
  characters from another pack.
- Several props and all three buildings tested do not have Nanite enabled yet. The car body
  needs its separate doors and glass.

**Test street, 2026-12-22.** `L_Buildings` has ten buildings made from the `City` pack: glass
tower (134 m), glass headquarters, office block, creative office, apartments, hotel, stone
mid-rise, brick walk-up, civic building and parking garage. Packaged at 1440p with every feature
on, its seven views run at 54 to 68 fps (14.0 to 17.6 ms GPU), with video memory peaking at
6.3 GB. That is without people, traffic, trees or interiors. Footprints are rectangular so far;
the angled Seattle outlines still need corner pieces.

### Phase 1: playable slice
- Seattle around Westlake Park. 25 buildings stand within 150 m of the start and 101
  within 300 m.
- Soldier, rifle, pistol, aiming, sprint, reload, thug, alien and monster.
- One shop and one tower with a working lift, the HUD, radar and the first contract.
- **Passes when** the contract can be won, lost and retried on both input methods, the view
  is close to the reference picture, and Section 7's target is met.

**This is the decision point.** If the look or speed is not good enough, change the targets
or stop here, before the large city work.

**Built on 2026-12-22. The automated checks pass; the look and the feel of aiming still need
the user's verdict.** `L_Seattle` is the project's default map.

- The packaged game plays itself through 40 steps, once with simulated keyboard and mouse input
  and once with simulated controller input: accept, move, sprint, jump, aim, fire, reload, switch,
  holster, pause, lose, retry, win, free roam, shop, lobby and the lift to floor 24. Both runs
  passed. Nobody has played it with a real controller yet.
- 119 detailed buildings around the park, with street trees, lamps and parked cars.
- Shipping build at 1440p, drawing 67 %, every feature on, Lumen and shadows at Epic:

| View | FPS | Slowest 5 % | GPU |
|---|---|---|---|
| Start in the park | 51.1 | 20.8 ms | 18.7 ms |
| Avenue | 45.8 | 22.9 ms | 21.0 ms |
| Sprint down the avenue | 48.2 | 22.1 ms | 19.9 ms |
| Shop | 48.7 | 21.5 ms | 19.7 ms |
| Lobby | 48.7 | 21.6 ms | 19.7 ms |
| Office, floor 24 | 47.4 | 22.3 ms | 20.3 ms |
| Fight | 48.6 | 21.9 ms | 19.8 ms |
| Foot of the tower | 45.5 | 23.2 ms | 21.1 ms |
| From above | 43.5 | 24.2 ms | 22.1 ms |

Section 7's limits are 33.3 ms a frame and about 28 ms GPU, so about 6 ms of GPU time is left for
civilians, moving traffic and powers. Video memory peaked at 7.6 GB, 2.5 GB of it already in use
by other programs. A reference check over 6,147 packages found two missing, neither used by our maps.

Different from the plan so far:
- Enemies use a small C++ state machine with navigation paths, not StateTree.
- Input is read directly from the player controller, not through Enhanced Input.
- The interface is drawn in Slate from C++, not UMG.
- Animation is played from C++ without an animation graph. Bodies fall with physics, because the
  death clips end on the feet.
- Aiming is a tight over-the-shoulder view like the reference, not iron sights.

Known flaws in the look:
- The view out of the office windows was too bright and washed out. Fixed at the start of Phase 2: indoors, the
  exposure no longer opens up as far.
- Some glass showed black patches in its reflections. Fixed at the start of Phase 2: reflections now light what
  they hit directly.
- The hero is the anime Warrior3, as decided, so she differs from the reference's figure.
- Most parked cars are black, and there are no pedestrians or moving traffic until Phase 3.

### Phase 2: the city builder
- All of Seattle with streaming, HLOD, streets, trees and enterable buildings.
- The classic layout and typed seeds, tested against the JavaScript plans.
- **Passes when** a sprint and a fast free-camera flight across Seattle show no missing
  buildings or long stalls.

**Built on 2026-12-22. It passes.** The briefing now offers Seattle, the classic district or a
seed, typed or random.

- **Seattle:** all 1,203 buildings, 1,184 with doors and 1,073 with lifts. Buildings load within
  320 m, and a plain stand-in shows beyond that. Rooms are furnished as the player comes near,
  5.1 ms at most in the packaged game.
- **Seeds:** 204 cities match the browser generator exactly, 88,405 lines compared. A city takes
  1.1 to 1.4 s to build when its map opens. Its buildings have stairs as well as lifts.
- **Playtests of the packaged game** with simulated input: Seattle 62 of 62 steps with keys and with
  a controller, classic district 40 of 40 with a controller, `delta-23` 40 of 40 with keys. Nobody has
  played it with a real controller yet.
- Shipping build at 1440p, drawing 67 %, every feature on, Lumen and shadows at Epic. No building was
  missing or drawn twice in any of these:

| View | FPS | Slowest 5 % | Longest frame | GPU |
|---|---|---|---|---|
| Start in the park | 49.0 | 21.6 ms | 22.9 ms | 19.5 ms |
| Fight | 46.8 | 22.9 ms | 25.0 ms | 20.5 ms |
| Foot of the tower | 43.0 | 24.5 ms | 25.8 ms | 22.4 ms |
| From above | 40.7 | 26.1 ms | 50.3 ms | 23.5 ms |
| 40 s sprint down the longest street | 47.8 | 23.0 ms | 27.3 ms | 20.1 ms |
| 2.5 km flight at 60 m/s | 42.5 | 27.0 ms | 32.2 ms | 22.7 ms |
| Classic district, start | 47.9 | 22.7 ms | 26.8 ms | 20.0 ms |
| Classic district, from above | 36.7 | 29.0 ms | 30.0 ms | 26.3 ms |

Video memory peaked at 8.0 GB, 2.6 GB of it already in use by other programs. The 50 ms was one frame;
the same view stayed under 28 ms in the run before.

Different from the plan:
- Seattle's walls are laid out by the Python pipeline and seeded cities by C++, not by one C++ builder.
  Both use the same wall pieces, and the C++ furnishes the rooms of both.
- Distant buildings use our own stand-ins, not generated HLOD. The engine did not link custom HLOD
  actors to their cells when the uncooked game was tried.

Known flaws:
- At Seattle's outer edge the ground simply stopped. Fixed at the start of Phase 3: about 7,500 plain buildings,
  the bay and hills now carry on for 1.7 km. Seeded cities go on into plain blocks and hills too. The
  invisible wall 1 km from the middle is still there.
- The hero's hair and arms showed blocky shadows indoors. Fixed at the start of Phase 3: the import had
  thrown away the model's smooth normals, so each polygon was lit as if it were flat.
- Grass is one flat colour. Corridors in many Seattle buildings are bare, as in the browser game.

### Phase 3: the full game
- Mage, Martial Artist, Medic and all 62 powers; construct, drone and the second contract.
- Civilians, traffic, signals, free roam, district map and options.
- **Passes when** every item in Section 8 works in a packaged build.

**Built on 2026-12-22. It passes,** except for the five other imported cities, which are Phase 4.

- **Playtests of the packaged game** with simulated input, every step passed: Seattle 97 with keys and 96 with
  a controller, `delta-23` 75 with keys, classic district 74 with a controller. They play both contracts, lose
  one, change class, walk among people and traffic, and use the map, options, doors, stairs and lifts.
- **Powers:** a separate run casts all 62 and checks that each does something. Names, kinds, costs, cooldowns
  and strengths are compared with the browser game's own table.
- **Rule tests:** nine, run by `pipeline\test.ps1`. They replace the six JavaScript files. The tests of lightmaps,
  shared textures and browser models have no counterpart, because Lumen and Nanite do that work here.
- Shipping build at 1440p with every feature on, Lumen and shadows at Epic. No building was missing or drawn twice:

| View | FPS | Slowest 5 % | Longest frame | GPU | Drawn |
|---|---|---|---|---|---|
| Start in the park | 37.4 | 28.5 ms | 30.3 ms | 25.7 ms | 67 % |
| Avenue with traffic | 35.6 | 29.9 ms | 38.3 ms | 27.0 ms | 62 % |
| Fight | 35.5 | 30.0 ms | 32.8 ms | 27.0 ms | 65 % |
| Foot of the tower | 36.2 | 29.8 ms | 40.8 ms | 26.5 ms | 61 % |
| From above | 35.9 | 29.6 ms | 32.4 ms | 26.7 ms | 60 % |
| 40 s sprint down the longest street | 36.0 | 30.3 ms | 39.5 ms | 26.6 ms | 62 % |
| 2.5 km flight at 60 m/s | 37.2 | 30.1 ms | 41.1 ms | 25.8 ms | 60 % |
| Classic district, start | 38.4 | 28.3 ms | 46.6 ms | 24.8 ms | 67 % |
| Classic district, from above | 35.8 | 30.3 ms | 37.4 ms | 26.7 ms | 52 % |

Video memory peaked at 8.6 GB, 3.0 GB of it already in use by other programs.

These frames take longer than Phase 2's. People, cars and signals account for 1 to 2 ms, and unchanged maps
also ran about 7 % slower than when they were first measured. The rest was not traced; the distant city was
measured and costs almost nothing.

Different from the plan:
- **The internal resolution now moves by itself.** It is 67 % when there is time and drops towards 50 % when a
  frame would take over 30 ms. At a fixed 67 %, the flight (34.1 ms) and the classic district from above
  (33.8 ms) just missed the limit. No feature is ever turned off.
- The game's rules are plain C++ rather than StateTree, and the powers are one table rather than separate assets.

Not checked:
- Nobody has played it with a real controller, or listened to the voices and effects.
- Sudden close-ups of enemies: the camera can end up inside a large one that stands right behind the hero.

### Phase 4: the other cities
- Warsaw, Moscow and Berlin, then Paris and Midtown.
- **Passes when** each city meets the same memory and frame-rate limits as Seattle.

**Finished on 2026-12-24. It passes:** every city is within 33.3 ms for 95 % of frames and under 10 GB of video memory.

Buildings in each map: Warsaw 5,865, Moscow 8,222, Berlin 7,192, Paris 19,737, Midtown 11,918, Seattle 1,203.
Each layout passes its automatic checks with no problems.

- **Playtests of the packaged game**, simulated input, every step passed. Full runs on the final package: Paris 75
  and Seattle 98 with keys, Moscow 74 with a controller, `delta-23` 76 with keys. Warsaw 75, Berlin 75 and
  Midtown 74 (controller) ran in full on an earlier package, and their free roam part (34 each) on the final one.
  All 62 powers work.
- **Rule tests:** 24 of 24.
- **Speed of the final package at 1440p, everything on**, first run in each city:

| City | FPS, slowest to fastest view | Slowest 5 %, worst view | Longest frame | Peak video memory, all programs |
|---|---|---|---|---|
| Warsaw | 40.6 to 50.0 | 26.1 ms | 90 ms | 6.9 GB |
| Moscow | 42.8 to 49.7 | 26.1 ms | 51 ms | 7.0 GB |
| Berlin | 39.6 to 49.0 | 27.9 ms | 518 ms | 6.9 GB |
| Paris | 40.8 to 47.7 | 27.5 ms | 36 ms | 7.0 GB |
| Midtown | 37.1 to 39.9 | 29.5 ms | 57 ms | 6.9 GB |
| Seattle | 36.4 to 42.9 | 29.3 ms | 40 ms | 6.9 GB |
| Classic district | 36.5 to 44.9 | 29.3 ms | 95 ms | 6.6 GB |
| Seed `delta-23` | 36.3 to 45.1 | 29.2 ms | 31 ms | 6.6 GB |

The game itself held at most 5.5 GB; other programs had 1.6 GB in use before each run. No building was missing or drawn twice.

The longest frames come mostly from the graphics driver compiling shaders the first time a place is seen. Berlin's
518 ms was on the long sprint; when repeated, the longest frame there was 30 ms.

Different from the browser game:
- The Moskva and the Seine are there. The browser game's map data left them out.
- Buildings that are underground in the map data are left out: Paris 69, Warsaw 5, Berlin 4, Midtown 4 (Grand
  Central among them), Moscow 2.
- Tiny buildings and those without a door are plain blocks, including the stones of Berlin's Holocaust memorial.
- Rivers and lakes show on the district map and the radar.
- When few cars are near the player, more join at the edge of view. Large cities had almost empty streets.

### Phase 5: polish
- Motion matching, destruction, night, rain, a hero model upgrade and the trial features.

### Effort

| Area | Relative size |
|---|---|
| City builder, streaming and interiors | Largest |
| Powers and their effects | Large |
| Characters and animation | Medium to large |
| Enemies, missions, weapons | Medium |
| Interface, maps, input | Medium |
| Lighting and performance | Medium, but spread across every phase |

If I do the work, writing code is the short part: roughly 4,000 lines for the slice is about
6 minutes of raw output, before debugging. Most of the elapsed time goes to compiling,
shader builds, cooking, test runs and your reviews of the look. `claude-ue5`'s first full
5.9 cook and build took 1 h 24 min (measured), though it is a much larger game. I have no
reliable figure for the whole project; the slice will provide one.

## 7. Performance

### Measured in Heaven on this PC

Shipping build, 4K output, DLSS Ultra Performance (draws 33 %), Lumen and shadows at High:

| Place | FPS | GPU |
|---|---|---|
| Square, noon | 33.9 | 28.0 ms |
| Street, noon | 40.1 | 23.5 ms |
| Inside a home | 43.9 | 21.4 ms |

On the noon street, in a Development build, dropping from Epic to High cut Lumen from 8.6
to 4.1 ms and shadows from 3.5 to 2.5 ms. That game used 9.6 to 11.5 GB of the card's 12 GB
in an hour-long run.

This game should have an easier load, with fewer characters and no weather or wilderness,
but larger buildings and more glass. The slice has to settle that.

### Target

**One mode: 30 fps with everything on.** That means Nanite, Lumen with hardware ray tracing,
virtual shadow maps, MegaLights and Substrate, with Lumen and shadows at Epic.

| Item | Target |
|---|---|
| Output | 1440p, upscaled with TSR or DLSS |
| Frame time | 33.3 ms at most. Aim for 28 ms on the GPU, to leave room for fights and effects |
| 95th percentile frame | Under 33.3 ms, so a 30 fps cap feels even |
| Video memory | Below 10 GB |

Heaven's noon street took 27.1 ms on the GPU at Epic (measured, Development build, 4K output
drawing 33 %). That suggests the target is realistic, but with little room to spare. If a scene
goes over, lower the internal resolution first, then crowd and traffic numbers, then Lumen and
shadows from Epic to High. Turning a feature off is the last resort and needs your approval.

At 30 fps aiming feels less direct than in the browser version. Keep input delay low: apply
mouse look every frame, avoid extra buffered frames, and check aiming by hand in Phase 1.

A 60 fps mode is out of scope. The options menu can still offer lower quality settings.

Measure fixed places at noon from a packaged build, with the player standing and sprinting:
the start, a long avenue, a shop, a tower floor and the full contract fight. Editor frame
rates are not reliable enough for decisions.

## 8. Feature checklist

- [x] Four classes, with a restart when switching
- [x] Rifle, SMG and pistol with separate ammunition, and holster. Aiming stays over the shoulder,
  without the browser game's first-person sights
- [x] Both contracts, with briefings, progress, success, defeat and retry
- [x] Free roam with infinite stamina and no enemies
- [x] All 62 powers with costs, cooldowns and exceptions
- [x] Five enemy types with ranged warnings, melee, health and stamina bars
- [x] Civilians that walk, panic and hide
- [x] Traffic that follows routes, obeys signals and stops for people
- [x] Doors, lifts to every floor and furnished interiors
- [x] Offices, shops, department stores, restaurants, hotels and homes
- [x] Classic city, typed seeds and six imported cities
- [x] Radar, district map and building hints
- [x] Orbit camera, options, mouse speed and full controller support
- [x] Music, positional effects and class voices
- [x] Map credits and access to the map data

Rule tests replace the six JavaScript test files, and a scripted playthrough covers both contracts
in the packaged game. Phase 3 has the details.

## 9. Risks

| Risk | Effect | Response |
|---|---|---|
| 30 fps with everything on leaves little spare GPU time | Drops in fights or heavy glass streets | Measure in Phase 1; reduce in Section 7's order |
| Aiming feels slow at 30 fps | Shooting is less satisfying | Low input delay, tested by hand in Phase 1 |
| Millions of facade pieces in Midtown and Paris | Memory, streaming and build time | One shared builder, HLOD, those cities last |
| Irregular real footprints | Gaps, stretched windows, bad corners | Filler pieces and automated checks on all 59,090 buildings |
| Light leaking indoors | Interiors look wrong | Thick walls, tested on the first building |
| Large areas of glass | Noisy or slow reflections | Real glass at street level only |
| Hero model below the reference | Close camera exposes it | Separate art decision after Phase 1 |
| Staying on the current 5.9 build | May hit bugs already fixed in the full release | Log each engine bug with a workaround; recheck after the shared update |
| Experimental features change | Rework | Keep them out of core systems |

## 10. Licences to confirm before sharing a build

These are notes, not legal advice, and I have not read the agreements themselves.

- **Fab packs:** `claude-ue5`'s records list many as Fab Standard. Confirm each pack used
  here. Raw assets must stay out of the repository.
- **OpenStreetMap:** credit contributors and keep offering the derived map data under ODbL.
- **Mage and Martial Artist:** CC BY 4.0, so keep the credit.
- **Kenney SMG:** CC0.
- **Not confirmed:** the Medic, the monster, the three music tracks and the vocal library.
- **Unreal Engine:** check Epic's current terms before selling the game.

## 11. Not verified when the plan was written

This was the position on 2026-12-21. Section 6 covers what has been built and tested since.

- No Unreal project was created and nothing was tested in the engine for this plan.
- The art direction was judged from the reference JPG. The four example videos were not reviewed.
- Heaven's results come from `claude-ue5`'s own records and were not run again.
- Pack contents were counted by file name, not opened.
- I did not find a stated release status for MegaLights in the parts of Epic's notes read.

## 12. Decisions

| Decision | Answer | Status |
|---|---|---|
| New project or inside `claude-ue5`? | New, separate project | Decided 2026-12-21 |
| Frame-rate goal? | 30 fps with everything on | Decided 2026-12-21 |
| Update the shared 5.9 install? | Not yet: other projects in development use it | Decided 2026-12-21 |
| Project folder? | `E:\code\tbs-unreal` | Decided 2026-12-21 |
| Hero look? | Keep the anime-styled heroes | Decided 2026-12-22 |
| Glass towers? | Glass families MM00252, MM00255 and MM00256 of the `City` pack in the Fab library on I: | Tested 2026-12-22 in `L_Buildings`, with our own blue reflective glass |
| Which city first? | Seattle | Built 2026-12-22 |

## Sources

- [Unreal Engine 5.9 release notes](https://dev.epicgames.com/documentation/unreal-engine/unreal-engine-5-9-release-notes)
- [Epic's experimental features list](https://dev.epicgames.com/documentation/en-us/unreal-engine/experimental-features)
- [Unreal Engine 5 on Wikipedia, for the release date](https://en.wikipedia.org/wiki/Unreal_Engine_5)
- `E:\code\claude-ue5`: `README.md`, `docs/performance.md`, `docs/ue59_report.md`, `docs/levels/heaven.md`
