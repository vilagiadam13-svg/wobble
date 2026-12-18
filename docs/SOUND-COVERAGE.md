# Wobble Warfare sound coverage

### Loading and fallback

The [browser cancellation audit](../scripts/browser-audio-loading-cancel-audit.mjs) deliberately holds an essential bank, cancels using the ordinary sound button, then allows the fetch to finish. Silence and the saved mute decision must survive, and a fresh gesture may enable all three Timber ambience beds. The [recovery audit](../scripts/browser-audio-bank-recovery-audit.mjs) blocks the current approved voice bank through both attempts and verifies that voice stays silent while physical sounds work, and that no legacy voice request is made. Neither test is a human listening sign-off.

### Cue timing: dry log strikes

The impact take should land on the solved collision, not after a quarter-second of separate recorded knocks. Three existing sprite entries were shortened in place to keep one principal attack; their original asset, cue IDs, attribution and peak levels remain. Roll, slide and the trap's separate blast are not affected. The [decoded-bank audit](../scripts/audit-log-strike-sync.mjs) verifies retained peaks and quiet cut edges, and the [browser audit](../scripts/browser-object-audio-audit.mjs) renders those slices with Chromium's actual Web Audio decoder and checks the physical arena cues independently.

### Solid-wall occlusion

The foreground mix now checks the direct path from the action listener to nearby voices, steel/body hits, loud bursts and prop contacts. Only substantial fixed architecture such as the gate, palisade or mine walls can muffle it; ordinary foley, ambience, tiny trim and props do not spend this budget. A near wall contact is not muffled by its own wall. The wall only reduces level and high frequencies: pan, recording, admission order, and all physics stay independent. The fixed budget is three queries per 33 ms of audio time; under unusual bursts, extra cues use the distance mix already in place.

The [Timber cover audit](../scripts/browser-timber-audio-cover-audit.mjs) compares the same approved take at equal distance on an open line and across the actual Timber gate. It also checks a contact on the near face. This is direct obstruction, not simulated reflections, diffraction, or a hardware listening review.

### Same-cue consistency pass

The [waveform audit](../scripts/audit-recorded-waveforms.mjs) decodes the registered slices at 48 kHz, keeping each bank's native channel count. It measures peak and RMS, possible clipped plateaus, quiet spans and edge levels, loop jumps versus normal neighboring samples, and level spread across takes of the same cue. It found 469 takes in 23 banks, no clipped-plateau or loop-seam flags, and 27 files/regions worth reviewing for quiet levels or gaps. Quiet ready clicks, handling details and individual droplets are not considered defects solely because of that flag.

The [take calibration](../audio/TAKE-MIX-CALIBRATION.json) applies small transparent gain trims to 56 takes across gate, gear, grass steps and rock contacts. It does not normalize all cues to one loudness, reprocess signature blasts or voices, or change event ranking. Variant RMS still varies, but selected outliers no longer jump so far for otherwise identical world events. Logs remain open for listening and possible re-editing; their uneven peaks limited a gain-only correction. Run [the calibration generator](../scripts/refresh-audio-take-calibration.mjs) after knowingly changing one of these source recordings, then inspect the diff and rerun full browser mix and limiter checks.

These measures are not evidence that a sound is convincing or that the whole scene is balanced on speakers. Next: audible contact/foley/kit review at calibrated distance and volume, with voice shortness, exact throw/impact cues and consistent wet/wood/stone identity treated separately. Verify rights for any replacement recording before it enters the runtime index.


### Timber spatial mix and empty arena

The empty Timber arena previously played scheduled bird cuts over recordings with birdsong in the wind layer. Those sounds are retired from the runtime bank; they are not character vocals. That isolates the old periodic calls without claiming an identified phoneme from a player recording. The new [wind source and exact edit](../audio/TIMBER-WIND-CLEAN-SOURCE.json) is a continuous field recording. The existing actual small-river recording plays continuously along the creek instead of randomly selecting a distant forest alternative. The waterfall has a fixed world position.

The game uses Web Audio's camera-oriented listener and world panners, the existing independent levels for voices, impacts, footsteps, props, bursts, and environment, and separate distance filtering and master headroom. Headphone filtering is bounded to two water loops and four admitted foreground transients; other positions still use the cheaper world panner. The [Timber ambience audit](../scripts/browser-timber-ambience-audit.mjs) measures actual rendered stereo output at the bank and inland and checks that turning reverses the waterfall. This measures the browser mix rather than how it sounds through a physical device.

Sound follows real events and real terrain, not merely a model being visible. Add a row and a positive/negative runtime check for new interactive content. Don't add persistent loops to static decoration. All new sample sources need verified rights and reproducible edit metadata; retain foreground voices, distance falloff and mix limits.

| In playtest | Trigger and negative check | Re-run |
|---|---|---|
| Voice / effort / hurt | Same-character idle murmurs, occasional quiet walking approach, actual effort and hit reactions; no cry on spotting an enemy or voices from a settled corpse | `browser-wobble-audio-audit.mjs` |
| Boots, armor, foliage | Real grounded step transitions, scenery support beats terrain; no water footsteps on the bridge | `object-audio.test.mjs`, `browser-wobble-audio-audit.mjs` |
| Wind, creek, falls, bird calls | Background only on Timber; separately recorded falls and stream follow camera distance and Environment volume | `browser-object-audio-audit.mjs` |
| Loose bodies/equipment, wood crates and barrels, stone | Actual moving solver contacts, including before a crate breaks; settled bodies remain quiet | `object-audio.test.mjs`, `browser-object-audio-audit.mjs` |
| Contact material | Real solver surface damps prop impacts and moving scrapes: hard stone, timber deck, earth, and brush. One voice only. | `browser-object-audio-audit.mjs`, `recorded-audio.test.mjs` |
| Creek entry | Moving prop, loose equipment including bow, or Powder toy crosses water surface in actual creek; no repeated splash while submerged or on dry ground or above the water on a bridge | Same tests |
| Gate and waterwheel | Wooden and masonry contacts, not continuous fictional hinge or motor movement; effects bypass Environment volume | `browser-object-audio-audit.mjs` and object profile checks |
| Trap ropes, normal logs and enchanted log | Release/tension snap, actual rolls and scrapes; only the marked log blasts on eligible real impacts, with a cooldown that prevents chatter | `browser-object-audio-audit.mjs` |
| Spring Fist | Launch, actual contact, and quiet retraction latch are distinct; idle, detached, and stale muted cycles do not click | `browser-spring-audio-audit.mjs`, `object-audio.test.mjs` |
| Thunder Bat | A committed charged contact independently queues a dedicated electrical impulse, even when another impact occurs in the tick; recharge is quieter and distinct. | `browser-thunder-audio-audit.mjs`, Thunder and passive physical contact tests |
| Manual prop and loose gear release | Existing quiet recordings play on deliberate mouse/touch release only. Cancel/escape/reset are silent, and an accepted bat or Spring handoff uses only its mounted pickup. | `browser-manual-release-foley-audit.mjs`, `AUDIT_HANDOFF_AUDIO=1` on both manual handoff audits |
| Return the original Footman weapon | A real remount of the same sword/right hand or shield/left hand plays one pickup, not an extra manual release. Escape, touch cancel, wrong hand, and obstructed grips stay unmounted. | `browser-manual-footman-regrip-audit.mjs`, `footman-original-regrip.test.mjs` |
| Muted equipment state | Pickup and detach events from muted/hidden time do not replay, including while paused. Newly audible physical mount and detach keep their original cues. | `browser-muted-equipment-foley-audit.mjs`, `object-audio.test.mjs` |
| Grounded equipment pickup | One recorded gear cue after the physical grip attaches. The preliminary handle spring, near misses and blocked attempts are silent. | `browser-thunder-pickup-momentum-audit.mjs`, `thunder-pickup-momentum.test.mjs` |
| Bowman | Grounded draw, release, travel and material-specific sticking on flesh/wood/stone/metal; teammates do not suppress release, but the actual arrow can strike a friendly; arrow pool bounded; real shielding blocks HP; standard arrows use their visible shaft, without an elemental-looking streak | `browser-playable-bowman-audit.mjs`, `browser-bowman-ally-arc-audit.mjs`, `bowman.test.mjs` |
| Arrow enters creek | One small recorded splash on the actual swept tip segment, never through an earlier board/solid hit | `browser-arrow-water-audit.mjs`, `bowman.test.mjs` |
| Loose bow | Solver contacts play light wood and string recordings; settled bows are silent. A successful handoff plays the short grip cue, not another drop. | `bow-drop.test.mjs`, `browser-playable-bowman-audit.mjs` |
| The Ram | Launch, committed charge hit and a real shield catch have separate cues. A simultaneous generic impact cannot mute the catch, which still uses the original shield recording. Whiffs and disabled damage cannot score. | `browser-ram-audit.mjs`, `browser-ram-shield-block-audit.mjs` |
| Powder Juggler | Distinct toy prep, lob, interrupted drop, actual bounce, warning and a single stronger close recorded blast; no stacked detonation layer. The muted amber countdown uses the same 22-tick warning. | `browser-powder-juggler-audit.mjs`, `browser-powder-warning-feedback-audit.mjs`, `powder-juggler.test.mjs` |
| Knight parry | A committed enemy sword meets the front of the real shield during a sidestep; the short guard window and per-defender cooldown limit activation. That exact spent sword/plate pair cannot also request a generic shield clang; later strikes and the recorded fallback still can be heard. | `browser-knight-combat-revamp-audit.mjs`, `knight-revamp.test.mjs`, `knight-shield-contact.test.mjs` |
| Real sword swish | One existing recorded swish follows a computed blade position during fast committed motion. Rest, slow movement and muted swings are quiet; no contact damage or extra impact is added. | `browser-sword-motion-foley-audit.mjs`, `sword-motion-audio.test.mjs` |
| Sword, shield, armor | Contact strength/material, break, landing and scrape; a committed Knight shield shove has dedicated contact feedback from its existing physical gate | `browser-knight-combat-revamp-audit.mjs`, `knight-revamp.test.mjs`, and browser object tests |

## Recovery
A failed optional bank cannot mute the battlefield. One bounded retry and a related recorded stand-in cover selected important hits; original recorded takes always win once available. See `browser-audio-bank-recovery-audit.mjs` for real browser request failure and recovery.

## Cumulative Chromium cross-check
Ten integrated audits passed on exact v0.9.68: missing-bank recovery, Thunder, Spring, Knight, Ram, the playable Bowman, Powder, arrow water, object/environment audio, and limiter stress. Thunder’s real discharge and recharge were 240 simulated ticks apart. The matching visual uses that same committed event, so muting sound or a later hit in the same tick cannot hide it. Spring played its actual launch, scored contact and separate ready click. A real Powder duel decoded preparation, lob, bounce, warning and pop. The deliberately dense limiter scenario held 18 active transient slots and a measured post-limiter peak below 0.71 on two runs. These are sound routing and decoded-output checks, not a listening review on speakers or a physical mobile device.

## Remaining checks
- The [mixed-kit audit](../scripts/browser-mixed-kit-audio-audit.mjs) now checks an actual fixed 20-fighter Timber battle on desktop and emulated touch. Bowman release, Spring launch/contact, Thunder discharge, Powder detonation, core body contact and the approved hurt take must each decode and play. The fixture checks the 18-source cap and then resets to prove no character voice is requested in an empty arena while all three environmental beds remain. The remaining situational cues and human listening are still open.
- Every future unit needs its own phase/contact rows before playtest publication. Audit all announced states (held, fired, blocked, misses, drops, fall/settle, pool reuse).
- `browser-audio-crowd-audit.mjs` stresses the real limiter with an extreme overlapping cue pile; the real-fight audits separately check authored cue timing.
- Human listening on speakers, headphones and a real mobile device remains separate from browser event/level verification.

## Repeat the real browser matrix

With Node, the project dependencies, Playwright and its Chromium installed locally:

```sh
npm install
npm install --no-save playwright@1.66.1
npx playwright install chromium
npm run test:audio-browser
```

Set `CHROMIUM_PATH` to an existing compatible Chromium executable to use that instead.
The runner starts a loopback-only Vite instance by default. To use an already
running local dev instance, pass `AUDIT_URL=http://127.0.0.1:4173`. Set
`AUDIO_QA_REPORT_DIR` to choose where to write the per-audit logs and JSON.
The runner isolates the local dev cache and runs the browser tests one at a time by default. Set `AUDIO_QA_JOBS=2` to opt into two children if your machine can run both. It returns a nonzero exit status if any audit fails. Select named cases with `npm run test:audio-browser -- thunder-audio audio-crowd`. Run the more demanding 20-fighter mix separately with `npm run test:audio-browser -- mixed-kit-audio`; it is not part of the default matrix.

### Latest checked candidate, separate from the hosted playtest

The exact v0.9.184 candidate passed all ten native Chromium audio audits, not
just sample checks. Thunder delivered the charge and readiness cues 240 ticks
apart, and Spring delivered real fire, scored contact and ready tones.
Bowman delivered draw, release, travel and lodged flesh cues in a real
match; an actual swept creek entry played one separate water cue.
Powder delivered all five ordinary audible phases in its match, and Ram
delivered launch and actual scored contact while the negative case stayed
silent on impact. The Knight audit exercised real weapon/plate contact;
the separate parry and balance gates remain in their dedicated checks.
Ambient tests verified localized creek and waterfall recordings, material
contacts and the volume split. The dense decoded-output test measured
0.665 peak with 18 active transient slots, and the optional-bank recovery
test still delivered real substitute impact and hurt audio.

These tests do not claim device FPS, real speaker quality, or that every
role cue occurs in one fight. The v0.9.123 hosted playtest is distinct from
these later tested candidates while publication is blocked.

## Recorded-only policy (v0.9.215)

David rejected the v0.9.214 generated blast bank. The generated bank and its synthesis script are removed from the current source, not muted or layered under new audio. The live v0.9.212 did not include that synthesized bank.

- The replacement uses [qubodup's recorded Fire Explosion](https://freesound.org/people/qubodup/sounds/855898/) and [Rudmer Rotteveel's Sharp Explosion recordings](https://freesound.org/people/Rudmer_Rotteveel/sounds/336006/), CC0. The official HQ previews are approximately 191–197 kbps at 44.1/48 kHz. The current game bank is 48 kHz lossless PCM to avoid another lossy encode. See [field source hashes and edit ledger](../audio/LOG-BLAST-SOURCES.json). The source downloads are separate from the edited, credited game bank.
- Timber gets the fuller recorded cue. The Juggler gets a tighter mixed recording, not an old pop on top of a generated body. If the optional bank misses decode, each gets a single existing recorded impact as fallback. No change to global distance or music levels.
- The runtime uses decoded samples. The sampled Thunder and older Juggler source records were checked against their uploader descriptions, including [Sclolex's recorded electrical arc](https://freesound.org/people/Sclolex/sounds/210878/) and [RokZRooM's recorded rubber Foley](https://freesound.org/people/RokZRooM/sounds/417433/). The existing builders inspected for Thunder, Ram, the footsteps bank and shorter weapon layers trim and mix existing files; their Python extension is not evidence that the source audio was generated. The blast synthesis script was the one confirmed exception and is gone.
- All existing runtime banks have source ledgers, but this pass did **not** independently review every upstream source page or every pack normalized in an older branch. Continue by cue family: review maker description, waveform, recorded origin, license, tail, and native near/far playback. An asset with uncertain source recording or usage rights does not enter a new release. Prioritize player-facing impacts, voices, footsteps and environmental landmarks. No synthesized, generated, or low-rate placeholder waveforms in new content.

The [Knight core metal audit](KNIGHT-FOLEY-AUDIT.md) records independent upstream license checks and practical-Foley evidence for the original steel, plate, and shield takes. Two source descriptions lack sufficient origin detail; do not extend this review to the entire bank.

v0.9.222 replaces 27 playable or compatibility cue slots tied to those two uncertain sources with [verified physical recordings](../audio/RECORDED-GUARD-SOURCES.json). The retired clips remain only as unreachable portions of several legacy aggregate sprites, not selectable fallbacks. This does not certify all other game audio; audit voices, steps, and the world separately.

[The voice audit](VOICE-RECORDING-AUDIT.md) inventories all 62 idle, effort, hurt and cry edits. It separates documented recording, credited release origin and description-only leads rather than treating a CC0 badge as proof of natural capture.
