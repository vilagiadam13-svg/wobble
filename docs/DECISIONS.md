# Engineering decisions

## ADR-001 — Single integration branch (2026-12-16)
Status: adopted for development. Main release merge remains owner-controlled.
Context: main was 354 commits behind the last verified map review; numerous historic branches made handoff ambiguous.
Decision: develop starts at the tested v0.9.11 commit 6e37686; focused task branches integrate there. Main is reserved for owner-approved releases. Preserve prior history and the current review alias.
Consequence: agents have one base and an explicit review gate; main remains older until the owner approves integration.

## ADR-002 — Physical terrain, not visual-only bumps (2026-12-16)
Status: implemented in v0.9.11; owner playtest pending.
Decision: match render and collider triangles, weld terrain seams, correct internal edges, sample shoe footprints and gate support on real upward contacts.
Consequence: terrain modifications require traversal/penetration regressions. No flat hidden floor or kinematic workaround.

## ADR-003 — Incremental modularity
Status: adopted.
Decision: keep the current TypeScript/Three/Rapier codebase and fixed simulation step. Extract boundaries when concrete repeated use cases arise, not speculative frameworks.
Consequence: maintain the physics sandbox and build reusable map/weapon features in small tested increments.

## ADR-004 — Separate corpse and loot lifecycle (2026-12-16)
Keep small numbers of dead rigs physical. At eight corpses, seeded randomized retirement drains to six; sink with collision disabled only after selection and never while grabbed. Do not despawn loot with its former owner: transfer existing weapons into loose slots; if the bounded pool is full, defer retirement. Future armour can use the same explicit loot policy. Do not conflate visual corpse animation with living physics. No item cleanup mechanic in this milestone.

## ADR-005 — Grounded arcade locomotion instead of pure reciprocal stance forces (2026-12-16)
Owner reported repeated inability to walk on natural terrain. New regressions reproduced severe failures at 25–35 degrees. Use separate surface-frame/landing/traction helpers, slope-oriented ankles, footprint sampling, crouched steep stance and bounded external support/traction only with physical contact. Keep dynamic bodies, collisions, ragdoll defeat and knockback. No hidden flat collider or teleporting living rigs. The approach is inspired by the documented Landfall physics-animation components (Game Developer, 2018), not copied proprietary code: https://www.gamedeveloper.com/design/how-landfall-games-finds-the-fun-in-physics-engines . Scope: natural ground and tested slope transitions; do not claim arbitrary surfaces or complete multi-level pathfinding.

## ADR-006 — Shared, rate-limited navigation snapshots and heap-based A* (2026-12-16)
Owner reported severe frame-rate collapse with approximately ten active Wobblers in AI combat. A sequential benchmark separated AI/controller, physical-contact capture, Rapier world step, post-combat/destruction and cleanup. The previous navigation path rebuilt static arena and corpse obstacles independently for every controller on every fixed tick and used a linear scan of the open A* set. Cache static obstacles once per world; share dynamic prop/corpse snapshots at 10 Hz; use a binary heap and local obstacle index for segment tests. Keep exact segment collision checks, the 60 Hz simulation and physical collision responses. Do not trade away ragdoll quality or remove physical contacts to mask cost. The build now includes a sequential 2/10-unit Grid/Timber benchmark; browser rendering is separately instrumented because headless physics timings cannot establish GPU/frame performance.
