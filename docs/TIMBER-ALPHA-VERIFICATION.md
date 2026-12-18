# Timber Fort alpha verification log

December 18, 2026. **Current status: prototype.** [The acceptance checklist](TIMBER-ALPHA-ROADMAP.md#alpha-acceptance-checklist) remains open. This page separates what a real browser did from what still needs player and device review.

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

## Still open before alpha

- Confirm at least one full, uncoached first-user playtest with a realistic frame budget and all core controls discoverable.
- Capture actual desktop/laptop and mobile device frame pacing in Timber, including repeated trap releases, ordinary play, and 16-fighter Performance mode. Use the same map, zoom, hardware and settings for before/after claims.
- Verify every existing terrain path, unit, important prop and sustained reset/placement sequence; polish any unreadable landmark or repeated visual seam.
- Finish the remaining recordings audit and a mixed game listening pass. Existing recorded-only changes do not certify every legacy clip.
- Keep optional prototype ideas separate from acceptance. Do not add a new required unit or mechanic without a pictured pitch and feedback.

## Male-only Wobbler voices (staged)
The idle, effort, and hurt pools now contain only short cuts from the CC0 adult male recordings credited in [the source ledger](../audio/VERIFIED-VOICE-SOURCES.json). The old mixed voice sprite is not loaded by the game. A missing new bank leaves the characters quiet without muting physical hits, footsteps, or ambience, and no sighting cry was added.
