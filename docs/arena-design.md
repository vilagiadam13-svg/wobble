# Wobble Warfare — arena design

Visual target: the approved four-panel low-poly reference (warm timber and stone, clean silhouettes, readable props, red/blue Wobblers). Each arena should look like a small toy diorama and behave like a real physics playground.

## Design rules
- AI chooses actions, Rapier resolves movement and collision. No guaranteed hits or scripted victims.
- Static scenery is batched, with simple fixed colliders only where relevant. Detail does not need its own rigid body.
- Dynamic props carry mass, angular inertia, material friction and actual contact impulses. Destruction thresholds use measured impact work rather than touching a trigger radius.
- Destructible assemblies release existing bodies or bounded pieces; preserve momentum as far as the simplified fracture model permits.
- Retain the sandbox catalog and live spawning, including neutral weapons, on every map. Maps are selectable and resettable.
- Keep major features gated by automated regressions. Visual feel, device performance and chaotic multiplayer scenarios still require playtesting.

## Timber Fort — first playable prototype
Warm dirt yard, pointed palisades, low front fence for the camera, team-colored banners, paired watchtowers, central gate, side decks, timber ramp, crates and barrels. The main yard is the current navigable fight zone.
Signature gimmick: three heavy logs lashed on a slope. Significant physical impacts accumulate stress; lashings snap and the same three bodies roll under gravity. They can injure either team if they collide hard enough. Crates fracture into four physical wood pieces, inheriting the parent velocity field. Static structures stay intact. Limit debris to 24 and total props to 64.
Next: better timber detail and lighting, climbable ramps/decks with elevation-aware gait and pathfinding, optional pushable gate.

## Castle Courtyard
Stone courtyard, crenellated walls, two towers, gatehouse, banners, grass and low stone cover. Wide central engagement and two flanking routes.
Signature gimmick: a cartoon cannon activated by a physically contacted lever. A visible fuse and sound telegraph the shot; a simulated projectile flies along a trajectory, can miss, collide with props or knock a Wobbler away. Optional breakable wooden barricades. A direct high-energy collision should be devastating, but avoid scripted targeting or guaranteed damage. Tower access depends on multi-level navigation.

## Sunstone Canyon
Orange cliffs, terraces, dusty clearing, low-poly cactus clusters, wooden ramps and rock arches.
Signature gimmick: breakable rock stacks and movable boulders on slopes. Cactus spines use local physical contact, an impulse/pressure threshold and a short cooldown; brush contact should not endlessly drain health. Alternate paths around hazards.

## Sky Islands
Grassy floating rock islands, narrow bridges, ruined arches and wide sky. Readable silhouettes and clear drop edges.
Signature gimmick: ropes/planks can break after accumulated physical load, bridge bodies swing or fall, and fighters can be knocked off islands. Pathfinding must understand disconnected surfaces and bridge state before AI battles are enabled here.

## Milestones
1. Timber Fort ground-level prototype + bounded destruction.
2. Elevation-aware foot support, ramps, navigation graph, edge safety.
3. Combat audio and environmental cues; test on mobile and desktop at increasing entity counts.
4. Castle, then Canyon, then Sky Islands; one unique mechanic per map before expansion.
5. Arena builder with reusable validated static modules and bounded dynamic assemblies.
