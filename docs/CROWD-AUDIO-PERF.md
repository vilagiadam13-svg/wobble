# Timber crowd snapshot profile (#88)

Tested against combined checkpoint `f28275f`, at 1280×800 CSS viewport and 75% render scale with the game's stock shadows on. This is Chromium on software WebGL, not device FPS or GPU time. Both runs enter the actual play page and enable audio. The audit uses the game's placement validation at deterministic points (8 red, 8 blue, with mixed unarmed, Footmen, Ram, Thunder, Spring and Bowman), warms up 60 ticks, then measures 240 at exactly 60 Hz simulation. It submits a frame every 12 steps to separate fixed-step CPU from the software renderer. This is a fixed-step profile, not a measure of the live frame clock or dropped simulation seconds. No production settings, time step, quality, collision or audio budgets changed.

Run with Vite listening on loopback and a locally installed Chromium/Playwright:

```sh
AUDIT_URL=http://127.0.0.1:4173 CHROMIUM_PATH=/path/to/chromium \
CROWD_PROFILE=/tmp/crowd.cpuprofile CROWD_TRACE=/tmp/crowd.json \
node scripts/browser-crowd-audio-perf.mjs
```

| Measurement | Before | Pose readback pass |
| --- | ---: | ---: |
| Fixed-step mean (ms) | 7.676 | 6.933 |
| Fixed-step p50/p95/p99 (ms) | 6.8 / 14.3 / 18.3 | 5.9 / 13.0 / 16.6 |
| Fixed steps over 16.7 ms | 6 / 240 | 3 / 240 |
| Full world mean (ms) | 4.398 | 4.123 |
| Rapier mean (ms) | 2.791 | 2.612 |
| Chromium CPU samples: total Rapier translation + rotation (ms) | 166.1 | 131.2 |
| WebGL submission p50/p95 (ms) | 2.1 / 311.5 | 2.1 / 364.5 |

These are single matched browser captures. Rapier and unrelated contact timing also changed, so do not ascribe the full fixed-step delta to one JS pass. Software WebGL remained the inconsistent bottleneck. Crowd audio capture, collection and gait were each below 0.1 ms/tick in both runs. Both actually played footsteps, armor, bow, and Thunder cues; asynchronous audio admission counts need not be identical in a rapid profiling run. Physics traces were byte-identical across twenty 12-tick checkpoints (all 240 rig-part positions, fighter HP, combat counters, corpse and prop counts; SHA256 `62c743829d031f2ccae618d73de960d91340d5c10632473b9b012415c9143760`). Both finished at this sampling horizon with 16 still alive, 240 awake rig parts, 224 anatomical joints, 27 props and no integrity repairs.

The optimized pass reuses the already-required fresh pose snapshot for the integrity check and reported anchor gap. A 16-fighter healthy frame avoids up to 448 translation and 448 rotation fetches through Rapier's JS/Wasm bridge and one full anchor transform pass. The rare divergent rig still follows the original ordered re-seating and is re-snapshotted before measurements publish. Targeted tests check raw poses and gaps for healthy and explicitly separated rigs; the latter also checks that the peak telemetry never includes the pre-repair pose. Live frame slow-down, real devices, an active/dead split and log/crate chaos remain separate #88 follow-ups.

## Directed controller gaze
In eight active fighters with eight existing limp rigs on Timber, the same
480-tick test produced 3,507 gaze updates. Head translation reads inside those
updates dropped from 56,112 to 3,507. The pelvis/health/ground trace hash, contact
counts and 20 hits were unchanged. Goal-directed walking and boxing bypass
unused nearest-head lookups; idle looks preserve nearest order, tie behavior,
and smoothing. This measures a narrow query count, not FPS.

## Batched flight arrows
With 48 visible arrows, including 24 actually lodged, the isolated WebGL view
needed 240 arrow draws before and 3 after. 3,276 scene triangles in both shots,
and identical screenshots. Clearing arrows restored the two background draws.
Only flying/lodged visuals changed; body, trajectory and damage all stay in the
same real projectile simulation.

## Batched flight toys
12 airborne Powder toys, six showing a warning halo, rendered with 10 toy
draws instead of 54; scene triangle count stayed at 4,188 and before/after
pixels matched. Warning halos retain individual ordering. Normal browser
combat separately exercises the same cue timing, visible explosion puff,
and damage as before. No device FPS claim.

## Fight through eight actual knockouts

Run `scripts/browser-crowd-corpses-audit.mjs` against a local Vite server for
the native mouse and touch stress cases. Four real 8v8 matches on Grid and
Timber continue until at least eight physical corpses coexist with living
fighters. Optional sinking is disabled in this audit, but genuine void
retirement stays enabled. The output shows actual physical contacts,
integrity repairs, and scene draw counts. It does not report FPS on any
laptop or phone, and the fixture never fabricates a knockout.
