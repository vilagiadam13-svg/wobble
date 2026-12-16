# Current checkpoint — start here

Version: 0.9.15
State: Timber physical foundation pass — candidate; reference reconstruction not yet complete
Updated: 2026-12-16

## Branch and deployment
- Integration base: `develop` (created from the last verified review commit). New tasks branch from its latest head. Consult Git for the actual head.
- Stable release line: `main`, currently still at 9434d6995c9047ab9241fd54aa9701a6b6eadbee (pre-map). Do not merge automatically.
- Last verified gameplay review: commit [a6f89a9](https://github.com/vilagiadam13-svg/wobble/commit/a6f89a964c0cb77fa1ee94ea1658490a392231ab) on `develop`, merged PR #6 (`perf/ai-simulation-budget`) after PR #5 terrain locomotion. Previous rollback: 21cddd43d76b8928c61916cb7352e12908549aa4.
- Review URL: https://wobble-warfare-review.vercel.app/ragdoll.html
- Deployment ID: dpl_FUVRhwuES4yLdG76BgGcvHTSW35F. Vercel READY on exact develop SHA a6f89a9; `wobble-warfare-review.vercel.app` reassigned to v0.9.14. Verify live SHA before each review.
- GitHub Actions PR check for 01c4700: success. Vercel build of a6f89a9: 167/167 tests, sequential performance benchmark, TypeScript and Vite passed.

## What is implemented
Browser-based Three.js / Rapier physics sandbox with active ragdolls, procedural gait and recovery, combat, teams, Thunder Bat, Spring Fist, dynamic props, crate fracture and five 250 kg log trap. Grid arena and Timber Fort are selectable. Debug UI only, original game presentation still ahead.

Timber Fort is a reference-driven 40 x 40 m blockout, not finished art. Natural terrain is shared between physics and render geometry; welded collision mesh, internal-edge correction, rounded shoe colliders, lower-leg CCD, footprint-aware spawn and swing clearance. Both bridge crossings remain. Layout work resumed at owner request. This pass targets grounded landmarks, collider coverage, subtle yard leveling and batched grass.

## Verified / not verified
- Owner reports v0.9.12 still cannot traverse uneven ground reliably, including very gentle inclines. v0.9.13 targets the actual support controller; previous passing tests are insufficient for acceptance. Baseline reproduction 898acc8: five failures including 25° uphill (0.35m), 35° uphill (0.04m), and downhill navigation freeze. Candidate 050dac6 passed 165/165: 3°, 12°, 25°, 35° uphill; 25° downhill; 25°/35° side slopes; real sandbox spawn/turn/combat and existing terrain regressions. Final suite 167/167: eight measured slope routes through 35° (including downhill and cross-slope); all ended balancing and both feet lifted during traversal. 35° downhill reached 5.08m in 20s, slower than other routes. Real connected flat/slope mesh: 12.05m horizontal travel, zero persistent shoe penetration, 1002/1076 frames balanced. Real sandbox battle reached 2.09m separation and registered physical hits. Browser and mobile playtests remain unverified.
- v0.9.12: seeded adaptive corpse cleanup triggers at eight corpses, retains six, slowly sinks up to two at a time; mouse-held corpses excluded. Retired bodies lose contact before animation. Both weapon types retain rigid body identity; full loose-item pool defers retirement. Tests verified non-FIFO selection (slots 1 and 7 for seed 42), gradual descent, actual removal of 30 rigid bodies and 28 joints, reuse of freed unit slots, navigation clearance, preservation of weapon charge and toggle behavior. Visual playtest not yet run.
- Physics regression suite: 167 passed at review SHA (157 previous plus ten slope/transition/battle tests). Four directed terrain walking routes; no persistent deep penetration. Three isolated frames with conservative shoe-corner penetration > 7.5 cm in 3,635 steps. AI battle regression: both fighters moved and landed actual hits; max consecutive deep penetration 0. Existing bridge, weapons and trap tests passed.
- Browser visual inspection, touch/device testing and actual performance: **not verified by the assistant**. Owner reports ~5 FPS when around ten Wobblers enter AI combat. This is the current highest-priority defect. `scripts/performance-scaling.mjs` now runs sequentially in the build. With ten Wobblers on Timber, two sequential runs measured 4.676–5.586 ms per fixed tick (p95 6.911–8.101 ms); AI/controller 1.192–1.467 ms, world + snapshots 2.024–2.287 ms, physical-contact capture 0.564–0.695 ms, post-combat/destruction/cleanup 0.807–0.918 ms, navigation 0.046–0.066 ms. Before the change, each controller rebuilt static and corpse obstacle arrays every tick (1,085 builds in 120 measured ticks). Now static map obstacles build once per world, and one shared dynamic prop/corpse snapshot refreshes every six simulation ticks (20 refreshes per 120 ticks). A* uses a binary heap and local spatial indexing for segment tests. The build runs this benchmark sequentially after 167 unit/regression tests. A Vercel build-runner sample measured 9.846 ms/tick (p95 15.14 ms) for 10 Timber Wobblers; this is server-side simulation only, not the owner's browser. Local FPS is not yet verified. Live UI exposes AI, contacts, world, post, sync and draw timings; Draw is CPU renderer submission, not GPU timer-query time. Browser FPS is not yet verified. Live UI now exposes AI, contacts, world, post, sync and draw timings.
- Owner reported feet stuck underground in v0.9.10. v0.9.11 addresses this; do not mark resolved by owner until feedback confirms.
- Full elevation-aware multi-level AI, all prop/scenery intersections, visual 1:1 composition, final art and multiplayer are incomplete. One reference image is in the project conversation; the actual image is not checked into this public repository.
- No npm lockfile currently tracked; exact direct dependencies are pinned, but transitive reproducibility is not guaranteed. Add a generated lockfile using Node 22/npm in a separate tested tooling change.

## Physical foundation audit (v0.9.15)
- Newly tagged solid landmarks use the same visual pose and size for collision; stumps use cylinders, landmark rocks use matching convex hulls. Bridge posts/ropes, gallery rails, shed roof, crane stone, axe and waterwheel are physical. Small foliage, cloth and distant scenery are non-solid by design. Planar navigation ignores elevated rails and bridge rails to preserve crossing lanes; full elevated AI remains incomplete.
- Ivy uses ray intersections on the rendered rock geometry. Grass is one static mesh, capped at 4,500 triangles, avoiding paths, water, structures and initial props. Yard height amplitude reduced while retaining shared render/collision triangles. No background hills yet.
- Reference image inspected again. Remaining: actual same-camera render inspection, complete structure/prop clearance audit and exact landmark positions; not 100% complete. Browser performance not verified.

## Next action
1. Owner opens v0.9.14 preview with 10 Wobblers in AI combat and reports FPS plus AI, Contacts, World, Post, Sync and Draw timings. If FPS remains low while simulation and CPU draw timings are low, profile GPU/browser rendering next.
2. If a physics defect persists, reproduce and isolate it in a new `fix/` branch from `develop`; no further map changes yet.
3. Only after movement is accepted, return to reference layout: compare same camera and resolution; prioritize creek/bridge arrangement, mine/waterfall location, overlapping structures and coherent terrain seating. See [Timber foundation](timber-foundation.md).
4. Keep final art, broader maps and multiplayer for later milestones.

Architecture: [ARCHITECTURE.md](ARCHITECTURE.md). Workflow: [DEVELOPMENT.md](DEVELOPMENT.md). Historic implementation notes: [README](../README.md), [arena design](arena-design.md), [Timber foundation](timber-foundation.md). Earlier notes may describe superseded implementations.
