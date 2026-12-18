# Timber Fort alpha verification log

December 18, 2026. **Current status: prototype.** [The acceptance checklist](TIMBER-ALPHA-ROADMAP.md#alpha-acceptance-checklist) remains open. This page separates what a real browser did from what still needs player and device review.

## Read the end of a round and recover the same weapon (v0.9.258)

- The ordinary Timber interface now reports “No survivors · 2 KO” when everyone goes down, not “Add the opposing team.” The paired ordinary-page fixture begins with the same legal catalog points and staged injuries, then uses a real fused jar and scored KOs. Both rigs are defeated on the same tick; no winning team is invented and Frame fighters is disabled. A normal reset restores the empty-arena prompt.
- A separate fixed-seed full-health 10v10 Timber browser match naturally produced 17 knockouts, 10 visible retirements and a red win with three survivors on both mouse and emulated touch. Each run saw up to two concurrent sinks with collision off and all ten visibly descending before retirement. Three dropped weapons kept their original physics bodies when rehomed, with no integrity repairs.
- A Wobbler placed through the real catalog reused a retired slot. The test staged one surviving Thunder Bat beside that receiver to isolate the actual mouse/touch release: cancel did nothing, deliberate release attached the original Bat once without a positional snap, cleared its temporary loot slot and played exactly one recorded pickup with no duplicate release. This is a staged handoff of genuine loot, not evidence that agents automatically collect all dropped weapons.
- Two successive arena resets, with a fresh 20-fighter replay between them, restored exactly the original rigid bodies, colliders and joints and cleared actors, weapons, claims, grabs, trap, KO results and old fight state. The exact compiled ordinary page passed Timber 3v3/placement/trap/settings on both browser profiles. Hardware pacing, listening and uncoached use are still open.

## Walk on the correct level below Timber galleries (v0.9.257)

- Ground navigation previously projected roof-height gallery slabs and elevated corpses into the yard. Step planning also read a body above the fighter as if it were in front of their shoes. The ground route now skips only high, level slabs with checked headroom and upper-floor bodies; navigation and physical contacts on the upper route still operate. All 500 colliders, rails, decking and art are unchanged.
- Paired native browser placement and real goal clicks/taps under the right gallery: none of the three v256 fixtures arrived after 850 ticks. In v257 a desktop Wobbler arrived in 105 ticks, a touch Footman in 120, and a touch Wobbler walking the other direction in 139. The reverse route no longer made three unnecessary hops or a fall. The supported lane stays below the live upper corpses with no damage, falls, solver repairs or lost gear. A same-level test retains the actual low obstacle reading and proves a solid block on the yard still blocks a straight route.
- The ground fix does not claim that all same-floor piles and combat approaches are solved. The earlier unconstrained side-lock prototype around moving bodies was rejected after it increased falls in one armored fixture. Do not copy it. Hardware, listening and uncoached first-use remain open.

## Right lookout ceiling clearance (v0.9.256)

- Using legal catalog placement and actual cursor/touch goals, v255 left the Powder Juggler pinned at the top of the right stair for the rest of a 1,800-tick test. Its head had repeated real contacts with the eave and roof. The loaded Knight reached the same goal after 1,586 ticks.
- Raising the roof physically cleared the walking lane, but a separate paired browser fixture lost an elevated Thunder Bat pickup. The geometry variant was discarded rather than weakening that pickup test.
- The replacement leaves all 500 static colliders and all art in their original positions. Fighters lower with planted feet in response to the actual right eave and straighten when they clear it. A fixed approach now reaches the landing in 716 ticks for Powder and 795 ticks for the Knight; both also reach the inside of the lookout and walk back down without losing health or gear or needing a solver repair. Brief physical helmet brushes are still possible. The elevated bat fixture still requires one physical lift and grip with one recorded pickup, and never gives the lower-floor actor a claim.
- This is a scoped world and locomotion improvement, not alpha approval. Keep the composition decision, genuine first-use, device frame pacing and human listening open.

## Audio and Bowman presentation follow-up (v0.9.253–v0.9.255)

- v253: stopping sound while the essential bank is deliberately delayed stays muted through download completion and reload on desktop and emulated touch. A fresh enable starts Timber's three ambience beds. Current browser audio matrix passed 12/12 and the optional 20-fighter mixed audit played the actual decoded kit cues, respected 18 active transient slots, and requested no character voices after reset. Failure of the approved voice bank leaves characters quiet without reviving the old mixed bank or silencing physical hits.
- The previous glow removal missed the emissive blade material. Both native profiles now verify a real parry with neither blade lit. The recorded parry and optional shield sound fallback still work. A separate armed-riposte fixture kept its real capped +4 hit without emissive glow or a different draw count.
- v254: controlled Bowman duels compare matching shot ticks, trajectories, hits and HP. The previously abrupt string depth 0.27→0.19 now transitions through 0.243 and 0.217 over three physics ticks, with the held arrow disappearing on launch rather than after the visual motion.
- v255: a bounded visual shoulder roll rescued three missing nocks in desktop Grid and three in touch Timber, with no previously visible draw lost, matching shot paths/HP, zero repairs, and over 400,000 sampled sleeve vertices across the paired scenarios without clipping at the full draw. Centered draw, hand clearance and ordinary arrow presentation also passed both profiles on both arenas. Broader wardrobe movement and real-world viewing remain separate.
- Keep the alpha gates open: speaker/headphone listening, real laptop/phone pacing (especially a wide crowded yard), and uncoached first-use have not been performed. The stable protected playtest has not been changed.

## Integrated v0.9.250 retest (functional commit 8f3f7fc1)

- The compiled, ordinary Timber page passed native Chromium desktop and emulated touch: 3v3 produced real hits, trap release, reset, settings persistence and core placement. The exact build label was checked separately from development instrumentation.
- The paired v235/v250 Bowman tests held the same seeds and lanes. v235 held the draw with an ally present. v250 released, struck the intervening ally, and still hit the rival in clear and solo lanes. Separate close combat used an actual free-hand hit, kept the bow mounted, and recorded no integrity repair.
- Opposite-facing Knights both kept sword/right and shield/left on mouse and touch. Actual parries registered once without the retired glints or sword sweeps. Real wear duels also ran on both input profiles.
- The live Juggler match measured real close damage above 50 HP and travel above 1.5 m in the fixed desktop lineup, with zero blast damage beyond range. Paired costume runs retained fit and motion through windup, release and KO with 11 garment submissions. Native world audio proved distinct dry contact, roll and explosion; a waveform audit is not a listening review.
- Real exposed hard-landing effects ran on both profiles at Standard/Low/Off. Separate 8v8 Grid desktop and Timber touch trials produced registered hits and zero integrity repairs; this is not a sustained hardware FPS proof.
- **Do not mark promotion or alpha done from this alone.** Physical-device frame pacing, uncoached first-use/readability and in-context audio remain open. Cross-check [the feedback ledger](TIMBER-FEEDBACK-LEDGER.md) and [major checkpoint guard](TIMBER-PLAYTEST-CHECKPOINT.md).

## First contact: exact built v0.9.223

Candidate [afcaea44](https://github.com/vilagiadam13-svg/wobble/commit/afcaea4406932a5c3f36ec047e4f8bc885203fc0), not the hosted v0.9.222. The maintained [first-session audit](../scripts/browser-timber-first-session-audit.mjs) opened the regular playtest page without a debug URL or private simulation API. It ran one desktop mouse/keyboard profile and one touch phone-layout profile:

- From a fresh page, the developer controls stayed hidden and audio did not start without a gesture.
- On Timber, the real 3v3 button visibly filled both teams. The fighter-framing button worked and the HUD reported a scored hit.
- Reset removed all six fighters. The released log trap reported that reset would rearm it.
- A reload retained Timber, the 50% Performance setting, muted sound and Blood Off.
- Placing a Wobbler worked through the normal desktop F interaction and a real simulated touch tap. Neither profile reported a failed code or sound request or a runtime error.

This is an interaction smoke test at the full compiled entry point. It is not a five-minute first-user playtest or a performance result on a physical phone.

## Initial crowd budget check

The separate [performance diagnostic](../scripts/browser-performance-sample-audit.mjs) sampled genuine 16-fighter battles. It validated visible-only measurements, sane wall-time accounting, cancel on graphics changes, and reset cleanup. In the **cloud software-rendered** Timber touch profile at 50%, the sample simulated 7.37 of 10.02 seconds and skipped 2.65, with 12.5 ms slow simulated tick and 50 ms slow frame. This was a real measured shortfall in this hosted profile, not a result on David's phone. The desktop Grid result is not a direct device comparison: the arena and viewport were different.

**Next performance check:** Hold the exact Timber battle and camera fixed, separate simulation cost from rendering/shadows, and measure on real devices before choosing an optimization target or calling performance alpha-ready.


## Recent changes already exercised

- Fading cloth and ground marks and moving-only trails use bounded effects. Prior paired 90 simulated second, 16-fighter Timber and Grid runs matched the same physics states with comfort effects on and off.
- Real duel wear read out correctly at close, duel and overview distances; the damage and draw counts matched the earlier version.
- v223's long walk-in test recorded the same quiet idle cue approximately 1.7 seconds into the approach, followed only later by real windup and contact voices. No yell on first sight, on mouse or touch.
- The replacement recording bank was decoded on both profiles. Blocking it on touch retried once, then kept the same voice tone groups via unaffected takes. The crowded audio benchmark stayed within its existing source and output ceilings. This is not a listening review on speakers.

## Supply camp east approach (staged v0.9.241)

The existing dry opening between the east posts works without moving the camp rock, table, or either bridge. Regression walks launch from the east and require actually stepping under the roof, then exiting with the same fighter. Plain Wobblers and loaded Knights pass on two fixed seeds with no damage, falls or solver repairs; the Knight retains both pieces of equipment. Nearby goals aimed at the creek or straight through a post are not designated lanes. A short worn-earth strip now marks the approach without new meshes, textures, draw calls or physics. Before/after WebGL checks retain the same costs on desktop and a touch browser profile. How readily a first-time player reads the approach remains open.

## Real bow loss and hard-contact stability (staged v0.9.242)

The Timber audit runs live combat instead of manufacturing a drop. It checks a recoverable Thunder knockdown, an armored opponent defeating a still-armed Bowman, and the same hard Thunder contact that previously tripped ankle repair. After each loss the visible, physical bow is created once; no new arrows launch until rearming, and reset clears the bow and arrows. In the repaired case the initial strike still deals 8.36 HP, the pelvis moves about 1.19 m over the next 15 ticks, and no joint repair is needed. The test for returning a loose bow with the real input path is separate; its initial drop is controlled. An actual player returning the bow amidst gameplay is still worth checking in the uncoached playtest.

## Two-attacker Knight shield (staged, not deployed)

- The Knight can plant and turn the shield toward a second hostile sword during a near, frontal windup. A visible primary sword still gets the usual dodge. The new response can interrupt only anticipation or recovery, never a committed strike; the fight target still comes from normal targeting, and a shift in the nearest enemy does not cancel the original shield plane.
- Exact paired playtest fixtures use the same arena, placements, seeds, armor and actual AI: desktop Grid and touch-profile Timber changed from zero side-guard parries to one each. In both, the guard started against the second sword and recorded real front-facing shield contact, one parry cue and no solver repair. It did not prevent later damage or guarantee better overall health; defending one line leaves the other attacker free.
- Every registered parry still requires actual blade/shield contact. The deterministic unit audit covers rear, friendly, already-striking and active own-swing exclusions. No new damage bonus, collision volume, generic flash or alternate deployed link.

## Still open before alpha

- Confirm at least one full, uncoached first-user playtest with a realistic frame budget and all core controls discoverable.
- Capture actual desktop/laptop and mobile device frame pacing in Timber, including repeated trap releases, ordinary play, and 16-fighter Performance mode. Use the same map, zoom, hardware and settings for before/after claims.
- Verify every existing terrain path, unit, important prop and sustained reset/placement sequence; polish any unreadable landmark or repeated visual seam.
- Finish the remaining recordings audit and a mixed game listening pass. Existing recorded-only changes do not certify every legacy clip.
- Keep optional prototype ideas separate from acceptance. Do not add a new required unit or mechanic without a pictured pitch and feedback.

## Male-only Wobbler voices (staged)
The idle, effort, and hurt pools now contain only short cuts from the CC0 adult male recordings credited in [the source ledger](../audio/VERIFIED-VOICE-SOURCES.json). The old mixed voice sprite is not loaded by the game. A missing new bank leaves the characters quiet without muting physical hits, footsteps, or ambience, and no sighting cry was added.
