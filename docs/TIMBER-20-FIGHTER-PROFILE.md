# Timber Fort: 20-fighter performance baseline

December 18, 2026. **Local Chromium software rendering, not the owner's laptop.** David reported about 13 FPS with 20 visible fighters and 10 while fighting. The current live build is v0.9.235. This diagnostic ran against staged v0.9.246 and does not change settings in the production game.

## Reproduce

Run the development server and launch `scripts/browser-timber-twenty-audit.mjs` with `AUDIT_URL` pointing to its loopback address and Playwright installed. Use `CHROMIUM_PATH` when needed. `AUDIT_CASES` selects a comma-separated subset; the default measures all cases sequentially. `AUDIT_SOFTWARE=0` removes the forced SwiftShader flags for a real accelerated-device run; the tool reports the actual renderer so this can be checked. `AUDIT_TOUCH=1` is a touch browser profile, not a physical phone.

The fixture uses the scheduled game's 8v8 catalog anchors plus four deterministic, legal placements. It starts with 20 of the same kinds, positions, seeds, and camera and drives the real game after a fixed warmup. The built-in 10-second sample reports frame/tick percentiles and lost simulation time. The no-render variant bypasses only rendering; the real physics, controllers, combat, and scene synchronization remain active. Hidden scenery and depth-first sort are diagnostic variants only, not proposed replacements for the map or visual style.

## Observations

| 20-fighter condition | Rendered frames/s | Slow simulation tick | Simulated time in ~10 wall seconds |
| --- | ---: | ---: | ---: |
| Idle, native resolution, shadows on | 3.1 | 9.9 ms | 1.97 s |
| Fight, native resolution, shadows on | 2.2 | 11.2 ms | 1.88 s |
| Fight, native resolution, shadows off | 2.2–3.1 | 9.7–13.2 ms | 1.68–2.10 s |
| Fight, 75%, shadows off | 3.3 | 10.9 ms | 2.67 s |
| Fight, 50%, shadows off | 5.1–5.4 | 10.9–12.3 ms | 4.10–4.22 s |
| Fight, native, scenery hidden for diagnosis | 5.7 | 9.4 ms | 4.23 s |
| Fight, drawing suppressed for diagnosis | 59.7–60.0 loop iterations/s | 8.4–8.8 ms | 10.00–10.02 s |

These are separate wall-time windows, so the faster configurations advance more fight ticks and end in different poses. They are directional evidence, not equivalent frame rates across scene snapshots. The headless renderer still ran genuinely solved fights. Timer queries returned very few samples, insufficient to claim a precise GPU-time breakdown. Front-to-back opaque sorting changed the observed frame rate from 2.7 to 3.2 in one pair, but its single timer sample was worse, so **do not ship it based on this evidence**.

Earlier engine-only testing was different: 20 on Timber averaged 12.76 ms/tick with 21.26 ms p95, and 20 on Grid averaged 5.29 ms with 7.07 ms p95. The engine is not free, but drawing dominates this particular fixed-camera browser run. Hiding scenery helped substantially, yet fighters remained expensive on the software renderer. Turning shadows off alone was not a reliable cure here.

## Next steps

1. Preserve exact visible pixels and physics first. Stage only measured conservative submission wins: the meadow is a shadow receiver, not a caster, so it can keep exact camera culling when shadows are on. Leave the fort's off-camera shadow casters intact.
2. On accelerated hardware, repeat the same fixture at the owner's existing resolution and camera, followed by a fixed contested fight. Measure browser and graphics-driver frame pacing separately from controller, contact, physics and synchronization. Pair every change with the same fixture and check timing, hits and appearance.
3. For crowds substantially larger than 20, keep the full solver for interaction-critical actors, use simple agents in nearby lower-interest regions, and low-rate group movement farther out. Prioritize visible interaction pressure, not distance alone. Transfer velocity, equipment, target state, and hit attribution across tiers without a visible jump; do not make a distant unit impossible to hit. Do not bypass the current cap as a substitute for this design.

## Fixed-view follow-up and shadow-preserving close pass (v0.9.251)

The [fixed-frame audit](../scripts/browser-timber-fixed-frame-audit.mjs) adds a complementary measurement: finish the GPU submission and a one-pixel readback on the **same 20-fighter pose at tick 200**, not separately advancing a faster and slower match. It keeps the positions and camera fixed, warms shaders for each condition, and alternates the order of two sample blocks. The numbers include readback and the browser/driver, so they are not in-game FPS or pure GPU time. Use `AUDIT_SOFTWARE=0` on a real accelerated setup and report the renderer string. `AUDIT_VIEW=yard|gallery` limits the case, `AUDIT_ISOLATE=1` temporarily removes a layer at a time, and `AUDIT_COLOR_PAIR=1` compares the original and compact color submissions with both cached and rebuilt shadows.

- In the fixed yard on the v250 baseline, half the pixel dimensions alone (same 294,019 triangles) reduced median software-rendered finish time from 322.8 to 179.3 ms. Hiding all static scenery for diagnosis alone brought it to 160.0 ms. Removing just fort or the ground-dressing group reduced a second same-pose baseline of 328.5 ms to about 244 ms each. These overlapping stage changes are diagnostic, not proposed art removals.
- The close optimization leaves original fort triangles and core body instances available during the shadow/depth pass and for picking. The color pass uses the already-supported visible subsets and restores the original counts/ranges, including on an exception. Loose prop batching and the existing full overview path are retained. The candidate does not change pixel dimensions, shadow resolution, solver or combat.
- Fixed gallery, software renderer: desktop color triangles 243,208→83,140 with identical pixel checks; median cached-shadow finish 291.6→276.1 ms, p95 326.7→298.3 ms; forced rebuild 324.5→306.9 ms median. Emulated touch at an unchanged smaller viewport: 243,208→85,522 color triangles, 52.6→42.3 ms cached-shadow median and 70.6→68.3 ms forced-rebuild median. Rebuilt touch p95 did not improve (77.5→79.1 ms). Wide yard submissions remained 307,411 triangles and unchanged pixels; timing there varied across repeat blocks and is not an improvement.
- Paired native frame/picking fixtures verified the same WebGL output and drag paths with no repairs. The new [motion replay](../scripts/browser-timber-color-motion-audit.mjs) is a separate comparison between matched real solver ticks and moving camera shots, not a hardware benchmark.

Keep the laptop and physical-phone gates open. The next broad target is the overview: isolate which parts of the visible terrain and shading dominate and measure both idle/fight on an accelerated device before claiming a crowd FPS increase.

## Physical-device recipe (debug, v0.9.252 candidate)

1. Reset Timber, keep the same initial quality and shadows for both samples, and choose **Load 10v10 performance trial**. This uses the same fixed placements as the browser benchmark and preflights every spot without moving the player's objects.
2. With Auto fight **off**, press **Sample 10 seconds** without pressing Run. A fresh trial starts simulation and measurement together at tick zero; keep the tab visible and the camera still.
3. Reset and load again. Switch Auto fight **on**, keep all other settings unchanged and repeat. Save both output lines. They include build, backing-buffer dimensions, WebGL renderer, fixed/moved camera, actual active count, and start tick. A result with a SwiftShader/software renderer or a moved camera must be labelled accordingly.
4. Higher FPS without equivalent simulated wall time is not automatically progress; compare slow-frame and slow-tick values and skipped simulation time as well. Never confuse this accessible browser test with a physical-device run until that result actually exists.

An isolated indexed hills experiment removed roughly 14,600 color triangles in the desktop yard at identical pixels but did not show a reliable win with shadows off (median 319.7→335.2 ms in one paired run). Touch results were slightly better and shadows-on desktop results were mixed. Leave it out rather than promote a triangle count as a wider performance fix.

### Optional engine-only check at the current cap

`AUDIT_CURRENT_CAP=1 npm run test:perf` starts legal plain-fighter formations with 20 and 32 actors on both arenas, warms 420 ticks, measures 240 during actual fights, and exits on a missing combat event or any solver integrity repair. Clothing, audio, browser presentation and GPU are absent; actors can be defeated during sampling. The default 2/10 build check is unchanged. The first controlled Timber observations were 4.8 ms mean / 6.1 ms p95 with 20 starting (16 remained) and 8.5 ms mean / 12.0 ms p95 with 32 initial (31 alive at measurement start, 23 remained). Both gained scored hits and had zero repairs. These are scope-specific, non-hardware-gate figures, not a 32-active-throughout target or evidence for simply raising the cap into hundreds.

For the build that hosts the sample UI, `AUDIT_BUILD=<short commit> CHROMIUM_PATH=<path> AUDIT_URL=http://127.0.0.1:40371 node scripts/browser-device-trial-compiled-audit.mjs` verifies ordinary entry points still hide debugging and that both fixed trial receipts are truthful. The reference v0.9.252 compiled smoke covered idle on desktop and fighting on emulated touch, both with start tick zero, fixed cameras and clean resets. The profiles have different drawing sizes so their FPS must not be compared to one another.
