# Timber Fort — active milestone backlog

Owner direction: finish the reference-based physical foundation before polishing individual models. Keep incremental commits, automated regression coverage, real browser inspection, and a stable review alias. Major unagreed visual/gameplay changes require a render and explicit approval. Do not equate passing tests with complete visual fidelity.

Status: [x] verified for the stated scope; [ ] open; BLOCKED = approval or unavailable evidence. A task is complete only with its acceptance evidence. Update this file and CURRENT.md in the same checkpoint.

## Completed, with scoped evidence
- [x] TF-01 — Terrain continuity, moderate leveling and foot support: welded shared terrain, slope/foot regression suite.
- [x] TF-02 — Baseline collision coverage: stumps, axe, rock hulls, structural rails, beams, roots and log bundles; direct Rapier contact tests.
- [x] TF-03 — Ground vegetation and scenery: attached ivy, rooted trees, batched grass, visual-only surrounding hills; geometry/root tests.
- [x] TF-04 — Initial supply placement: 22 crates/barrels checked for penetration and drift.
- [x] TF-05 — Gallery structural clearance: six level gallery corridors and four graded transitions, actual collider rays and capsule probes.
- [x] TF-06 — Physical gait on all three yard ramps: six isolated ascent/descent routes, 181-test checkpoint c689c54. Planner was deliberately bypassed in this test.

## Task queue — ordered execution
- [x] TF-07 — Elevation-aware AI routing (9cee6ff). Six real ascent/descent routes, two disconnected-gallery routes via yard, floor-aware pursuit and no scripted hits across floors, 184/184 full regressions + sequential benchmark + TypeScript + Vite. Chromium click test selected actual y=3.25 deck and y=-.127 terrain; marker retained the clicked surface. Scope: static connected gallery graph and ground A*, not generalized navmesh or dynamic-obstacle detours on elevated decks. Full browser battle and device performance remain TF-11/12.
- [ ] TF-08 — Foreground composition. BLOCKED: single-bridge study on art/foreground-preview needs explicit approval before removing a crossing. Preserve existing bridges meanwhile. Acceptance: same-camera render closer to original, shed/creek/bridge clearances and traversability.
- [ ] TF-09 — Remaining reference alignment: compare landmark inventory and projected anchors (towers, gate, galleries, mine, rocks, crane, waterfall, camp, workshop, bridges, fence, paths, trees); correct small mismatches, log any deliberate deviation. In progress: [projected anchor inventory and reference comparison](TIMBER-REFERENCE-AUDIT.md); major remaining discrepancies isolated to foreground and boundary landmarks.
- [ ] TF-10 — Complete solid/cosmetic classification and overlap sweep: each playable substantial object has appropriate collider; decor, fabric, distant scenery intentionally nonphysical; check support and penetrations, including intentionally joined pieces, with actual shape queries and visual inspection. In progress: ba80fcd adds four roof hulls and nine mine stone hulls; all substantial gray rocks touching playable slab now pass hull coverage regression, and 52 mesh-to-collider ray samples pass.
- [ ] TF-11 — Browser gameplay validation: actual sandbox interaction, spawn/drag, fight, ground/ramp travel, traps, pickup, corpse retirement and mobile-sized viewport. No claim about real-device FPS without real-device evidence.
- [ ] TF-12 — Final performance gate: sequential benchmark and browser telemetry, compare matched conditions; preserve simulation quality; investigate material regressions.
- [ ] TF-13 — Final acceptance and deployment: all unblocked tasks closed, explicit decision on TF-08, final same-camera render compared with reference, full build green, documented known limitations, merge tested PR to develop and assign review alias. Owner reviews the complete milestone. Never claim mathematical 1:1 unseen geometry from a single image.

## Workflow for future owner prompts
1. Translate the prompt into numbered tasks, dependencies, scope and measurable acceptance criteria. Owner approves the plan; already approved small corrections can proceed without repeated confirmations.
2. Execute in order on a feature/fix branch. Reproduce defects first, write regression tests, then fix and rerun. Use actual browser renders where relevant.
3. Record completion evidence (commit, tests, render, benchmark) here; leave failed/unverified tasks open. Do not treat a temporary sandbox edit as a committed result.
4. Save tested checkpoints to Git, update CURRENT.md, keep PR current; if a turn/session ends, resume from this backlog, not chat memory.
5. For major new design decisions show an isolated preview before merging. Never change stable review deployment until release gates pass.

## Owner-reported defects (v0.9.15)
- [x] TF-14 — Dragging beyond central Grid bounds in Timber. Fixed in 2e00a8a: arena-aware ±19.85 m target bounds, terrain/deck ray picking and camera-relative wheel depth. Rapier tests confirm moving crate and torso beyond old ±10.5 m limit. Chromium touch emulation selected a crate at x=12 and moved target to x=17.29; physical body moved beyond original limit. Real device confirmation pending.
- [x] TF-15 — Large striped dark terrain patch on mobile. Disabled yard and creek self-shadow casting while retaining received object shadows. Chromium before/after comparison at 393×852 touch viewport shows striped terrain shading removed; actual owner device verification pending. Full 189/189 suite and build passed.

- [x] TF-16 — Editor input (1e81ebe): removed viewport-click spawning, F confirms on desktop; touch tap selects location and explicit Place button confirms. Left drag orbits while placing, RMB free-look, MMB pan, WASD movement, Shift boost, scroll zoom; Q/E rotate placement, R/T altitude. 191/191 tests and build passed; real Chromium desktop and touch-emulated input tests passed on Grid. Owner device and full Timber browser validation pending.

- [x] TF-17 — Coplanar tower/gallery box faces (3c29c9b): subtract overlapping coplanar polygons before batching, later plank color wins. Physical geometry unchanged. Area/color regression and same-camera Chromium render passed; remaining non-box or device-specific artifacts require further evidence.
- [x] TF-18 — Extreme grab stability (3c29c9b): retain total grab force, distribute excess local impulse across rig; emergency velocity caps and anchor repair only for divergent states. 1,800 stress ticks grabbing head/hand/foot, deliberate 4m joint divergence and existing one-hand lift test pass. Before fix head stress recorded 2.09m gap and 144m/s; tested after gap <.481m with no nonfinite poses. Not a guarantee of zero transient stretch or actual device FPS.
- [x] TF-19 — Fixed elevated deck contact damage (3c29c9b): fixed bodies classified as static support; normal-based floor/side impact rules. Previously reproduced 25 impacts and zero HP on deck; now 1,000 ticks with 100 HP, zero hits, actual traversal. Hard fall and fixed-wall hit regressions pass.

- [x] TF-20 — Softer worn yard (ff565fd): shared path distance for paint and physical height, mild compacted paths; yard range .686m, max axis slope .290, 638 nonflat vertices. Creek, bridges and distant hills unchanged. All navigation tests, 197-test build and sequential perf pass. Reduced range ceiling and maintained meaningful uneven-walk variation (.115m measured, .10m minimum).
- [x] TF-21 — Restore mobile placement (ff565fd): catalog selection scrolls to viewport on coarse pointer, touch tap places immediately, swipe and multi-touch do not trigger placement; PC click still does not place, F remains confirmation. Actual Chromium touch Timber tap and swipe tests pass. Owner device verification pending.
