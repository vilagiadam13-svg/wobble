# Wobble: Timber Fort alpha plan
Updated 2026-12-18 · Prototype, not alpha

The alpha is **one finished map with repeatable, fair, funny physics combat**. Timber Fort is that map. The Physics Grid remains a deterministic test park and does not count as a second content commitment. Treat the live playtest and staged branches as distinct; passing a build does not make it an alpha. This plan specifies work and acceptance, not finished features.

## Decision and ordering

1. **Playability first:** fix blocked/abandoned Juggler throws and confirm readable compact blast physics. Replace synthesized sound assets with authentic licensed sources, starting with the two blasts David rejected.
2. **Impact overhaul:** build the ten small milestones below. Each must leave the game in a testable, reversible state. Do not start the next effect when the previous effect still has artifacts or pressure on frame budget.
3. **Timber completion:** polish encounter spaces, terrain transitions, props, traversal and audio as one coherent map, then stabilize combat variety and placement.
4. **Alpha gate:** run the full checklist at the bottom, gather a real playtest, fix remaining blockers, and only then call it alpha. Beta and prerelease are later separate decisions.

Keep a short changelog for each slice: current build, observed defect, before/after fixture, fallback, known limits, next concrete action. Keep one active slice rather than rotating away when it is hard. If the assigned slice is blocked, prove the blocker, then use an independent item. Continue in the existing 30-minute task while there is authorized work; there is no promise of continuous compute or an infinite loop. Pause when David asks or the scoped alpha work is finished.

## Art direction and research

- **Stylized, restrained, muted red.** A clean hit should read for a moment, not cover the arena. Use asymmetric low-poly splashes and isolated dark cloth marks. Ground marks explain movement, rather than coating the entire map. Eyes and unit silhouettes stay readable. No severing, exposed anatomy, or realism pass.
- **No cartoon combat flashes.** Ordinary impacts use actual contact, recoil and sound; exposed solid hits may add restrained blood. Thunder’s electrical arcs and actual environment feedback stay.
- **The physical contact earns the effect.** Weapons do not emit blood because they swing, glow, or miss. Metal-on-metal, blocked hits, and intact armor get material effects rather than a red cloud. Small non-bladed hits can rely on motion and audio; very heavy exposed hits can earn a small accent.
- Wolfire distinguishes purpose-built effects from the general rigid-body solver in [Detailed physics effects](https://www.wolfire.com/blog/2009/05/detailed-physics-effects/). Its [Overgrowth changelog](https://www.wolfire.com/blog/2011/05/Overgrowth-a131-video-changelog/) shows blood decals as a distinct layer, and its [settings](https://wiki.wolfire.com/Configuring_Overgrowth) expose a blood toggle. Take separate layers and an off switch, not their assets or style.
- The [People Playground developer announcements](https://store.steampowered.com/news/posts/?appids=1118200&enddate=1574008716&feed=steam_community_announcements) record blood decal revisions alongside ongoing physics performance work. For Wobble, treat that as a reason to iterate the visuals alongside crowd tests rather than add simulation bodies.
- Epic's [decal documentation](https://dev.epicgames.com/documentation/unreal-engine/decal-materials-in-unreal-engine?lang=en-US) describes screen-size fading and overlap management. Adapt the principle to batched Three.js marks instead of importing an Unreal render architecture.
- **Audio post-feedback:** only high-quality recorded or publicly licensed non-synthetic source audio. Do not synthesize new percussion or waveforms. Editing, trimming and mixing verified recordings preserves their provenance. Record artist, source, permission, actual file format, and the edits for every new take. Do not promote “well-reviewed” to a substitute for actually auditioning it at gameplay volume.

## Ten buildable impact milestones

| Stage | Work | Pass condition |
|---|---|---|
| 1. Event contract | Expose a render-facing confirmed-hit record with victim/part identity, solved world point and normal, contact class and severity. Reuse existing scoring; don't change it just to get effects. | Hit, miss, block, KO, same-frame multi-hit, and actor-slot reuse fixtures show the correct attribution. Turning the effect off produces the same physics replay. |
| 2. First hit accent | Build one pooled spray of muted crimson low-poly droplets, count scaled by actual severity. A glancing scrape and a confirmed exposed hit should not look alike. | Only accepted exposed-hit events emit; paused render/multiple callbacks never duplicate a single impact. No new rigid bodies, shadow passes, or idle submissions. |
| 3. Ground marks | Project small uneven droplets onto actual terrain or deck support; retain hit site, not unit center. Low-poly outlines belong to the world, not a camera sprite. | Grid, slopes, bridge deck and mine thresholds show stable placement without floating, flickering, or painting through the floor. Creek and out-of-map impacts obey an explicit rule (skip initially). |
| 4. Aging and budgets | Fixed pools, event throttling and deterministic recycle. Ignore minor repeated contacts. Fade old marks; fading doesn't depend on frame rate. | Proposed first budget: no more than 96 airborne droplets and 72 ground marks on desktop; reduce on Performance. A 16-unit 90s stress run and three resets never exceed capacity or leak objects. |
| 5. Personal stains | Attach a small independent set of marks to stable unit/part IDs and a surface basis; show fabric staining without fighting gloss or team color. | Marks track a falling/turning fighter; attachment identity does not transfer to replacements or paint exposed collision boxes. Faded and defeated characters clean up. |
| 6. Short trails | Add brief, low-rate tracking after eligible heavier hits only. Use distance as well as time to avoid plastering a stationary rig. | A moving affected fighter can leave a few marks; standing still doesn't generate a pool. Cap initial trail at four interpolated placements per event. No extra HP drain just to show a visual. |
| 7. Environmental rules | Respect slopes, bridge deck and vertical surfaces; suppress water marks or add one light tint pulse only after ordinary slide/splash effects are stable. | Impact beside a stair/wall never bleeds through a level. Budget stays bounded with fog, shadows, Performance quality and touch controls. |
| 8. Armor wear upgrade | Separate surface wear, gouges and shallow dents. Use better bevel/highlight contrast and edge direction on actual pieces; avoid jagged near-black decal noise at distance. | Blocked hits leave wear but not skin effects. Broken visor exposes the right head parts and debris keeps its own wear. Change remains readable at three camera ranges with no shimmer. |
| 9. Audio and comfort | Pair select hard contact accents with already approved material sounds; add **Off / Low / Standard**, persistent and compatible with reduced motion. Verify imported recording banks as an auditable set. | Off displays absolutely no blood or old trails and allocates no active particles. Reduced motion removes optional flourish without hiding contact cues. Steel and the hit are distinct, not loud generic splats. |
| 10. Art and regression | Tune color/scale on actual Timber fights, then replay on touch and desktop, settings/low quality, and long multi-unit fights. | Evidence for miss/block/no blood, mild versus heavy hit, cleanup, FPS path, protected playtest and real player readability. No dismemberment or extra units added as a shortcut. |

Numbers in the stages are provisional budgets, not measured current performance. Choose fewer effects if older phones or the ASUS machine cannot hold a steady frame time.

The [next substantial playtest checkpoint](TIMBER-PLAYTEST-CHECKPOINT.md) collects release evidence without lowering these alpha gates.

## Parallel backlog in the plan, not parallel edits

### Combat and units
- **Knight:** repeat footage of open duels and narrow approaches. Break up static spacing with real committed movement/recovery, not wrist-only motion or canned lunges. Confirm physical sword–shield contact before parry sound, actual opponent-directed shield movement, solid grip and distinct thrust/slash/work-on-charge. Improve material damage using stage 8; do not make health or damaging range larger solely to sell an impact.
- **Powder Juggler:** acquire once, follow through at near and ordinary ranges, never duplicate live toys. Only falling, deliberate control transfer and substantial real interruption should end a committed windup. Confirm the close arc, bounce, warning, cover, compact flash, isolated sound and real shove.
- **Bowman:** preserve approved hood. Test archery with grip/draw/release separation, believable misses, enemy-only aim with incidental friendly hits and arrows that stick only on contact. Verify cover and a bow drop/recovery case.
- **Thunder and Joker:** preserve approved charcoal Ninja and darker bat, and the mouthless model identity and Bomber mustache. Spot-check charged contact feedback, Spring retraction and no unexpected gear clipping in actual combat.
- **Movement:** stock legal routes on Timber both directions, stacked ragdolls, stairs, creek bridges, flat-to-slope and gear retention. Distinguish an illegal place point, heavy armor gait, and genuine route stalls before tuning.

### Timber Fort
- Readable landmarks (yard gate, mine, tower gallery, workshop, creek crossings, log trap); entrances give clear sightlines and controls have a visible consequence. Retain playable pads, avoid invisible blockers, no backdrop additions that eat solver budget.
- Finish terrain transitions, rock dressing, signage/identifiers, mine front and interior, bridge transitions and trap placement. Validate art matches collision: no obvious rock/timber seams, z-fighting or shadow blotches.
- Verified environment bed and quiet spaces; use direction and proximity for water, wheels, gates and footsteps. Audible blast tails should not dominate the whole yard. Record sound asset permission before adding.
- One developer-friendly arena spawn test grid and one final Timber preset with clear tips. Fight, spawn, reset and audio controls must work on phone without debug clutter in play mode.

### Performance and reliability
- Use paired native same-seed tests; separate JS submission, Rapier physics and GPU load. Capture median plus slow-frame and slow-tick measurements, draw calls, effect caps and integrity repairs. Console and on-screen FPS are not substitutes for recorded test conditions.
- Try 3v3 and 8v8, crowded gates and repeated traps, Performance and standard visuals, shadows on/off, and include a real mobile device and David's laptop when accessible. Software rendering validates regressions but is not a hardware FPS claim.
- Provisional gates to tune with device measurements: stable interactive 3v3 on target phone; 8v8 usable on desktop Performance quality; no new stalls or large frame-time regressions relative to the locked baseline. Block release on any crash, soft lock, non-finite transforms, lost placement or settings, severe mobile UI issue, open audio provenance, or runaway resource counts. Don't declare a numerical target hit until measured on an agreed device.

## Alpha acceptance checklist
- [ ] One finished Timber map with all approved core units and prop interactions operational, plus visually complete places people actually navigate and fight in.
- [ ] Confirmed physics hits, shield parries, equipment ownership, throws, bows, pickups/drops, explosions and armor wear operate during real fights and reset cleanly.
- [ ] Impact stages 1–10 done, visual restraint clearly tested and a working persistent Off setting. No accidental blood on props/armor, no gameplay changes tied to the comfort toggle.
- [ ] Audio passes close/far, device speakers/headphones and mute/re-enable checks. No unapproved generated sources. Every main action has distinct, calibrated cues and fallback ownership.
- [ ] 3v3/8v8 soak tests and physical stress cases green; no severe bugs or blocker regressions; real mobile and laptop notes attached or explicitly outstanding.
- [ ] Main playtest uses a tested exact build on the approved existing URL, with access unchanged, prior rollback recorded and short release notes. Five-minute first-user playtest yields comprehensible controls and a genuinely readable fight without narration.
- [ ] User and project agree the blockers are closed. If the fight still feels bland or the map looks incomplete, it remains a prototype regardless of how many tests pass.

## Pitching new mechanics and models

Treat optional new wobblers, fantasy equipment, props, and mechanics as sketches alongside the alpha backlog, not new requirements for alpha. Make the model or a visible in-engine mock-up first. Show an actual picture with one clear gameplay hook and what it would cost in readability, balance, or performance; get the director's feedback before committing the concept to the playable roster. Existing polish, physics, and bug fixes can keep moving between pitches.

Current evidence and remaining gaps are tracked in the [Timber alpha verification log](TIMBER-ALPHA-VERIFICATION.md).
