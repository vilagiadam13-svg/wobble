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

## Timber Fort art direction — review one checkpoint at a time
Reference: user-provided faceted logs with flush pale end grain, and upper-right timber arena concept. Keep geometry restrained, materials coherent and silhouettes clear. Avoid inset caps, protruding growth rings and arbitrary geometric decoration.
1. Log asset and full-map lighting/shadows (v0.8.1).
2. Consistent timber material palette and palisade module.
3. One tall watchtower with braced supports, layered roof and cloth banner.
4. Walkways and ramps, connected to the watchtower; verify traversal separately.
5. Gate and fencing, structural details.
6. Crate/barrel/stone asset pass.
7. Terrain surface and vegetation.
8. Sky and distant landscape.
9. Torches and environmental lighting details.
10. Final cohesive art/performance pass.
Review each in-engine checkpoint before moving on. Use WebGL PBR, prefiltered environmental reflection and bounded shadow maps; no claim of Unreal Nanite or ray-tracing support. v0.8.1 changes no physics, log mass, collision shape, map layout or controls.

## v0.8.2 — Feedback pass: timber traps and fracture
Crates use six thin compound wooden panels, with a matching mesh before and after breakage. Seeded corner connections produce four to six fragments, with conserved mass and inherited rigid-body velocity. The debris cap remains 24. Frame and nail surfaces are separated to avoid z-fighting. Closed ropes wrap the log bundle; the higher, steeper ramp and heavier logs increase gravitational impact energy. Two physical hinged red levers release the log bundle or a suspended gravity-powered ram; strong direct impacts can also release them. Neither trap targets a team or guarantees a hit. Reset arena to rearm them. Tower and landscape art are deferred to their own review checkpoints.

## v0.8.3 — Heavy Timber (supersedes the v0.8.2 trap layout)
Remove both levers and the swing ram completely. Five logs, each 250 kg, are arranged as a close-packed 3+2 stack. Fit the ramp supports to its underside. Click any lashed log in grab mode to release, or strike the stack to accumulate collision work. Released ropes split, recoil, fall and fade in less than a second; they are visual-only. Heavy dynamic-object injury accounts for connected rig mass and measured collision work, allowing severe hits above the old 42 HP limit without proximity kills. Ordinary collision injury, crates, existing lighting and other art remain unchanged. No promise of a fixed kill probability; balance and pinned-body crushing remain separate review topics.

## v0.8.4 — Timber Impact
Raise and lengthen the ramp, position the five-log bundle at its crest, and retain the 250 kg mass per log. Actual ground contact impulses produce small volumetric dust bursts and flying dirt; moving logs produce occasional dust puffs while grounded. No extra damage or force from cosmetic effects. Two capped instanced batches, no particle rigid bodies. Distance-attenuated camera translation shakes briefly on strong ground impacts only and is suppressed during dragging. Effects clear on arena reset.
