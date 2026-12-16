# Current checkpoint — start here

Version: 0.9.13
State: implementation — terrain locomotion overhaul after owner reports persistent slope failure
Updated: 2026-12-16

## Branch and deployment
- Integration base: `develop` (created from the last verified review commit). New tasks branch from its latest head. Consult Git for the actual head.
- Stable release line: `main`, currently still at 9434d6995c9047ab9241fd54aa9701a6b6eadbee (pre-map). Do not merge automatically.
- Last verified gameplay review: commit [21cddd4](https://github.com/vilagiadam13-svg/wobble/commit/21cddd43d76b8928c61916cb7352e12908549aa4) on `develop`, merged PR #4 (`feature/corpse-retirement`). Previous rollback checkpoint: 6e376862775f2d9084f4e35d1cf146d9d984f952.
- Review URL: https://wobble-warfare-review.vercel.app/ragdoll.html
- Deployment ID: dpl_Bm6gpjaRG4DX7pmsFoAUEgCF8gBN. Vercel READY; alias assigned. Verify live SHA before each new review. Documentation-only commits need not replace the live build.
- GitHub Actions push and PR checks for 0ac8294: success. Vercel build of 21cddd4: 157/157 tests, TypeScript and Vite passed.

## What is implemented
Browser-based Three.js / Rapier physics sandbox with active ragdolls, procedural gait and recovery, combat, teams, Thunder Bat, Spring Fist, dynamic props, crate fracture and five 250 kg log trap. Grid arena and Timber Fort are selectable. Debug UI only, original game presentation still ahead.

Timber Fort is a reference-driven 40 x 40 m blockout, not finished art. Natural terrain is shared between physics and render geometry; welded collision mesh, internal-edge correction, rounded shoe colliders, lower-leg CCD, footprint-aware spawn and swing clearance. Both bridge crossings remain. Layout work is paused.

## Verified / not verified
- Owner reports v0.9.12 still cannot traverse uneven ground reliably, including very gentle inclines. v0.9.13 targets the actual support controller; previous passing tests are insufficient for acceptance. Baseline reproduction 898acc8: five failures including 25° uphill (0.35m), 35° uphill (0.04m), and downhill navigation freeze. Candidate 050dac6 passed 165/165: 3°, 12°, 25°, 35° uphill; 25° downhill; 25°/35° side slopes; real sandbox spawn/turn/combat and existing terrain regressions. Further transition and downhill checks in progress. No browser validation yet.
- v0.9.12: seeded adaptive corpse cleanup triggers at eight corpses, retains six, slowly sinks up to two at a time; mouse-held corpses excluded. Retired bodies lose contact before animation. Both weapon types retain rigid body identity; full loose-item pool defers retirement. Tests verified non-FIFO selection (slots 1 and 7 for seed 42), gradual descent, actual removal of 30 rigid bodies and 28 joints, reuse of freed unit slots, navigation clearance, preservation of weapon charge and toggle behavior. Visual playtest not yet run.
- Physics regression suite: 157 passed at review SHA (151 prior tests plus six corpse-cleanup tests). Four directed terrain walking routes; no persistent deep penetration. Three isolated frames with conservative shoe-corner penetration > 7.5 cm in 3,635 steps. AI battle regression: both fighters moved and landed actual hits; max consecutive deep penetration 0. Existing bridge, weapons and trap tests passed.
- Browser visual inspection, touch/device testing and actual performance: **not verified by the assistant**.
- Owner reported feet stuck underground in v0.9.10. v0.9.11 addresses this; do not mark resolved by owner until feedback confirms.
- Full elevation-aware multi-level AI, all prop/scenery intersections, visual 1:1 composition, final art and multiplayer are incomplete. One reference image is in the project conversation; the actual image is not checked into this public repository.
- No npm lockfile currently tracked; exact direct dependencies are pinned, but transitive reproducibility is not guaranteed. Add a generated lockfile using Node 22/npm in a separate tested tooling change.

## Next action
1. Owner playtests the current review build: create at least eight defeated Wobblers and observe random sinking, remaining bodies and loose weapon pickup; also verify uphill/downhill movement, shoes and bridge transitions; try mobile if available.
2. If a physics defect persists, reproduce and isolate it in a new `fix/` branch from `develop`; no further map changes yet.
3. Only after movement is accepted, return to reference layout: compare same camera and resolution; prioritize creek/bridge arrangement, mine/waterfall location, overlapping structures and coherent terrain seating. See [Timber foundation](timber-foundation.md).
4. Keep final art, broader maps and multiplayer for later milestones.

Architecture: [ARCHITECTURE.md](ARCHITECTURE.md). Workflow: [DEVELOPMENT.md](DEVELOPMENT.md). Historic implementation notes: [README](../README.md), [arena design](arena-design.md), [Timber foundation](timber-foundation.md). Earlier notes may describe superseded implementations.
