# Architecture map

Runtime: TypeScript + Three.js + Rapier 3D, Vite, Node 22 for builds/tests. Fixed-step 60 Hz simulation. No backend or multiplayer networking yet.

| Area | Source | Tests / notes |
| --- | --- | --- |
| App entry, controls, spawn, simulation order | src/ragdoll-main.ts, src/sandbox-catalog.ts, src/sandbox-config.ts | sandbox-editor, interactive-sandbox, team-battles |
| Physics world, bodies, joints, supports, lifecycle | src/ragdoll.ts, src/clock.ts | ragdoll, clock, passive-death |
| Corpse lifecycle and retirement | src/corpse-cleanup.ts, src/boxing.ts, src/ragdoll.ts | corpse-cleanup, passive-death, weapon-pickup |
| Active posture, gait, recovery | src/active-ragdoll.ts, src/terrain-locomotion.ts | active-ragdoll, combat-mobility, natural-terrain, terrain-foot-contact, slope-locomotion |
| Navigation, obstacle avoidance | src/arena-navigation.ts | arena-polish, combat-mobility, timber-terrain |
| Combat, damage, team targeting | src/boxing.ts, src/physical-contacts.ts | boxing, team-battles, physical-contacts |
| Weapon bodies and rendering | src/thunder-bat.ts, src/spring-fist.ts, corresponding model files | thunder-bat, spring-fist, weapon-pickup |
| Map layout and shared terrain | src/arena-layout.ts, src/reference-anchors.ts, src/timber-terrain.ts | reference-*, timber-foundation, natural-terrain, terrain-foot-contact |
| Map visuals and lighting | src/arena-map-model.ts, src/reference-ground.ts, src/reference-landmarks-detail.ts, src/arena-lighting.ts | reference-*, log-art |
| Dynamic props and destruction | src/arena-destruction.ts, src/arena-prop-models.ts, src/crate-shell.ts | timber-fort, timber-effects |
| Scene rendering, picking, interpolation | src/ragdoll-view.ts, src/grab.ts, src/sandbox-preview.ts | interactive-sandbox, arena-polish |
| Character cosmetics | src/personality.ts, src/wobbler-eyes.ts | personality, expressive-eyes |
| Independent Physics Lab | src/main.ts, src/physics.ts | physics |

Test filenames are in tests/ with .test.mjs suffix. Entry pages: index.html and ragdoll.html. Source is authoritative; site.tar.gz.b64 is historical, not a build input.

## Simulation data flow
Input/AI goal -> ActiveRagdollController -> bounded joint motors and impulses -> RagdollLab.step -> Rapier contacts -> damage/destruction -> interpolated render snapshot. Combat uses real contacts, not scripted success. Grid and Timber share controller behavior; map-specific collision and support queries live in RagdollLab.

## Terrain contract
timber-terrain.ts owns mesh samples and terrainHeight. Render uses the matching yard/creek meshes; collision uses a welded union of the same triangles. Arena blocks carry transform and physical dimensions; walkable top surfaces feed supportHeight. Foot landing/clearance uses footCentreHeight. If terrain/layout changes, check render/collision agreement, spawn footprints, both bridge transitions and walking/AI regressions. Do not add a competing terrain surface.

## Extension boundaries
Keep new map definitions and reusable props separate from combat rules. Add new weapons as physics assemblies with distinct contact rules, not special cases scattered across UI. Refactor only when a second actual use case justifies it. Keep renderer presentation separate from physics truth. No generalized ECS, networking or framework rewrite without a defined requirement and migration plan.

## Terrain locomotion controller (v0.9.13)
The terrain-specific layer computes a local surface frame from shared support heights, plans footprint-aware slope-aligned landing targets, and generates a capped tangent-plane velocity correction. The active controller converts these targets to joint motor and reciprocal swing impulses. On steeper surfaces it shares part of the reciprocal vertical support with an explicitly arcade-tuned, grounded external impulse applied to pelvis/torso; cross-slope gravity compensation reduces uncontrolled sliding. These assists require real load-bearing foot contact, do not set transforms or velocities, and are disabled during grabs, recovery, stagger, or high-speed displacement. Flat Grid retains its existing controller. Navigation avoids phantom obstacles in isolated test fixtures and can escape overlapping clearance zones. Full multi-level deck navigation is separate work.


## AI navigation performance contract (v0.9.14)
The ground-plane planner shares one obstacle snapshot across all controllers for a physics tick. Static Timber geometry is built once per Rapier world; moving props and corpse footprints refresh every six fixed ticks (10 Hz). A* uses a binary min-heap and an obstacle spatial index for exact segment checks, rather than rescanning the entire open set and all obstacles for every edge. The snapshot is invalidated when the lab's Rapier world or arena changes. Do not silently increase refresh frequency per fighter: all controllers in one simulation tick must consume the same snapshot. Full 3D/multi-level navigation remains out of scope.

## Timber layered gallery routing
`reference-galleries.ts` defines graded transitions. `gallery-navigation.ts` builds a small static centerline graph and precomputes shortest node paths. The planner projects the current physical support plane and target height onto this graph, follows connected deck edges, and uses existing ground A* between disconnected gallery portals. `BoxingMatch` keeps pursuit target support heights and gates scripted strikes across vertical separation. Manual goals raycast the actual terrain and walkable colliders. This is intentionally a scoped fixed-map planner, not a general 3D navmesh; moving obstacles on decks and full browser gameplay remain follow-up validation. Ground navigation remains cached and rate-limited.
