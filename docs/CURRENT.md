# Current checkpoint — start here

Version: 0.9.258
State: Director playtest candidate. Playable Knight, Thunder, Spring, Bowman and Powder Juggler in the battle sandbox. Recorded cues, persistent graphics/audio preferences, mobile placement, loose gear, destructible props and Timber traps remain cumulative.
Updated: 2026-12-18

Use the [Director feedback ledger](TIMBER-FEEDBACK-LEDGER.md) to trace every request to its evidence or remaining acceptance step.

The existing [playtest](https://wobble-warfare-foundation.vercel.app/ragdoll.html) remains on test build [v0.9.235](https://github.com/vilagiadam13-svg/wobble/commit/f0e29e771a08c2f2b5524ff2501d9461d4478c7c). v0.9.258 is a staged candidate, not an alpha. The [Timber alpha roadmap](TIMBER-ALPHA-ROADMAP.md) governs release.

## Make a full wipe legible and exercise post-KO recovery (v0.9.258 candidate)

An actual round that ends with nobody alive now says “No survivors,” with its KO count, instead of asking the player to add the opposing team. This does not change hit scoring, physics, the winning team or reset. A separate mixed-battle browser fixture follows real KOs through visible retirement, the same surviving loose Bat, a native handoff to a new fighter in a vacated slot, and a clean repeated arena reset.

## Keep Timber's ground and gallery paths on their own floors (v0.9.257 candidate)

Timber's ground path search no longer treats a high flat gallery slab as an invisible wall or an elevated body as a ground obstacle. Local foot clearance compares the body's actual support level to the walker's. Fighters on the same floor still step over real low bodies and avoid piles, solid props and supports. The gallery graph, physical collision layout and art have not moved.

## Duck physically under the right lookout eave (v0.9.256 candidate)

The right stair reaches a landing under the lookout's eave. Head contact used to pin fighters there, even though their feet and route were sound. A raised-roof study passed the stair but disturbed a separate weapon pickup; it was rejected. The staged controller probes the original low eave and smoothly lowers or straightens a grounded rig using its existing leg support and torso motors. The roof, rails, grade, bridges, physical collisions and normal gait remain unchanged. No translation writes or collision exemptions.

## Keep the arrow visibly nocked on an extended draw (v0.9.255 candidate)

An extended pose that narrowly misses the ordinary shoulder pivot can roll the rendered draw shoulder inward by at most six centimetres. The fallback uses the same nock axis and cloth-clearance checks. Six launches that previously appeared without a visible nocked arrow now show it in the paired browser fixtures. No shot tick, arrow flight, contact or damage changes in those replays; the full draw still belongs to the physical grip.

## Ease the Bowman string back after release (v0.9.254 candidate)

The nock follows the fitted palm during draw, then the string returns to rest across three simulation ticks instead of snapping to its resting mesh in one frame. A dropped or re-equipped bow cannot inherit an old release. The in-hand arrow still disappears on the exact same launch tick, and the physics, arrow trajectory, hit and damage were unchanged in paired duels.

## Keep real Knight parries without the last gold blade glow (v0.9.253 candidate)

The earlier pass removed generic impact, sword trails and parry particles. The separate emissive material on the winning sword and its armed riposte now goes too, with no change to physical blocks, riposte damage, recordings or Thunder's electrical signature.

## Keep sound off after a delayed load is cancelled (v0.9.253 candidate)

The sound button is a real cancel control while the recording banks load. Finishing an older request cannot turn audio or the saved sound preference back on after a cancellation. A deliberate retry can use already decoded assets. Recovery tests also check that the retired mixed voice bank stays unused when the approved voice bank is unavailable.

## Repeat the same 20-fighter hardware trial (v0.9.252 candidate)

Debug play can load a fixed 10v10 lineup and start a fresh measurement at simulation tick zero. The result records build, renderer, drawing-buffer size, fight mode and whether the camera moved, alongside frame and simulation timings. It does not change standard play, graphics defaults or the existing 8v8 preset. Nothing is sent outside the game.

## Keep the close color draw small with shadows on (v0.9.251 candidate)

Close frames can skip off-camera core body instances and fort tiles from the color draw while the original full sources still cast shadows. The raster, native quality, physical picks and simulation are unchanged in the matched browser runs. Overview views and loose props keep their prior rules. This reduces unnecessary work when zoomed into part of a large battle, not a result on real laptop hardware or a fix for every 20-fighter view.

## Put the main log thud on the collision (v0.9.250 candidate)

Three existing log takes use shorter in-bank selections, so their main thud plays on contact instead of during the following roll. The rolling and dragging sounds, trap blast, original recordings, physical collision threshold and mix priority stay unchanged.

## Hear the difference between open Timber and a real wall (v0.9.249 candidate)

A nearby voice or foreground impact behind a solid Timber wall now plays through a modest material-specific muffle instead of sounding as if the wall were absent. An impact on the near face of the gate stays open. It preserves recordings, priority, panning and damage; thin posts, footfalls and ambience are excluded. At most three foreground probes run per 33 ms of audio time.

## Match contact, gear and footstep recordings without flattening the mix (v0.9.248 candidate)

Audit the 469 registered takes in their actual decoded sprite boundaries, including headroom, edge levels and ambience-loop seams. The first calibration uses bounded per-take gain in 56 variants across gate, gear, grass footsteps and rock impacts. It reduces random level swings without changing game-event dynamics, distance, voice admission, spatial positions, or the Powder and Thunder signature recordings. It is not a human listening sign-off.

## Don’t draw hidden meadow just because shadows are on (v0.9.247 candidate)

The grass receives shadows but never casts them. It can reuse the existing exact visible-tile submission with shadows enabled, while the full fort remains in the shadow pass. Same materials, vertices, scenery and physics; only triangles in tiles wholly outside the camera are skipped. This is a bounded render optimization, not a 20-fighter laptop FPS claim.

## Let physical contact carry ordinary attacks (v0.9.246 candidate)

Generic white/yellow impact rings, bare-knuckle flashes, sword light trails, shield-parry glints and the Spring Fist comic pop are removed. A scored, exposed hit can still produce a restrained blood accent; blocked, armored or glancing contact relies on actual movement and recorded sound. Blood Off remains entirely clean. The Thunder Bat keeps its charged arcs, and actual prop breaks, water interaction, and Powder blasts retain their own grounded cues. No changes to damage, attack timing or physics.

## Give hard exposed landings a readable impact mark (v0.9.245 candidate)

A resolved hard head or upper-body landing can now produce a short, low spray and an immediate irregular ground mark, including after player grabs and throws. The physical solver chooses the real contact, damage and location as before; weak trips, feet-only landings, armor, and water cannot create a dry mark. The existing render pools, Low, Blood Off and reduced motion remain in force. Weapon accents were enlarged slightly without raising pool limits. This is a stylized cosmetic layer and does not change hit points, physics, or ragdoll shapes.

## Fit the Powder Juggler’s face and workwear to the moving rig (v0.9.244 candidate)

The faceted mustache follows the curve of both cheeks instead of sinking through them. The cap band folds, shirt, sleeves, apron and straps clear their own underlying layers and use each fighter’s actual head and limb sizes. The kit still bakes into at most eleven gear draws; no gameplay, hitbox, fuse or throw changes. The live browser proof follows a standing actor, an actual windup and release, and a real combat knockdown on both profiles.

## Give Timber a real spatial water mix (v0.9.243 candidate)

The empty-arena trace showed the old bird scheduler firing even with zero actors, over a wind bank containing birdsong. The build retires both, replaces the bed with a documented recording of wind in trees, and selects the actual small-river recording rather than the mixed distant forest take. The creek follows its continuous shoreline; the waterfall stays fixed at the falls. World cues now use the browser’s 3D sound emitters, with headphone filtering for the water and up to four foreground transients; materials, group levels, limiting and speaker/headphone audition remain distinct concerns.

## Let airborne legs yield after a real Timber stagger (v0.9.242 candidate)

A reproducible Thunder hit let an airborne Bowman’s ankle separate far enough to trigger the emergency rig repair. Only during a combat stagger on Timber, while neither foot is supported, the leg motors yield to the physical fall. Grounded locomotion, joint limits, contact damage and launch forces are unchanged. The real seeded fight is a regression, not a posed animation. The native browser audit also checks once-only bow loss and clean resets for recoverable falls and armed knockouts.

## Show the dry east approach to the supply camp (v0.9.241 candidate)

A short worn-earth strip leads between the east canopy posts. It uses the existing bank shader and texture; the rock, table, all ground and bridges remain exactly where they were. The supported lane is along the dry east side, not straight past the rock or across the creek. Plain and armored walkers tested a round trip on the actual terrain. Discoverability still needs an uncoached player check.

## Open the mine approach without changing physical cover (v0.9.240 candidate)

The mine roof and lintel stay solid overhead; only their ground-level navigation projection was removed. Actual side walls and boulders still block placement. The mine is traversable in both directions without moving either creek bridge. The camp rock stays solid; experimental camp relocation is separate until its gallery and route regressions pass.

## Staged Timber follow-up (v0.9.239)

Bowmen still aim at enemies but do not hold their shot for allies. Actual flight and solid cover still determine what the arrow hits. Armor gets bounded grounded support on long walk-ins, and the camp canopy is fitted cloth without changing any blocks.

## Give the Bowman a close-range shove (v0.9.235 candidate)

An armed Bowman can wind up and shove a nearby enemy with the free hand. The bow stays in the supporting hand, and the Bowman resumes ranged behavior after recovery. Only actual solved contact with an enemy earns the modest damage and push. A whiff, solid cover, or a teammate cannot trigger the defense payoff; distant opponents still use the ordinary bow path.

## Smooth the Bowman grip and draw transitions (v0.9.234 candidate)

The raised bow and both arm mounts now follow a bounded, torso-relative presentation pose instead of jumping to an aiming fit. Failed fits and cancelled or released shots ease back to the real rig, and the bow stays attached to the rendered support hand. The nocked arrow only shows once the draw grip is in place. The game still uses the original Rapier parts and launch logic for release and contact.

## Give the Juggler a real blast, and restrict Wobbler voices (v0.9.233 candidate)

A clean close blast takes meaningful health and throws a fighter off their spot. A clear near hit still moves them visibly. The stronger body tip is paired and does not add translational force; walls still block the hit, armor and an intervening shield still mitigate, and the weaker outer edge falls to zero. Loose props use their own smaller radius and capped impulse; the log trap's separate blast is unchanged. The burst visual is larger within its existing instance pools, not a lingering cloud or repeat pop. Real falloff, movement, cover, frangible props, and the stock Timber lineup have dedicated checks.

Wobbler idle, effort, and hurt cues now use only the short verified recorded male palette. A failed voice-bank decode leaves vocals silent without affecting physical or environmental audio.

## Lower generic ragdoll geometry in Performance graphics (v0.9.232 candidate)

The 50% Performance setting uses a lighter tessellation for common rounded parts and joints. The full original geometry remains in place for picking, and normal/Balanced visuals are untouched. No solver or collision setting changes; costumes, effect detail policy, and shadow preference remain intact. A dropped bow also keeps a small grab margin around the actual wooden handle, without an invisible box around the whole bow.

## Put weight behind a clean committed Knight hit (v0.9.231 candidate)

A solid cut on a fully unarmored opponent uses its measured contact lever and gives a capped upper-body tip. Light hits, shield catches and armor contacts retain their old response. The extra tip is a paired impulse, not extra launch speed, health damage, or guaranteed contact.

## Detail the bridges without changing their footing (v0.9.230 candidate)

Both creek crossings have plank approaches following the existing ramp plane, compact iron edge strapping and tied rail posts. The pale/varied tread reads against banks and water. An exact layout check confirms the same collision and navigation blocks, and detail stays out of the walking lane.

## Tailor the Powder Juggler's workwear (v0.9.229 candidate)

Keep the mustache, eye-only face and soft cap; add a shaped work shirt, folded kerchief, stitched apron and pocket, rolled cuffs, and low-poly work boots. The gear follows existing ragdoll mounts without changing mass or collision. The live outfit bakes by rig part rather than submitting each seam separately.

## Separate heavy cuts, arrow hits and blunt impacts visually (v0.9.228 candidate)

A heavy exposed blade hit gets a short directional accent, a scored arrow a tighter one, and blunt contact only a small muted accent. Strong accepted hits get the per-frame budget first. The same 48-droplet batch, decay, no-effect and comfort options, and combat solver checks remain. No extra damage, debris or effects through armor.

## Remove the rough pre-attack from Powder audio (v0.9.227 candidate)

The Juggler now plays one direct location-recorded burst, not an overlapping sound stack. The warning uses a quiet excerpt of actual flame hiss instead of the former squeak. The backup is a different clean recording, not the old pop. [Source credits and changes](../audio/POWDER-CLEAN-SOURCES.json) travel with the files.

## Fit the Bowman wrist to the nock and clear the sleeves (v0.9.226 candidate)

The draw now fits the two arm bones and wrist together, using the centered string knot as the grip contact and keeping the cuff outside the jerkin. The cloak side flares stop before the sleeve pivots; the generic torso render no longer pokes through the authored leather. A folded-under bow grip has a shared visual/launch anchor on the forward side during draw. The ordinary solver and cover/ally tests still decide whether the shot can be released.

The always-run model-fit test samples hand and bracer clearance against the torso under multiple orientations. The playable audit samples the same check during actual draws. These are deliberate shape-pair gates, not a claim that every intended material seam or every possible ragdoll impact can be classified automatically.

## Give Powder jars a readable fuse and a physical blast (v0.9.225 candidate)

The only glow is the tiny ember on a shortening cord; the jar stays matte. A compact near hit is stronger and raises a fighter off their stance. Loose props move, and close exposed crates and barrels use the normal fracture system. Fixed cover still blocks the shock. The licensed recorded burst has a two-voice lane and retains its attack from the default Timber view; no duplicate layers or generated audio. The character costume is a separate pass.

## Center the ordinary Bowman’s draw (v0.9.224 candidate)

The held shaft and both string halves meet on the actual launch axis at the center of the bow. The physical draw hand aims at that center line, beside a reshaped slim riser; the wrist still faces down. Ordinary arrows no longer have an amber travel streak. Elemental archers are separate model pitches, not part of this fix.

## Replace unverified core reaction voices (v0.9.223 candidate)

Twelve effort and hurt slots now use demonstrably recorded takes while preserving their existing tone groups and voice limits. Cut encounter screams: walking toward a rival can occasionally use that character’s own quiet idle voice after a sustained approach. Ordinary idle, actual effort and hit cues stay separate; the historical cry slots are no longer playable.

## Use recorded-only guard and metal contact cues (v0.9.222 candidate)

Swapped 27 playable sword, shield and related contact takes with edits of four independently documented physical recordings. Their event timing and collision behavior stay the same. The remaining footsteps, voices and world recordings are outside this source-audit slice.

## Distinguish worn steel from a dent (v0.9.221 candidate)

Real glancing contacts use their measured sliding direction to leave short silver marks in the original plate surface. Blunt impacts get a shallow depression and raised lip rather than a dark score. Fine highlights fade at battle distance, and detached armor keeps its own wear. Damage, coverage, debris, and draw count do not change.

## Fit ground marks to real support (v0.9.220 candidate)

Check the footprint of both impact marks and trail drops on the actual support plane. Shrink near a bridge or raised lip when a smaller mark still fits; otherwise skip rather than paint across a step or creek. Standard slopes still work. No extra meshes, solver bodies or forces.

## Leave sparse trails only during real movement (v0.9.219 candidate)

Eligible heavier contacts may leave a brief sequence of small drops as the same fighter actually moves. No stationary pooling, health changes, extra renderer batch, creek marks or attachment to replacement characters. Environment and armor-wear polish remain open.

## Attach fading wear to the struck garment (v0.9.218 candidate)

Confirmed contacts can leave a muted mark on the rendered clothing of the exact fighter struck. Marks are clipped to the rendered surface, follow interpolated limb motion, and disappear when the rig is recycled or sinks. Off creates no buffers, and Low has stricter budgets. No face marks, permanent paint, armor marks or trails in this slice.

## Let real exposed hits leave a few fading ground marks (v0.9.217 candidate)

Short-lived marks come from the actual accepted contact and settle onto fixed terrain or deck surfaces. Skip the creek, off-map, steep walls and dynamic props. Drop delay, opacity fading, and a fixed ground-mark pool preserve a restrained footprint and require no solver bodies. Ground-hit stains and trails share the same bounded batch.

## Begin the blood overhaul with confirmed-hit accents (v0.9.216 candidate)

Only real, scored exposed blade/arrow hits and selected heavy blows earn a brief muted-red accent. Blocked fists, covered armor parts, sparks, props, floor impacts and misses cannot trigger it. The bounded one-batch airborne effect never adds a rigid body, light, shadow or gameplay force. The persistent Off / Low / Standard settings and reduced motion are respected. This is the contact and first visual phase only; ground marks, stains, trails and improved armor wear remain separate tasks.

## Commit Powder throws, replace the blast recordings, and plan the Timber alpha (v0.9.215 candidate)

The log and Juggler now use distinct edits of licensed field recordings, with no synthesized blast layers. A ready Juggler can give a close opponent a short lob. Once an initially clear throw starts, small balance/facing changes and target changes do not reset it. Actual falls and large hits can still interrupt. The [Timber alpha roadmap](TIMBER-ALPHA-ROADMAP.md) defines the staged impact overhaul, the recorded-audio requirement, and the scope and acceptance gates for one finished map.

## Give the log and Powder explosions different, close game sounds (v0.9.214 candidate)

The impact log now plays one short, dry authored crack and thump on actual repeated impacts rather than the old rolling sample. Powder keeps its recorded crack and gets a louder distinct supporting thump. Its visual core is smaller, while the actual covered, distance-faded shove and close damage are stronger; the upper body recoils without adding any net push beyond the capped burst. Fuse, warnings, scoring radius and Timber log physics are unchanged.

## Let the mine lanterns warm the entrance (v0.9.213 candidate)

Two local amber pools follow the existing lantern positions on the ground, posts and stone. The lighting is baked into the same meshes and vertex buffers, leaving geometry, draw count, physics and shadows untouched.

## Refit the Neo Ninja to the charcoal reference (v0.9.212 candidate)

The shoulders and cuffs are cloth instead of segmented armor, with quiet dark fabric, a single charcoal hood and face band, a broad sewn wrap and gray belt. The hood covers the original head at the flanks and back but leaves the original Wobbler eyes visible. The recovered darker Thunder Bat and all physics stay unchanged.

## Skip collision searches for fighters that cannot receive a hit (v0.9.211 candidate)

Only living fighters that have not already scored an incoming hit this tick are read as impact recipients. Knocked-out fighters, held equipment and loose props are still full physical sources. Actual Desktop Timber and touch Grid 16-fighter replays retain exact sampled physical states, with about 30% fewer victim collider scans.

## Give a loaded Knight more clearance over the highest settled ragdolls (v0.9.210 candidate)

When manually crossing the flat Physics Grid, a fully planted Knight with gear can take a slightly higher hop over a tall, reachable body pile. Open ground, lower bodies, Timber slopes and autonomous fighting keep the original gait.

## Rebuild Neo Ninja as real fitted cloth (v0.9.209 candidate)

The jacket decals are gone. A complete garment shell, overlapping cloth collar and sash, deep cowl, padded sleeves, shin wraps and shoe covers follow the original solved rig. Style note: low-poly is a geometry budget, not an excuse for flat decoration; fit the silhouette and recesses from all sides and keep the Wobbler eyes. The recovered darker bat and gameplay are unchanged.

## Replace the mine’s grassy threshold with packed stone (v0.9.208 candidate)

The same terrain vertices carry a worn stone-and-soil finish inside the mine and a gradual transition into the existing approach. No new render passes, collision shape, navigation surface, or footstep changes.

## Reuse exact rig centers through destruction capture (v0.9.207 candidate)

Only the same known active or defeated rig gets its pre-solver center reused across the impulse-only phase boundary. Unknown, changed, and Spring-glove bodies still read the world. Collider topology reads happen once per body and every dynamic collider sample remains.

## Keep Joker and Bomber faces eyes-only (v0.9.206 candidate)

Joker retains his original outfit and bells, but a deeper cloth cowl frames the real eyes and replaces the round cap. The Bomber retains his cap and gains a black mustache. Both mouths and the Bomber eyebrows are gone in the playable model and workshop. No contact or behavior changes.

## Replace Thunder’s outfit with Neo Ninja cloth (v0.9.205 candidate)

A sewn head wrap, lower-face mask, tied cloth headband, and wrapped tabard replace the jacket. The live bat uses the original simplified darker workshop model, with the same four charge indicators, grip bind, collision and gameplay.

## Model the Timber mine entrance lanterns (v0.9.204 candidate)

Caged lanterns, mounting brackets, and worn hardware give both supports readable form. Everything shares the existing static fort material and follows the original mine angle. The entrance, collision, lighting passes, and trap layout stay the same.

## Model the closed Timber gate’s hardware (v0.9.203 candidate)

Recessed plates, riveted straps, and polygonal ring pulls give both gate faces a constructed look. Hardware shares the fort batch. The closed gate’s opening, collider, cover, and navigation are unchanged.

## Require a physical Bowman draw and add a real hit jolt (v0.9.202 candidate)

A full draw timer is not enough: a shot waits for solved separation between the actual grip and draw hand. A still bow arm keeps its intended aim; significant lateral hand motion can nudge the simulated arrow off line. The final aim is also used for ally clearance. A real flesh hit nudges the struck part and its connected rig without raising damage or ignoring shields.

## Give Timber’s four tower roofs readable shingle courses (v0.9.201 candidate)

Staggered wood seams and soft overlap shading follow the original roof faces. Distance filtering suppresses far aliasing. The existing fort batch, silhouette, geometry, material around the roofs, and every collider stay fixed.

## Give Powder Juggler a real cartoon blast (v0.9.200 candidate)

Only the real active toy fuse creates a flash, flying fragments, smoke, and a positional recorded crack and thump. Nearby fighters and props receive a stronger real push; cover, shields, damage range, and alert timing keep their original rules. A scaled version of the visual effect has its own fixed pool and cannot overwrite the log trap effects. The character already uses the newer wrist-and-prop-corrected version of the available art.

## Restore the actual Spring Fist Jester (v0.9.199 candidate)

Original trickster workshop art supplies the bell cap, split tunic, ruff, cuffs and boots on the live solved rig. Each fighter has one skinned clothing draw; each patch follows its original solved mount and retains the authored facet colors. The workshop preview weapon is not used as a wardrobe mesh; active launcher physics and materials remain unchanged.

## Dress Thunder in futuristic streetwear (v0.9.198 candidate)

A cropped soft technical jacket, stand collar, off-center zipper, and back yoke replace the formal shirt and tie. The outfit is one batched visual layer with no armor, body, weapon, health, or collision changes.

## Retire the Ram from the roster (v0.9.197 candidate)

The Ram is no longer available in the catalog or either playable preset. Its archived mechanics remain testable and the unrelated Timber scenery and physical trap are unchanged. The crowd trial still has eight fighters on each team. Historical browser fixtures requiring the old catalog tile apply to v0.9.196 and earlier.

## Keep the live bow upright while drawing (v0.9.196 candidate)

The bow socket carries with the torso, raises gradually, and uses an upright aiming frame even facing the opposite direction. It remains attached to the physical grip. The draw strings still converge on the solved hand and the real shot, damage and landing stay unchanged.

## Restore the actual hooded Bowman (v0.9.195 candidate)

The wearable model comes from the original art branch at 52accaa3; the mesh is shared by the workshop, placement and the playable character. Batching keeps the authored vertex colors. The imported art pose stays in the workshop; live physics, shots and hand movement remain unchanged in this checkpoint.

## Reproduce the crowded corpse stress case in a real browser (v0.9.194 candidate)

The optional test runs the normal native 8v8 fixture until eight genuine defeated bodies coexist with living fighters. It checks the original bodies, contacts, and joint repairs with optional cleanup disabled. This is a fixed-step correctness audit, not a device FPS benchmark.

## Let the moving sword make the swish (v0.9.193 candidate)

A fast committed sword earns one positional swish from its solved blade position; rest and muted swings do not queue sounds. Armor, shield and flesh use their existing real-contact cues.

## Keep browser QA runs from interfering with one another (v0.9.192 candidate)

The optional browser audio runner gives its local server a private Vite cache and defaults to one test at a time. The touch test still requires an aborted bow grab to stay loose, after the browser has actually processed the input. No gameplay changes.

## Give a real Bowman shot a physical follow-through (v0.9.191 candidate)

After an actual release, the drawing hand physically trails back while the bow briefly follows the same shot line, then relaxes. Held or cancelled shots do not trigger this. The arrow still launches from the original point and follows its original collision checks.

## Draw broken crates and barrels together where supported (v0.9.190 candidate)

Unique moving splinters and staves can share a draw submission on browsers with multi-draw. Their original geometry stays in place for grabbing, physics, browsers without the extension and the shadowed render path.

## Let the shield meet the incoming sword (v0.9.189 candidate)

During a readable guard window, the Knight moves the real shield toward the nearest part of the observed sword path, with limited physical reach. A moving blade still has to hit the front of the plate to parry; late, slow, rear and missed contacts retain the original result.

## Let the Knight step into the cut (v0.9.188 candidate)

The held sword guides both its point and its cutting edge. A planted Knight can make one fixed, short step into a committed sword attack, while an airborne Knight cannot. Real collisions still decide whether the blade hits, misses or is blocked.

## Make real Knight armor wear read like brushed steel (v0.9.187 candidate)

Actual plate contacts leave a broad silver burnish and shallow dents instead of black floating scratches. The original plate still carries every mark through breakage and drops, and the renderer no longer needs a separate scratch mesh.

## Help a stalled Grid walker clear a low corpse (v0.9.186 candidate)

For a manual Grid goal, a grounded walker pinning against the same low body after a real hop can take a slightly longer second push. The original hop height, solid collision, first attempt, combat, and Timber terrain walks stay unchanged.

## Make genuine browser audio coverage repeatable (v0.9.185 candidate)

One optional command runs the ten existing real browser sound audits and saves individual output and a machine-readable pass/fail report. Gameplay and the production build command do not change.

## Skip fighter bodies outside close views (v0.9.184 candidate)

In close, crowded views with shadows off, the renderer draws only body parts that can appear in the camera. Full detail is retained at the edge, with shadows and in wide views. Grab and physics still use the original body meshes.

## Reuse the real head positions during controller updates (v0.9.183 candidate)

Balance, neck aiming and idle glances share the exact same Rapier head-position read during one uninterrupted controller pass. After a physics step, reset or standalone call, these positions are read fresh. No aiming or physics changes.

## Make the existing Timber log trap easy to find (v0.9.182 candidate)

Timber Fort has a Release log trap control next to Reset arena. It uses the original lashes, audio and physical release; hitting or tapping the logs still works. The control confirms a spent trap, rearms only on reset and is unavailable while placing or holding an item.

## Give real heavy punches a directional flash (v0.9.181 candidate)

Only an already scored bare-fist contact can turn the usual ring into a brief, directional knockout-style accent. Head-on views, reduced motion and other impacts keep their original ring; all forces, sounds and damage stay unchanged.

## Reuse navigation buffers without changing routes (v0.9.180 candidate)

Searches reuse the live arena’s numeric workspace and test exact cell coordinates without creating two short-lived points per edge. Returned waypoints, blocking rules and movement are unchanged.

## Share the same solved eye-distance work between fighters (v0.9.179 candidate)

Read each living head’s solved position once and check each pair’s separation once. Looking direction, ties, dead faces, range and rendering remain the same.

## Let the Bowman hold when an ally is in the actual arrow arc (v0.9.178 candidate)

At release, the Bowman checks the same early flight segments for a nearby teammate. It keeps the draw until that immediate lane clears, then releases normally. Arrow flight, enemy, armor and cover hits are unchanged; someone stepping in after launch can still be hit.

## Frame the living fighters in one click or tap (v0.9.177 candidate)

Frame fighters fits the real living bodies in the current camera view with breathing room, ignores corpses and does not change positions, health, time or settings. Reset Camera still shows the whole arena. Framing is disabled while placing or holding an entity.

## Show punches at the actual point of contact (v0.9.176 candidate)

Bare-fist attack rings and position-based audio use the solved contact instead of the center of the struck limb. Two fighters can land separate real hits even if the contact points are close. Ordinary duplicate effects and the three-ring budget remain unchanged, and there is no change to punch damage or physics.

## Stop the Ram wasting charges into the closed Timber gate (v0.9.175 candidate)

Two short lane checks confirm the gate actually blocks the approach before windup and before launch. The Ram can take a clear opening again. Movable props and enemy shields still resolve through the same actual charge physics.

## Hear a shield catch the Ram even in a crowd (v0.9.174 candidate)

A proved Ram-versus-shield contact uses the original recorded shield clang and gain with its own short audio interval, so a separate body hit in the same step cannot mute it. It still shares the overall voice budget. Block physics, health, knockback and the ring are unchanged.

## Draw the same Knight and Ram tabards together (v0.9.173 candidate)

Matching team cloth now shares the existing pristine armor draw batch. The original fabric geometry, scale, interpolation, colors, shadows and physics remain unchanged; a single cloth mesh and empty resets retain their normal paths.

## Reuse pelvis and torso velocities from the same pre-solver pass (v0.9.172 candidate)

Damage contacts reuse the identical pelvis and torso velocity samples already read for falling and floor impact. Other bodies, angular velocity and world geometry still use their original reads. Physics, damage and directional impact cues are unchanged.

## Measure the real game over ten seconds (v0.9.171 candidate)

In the debug Battlefield panel, load the 8v8 trial, press Run, then Sample 10 seconds. The readout separates delivered FPS, slow-frame and fixed-tick time, and simulated versus skipped time. It records the actual browser and arena settings, stops on reset, pause, hidden tab or changed settings, and does not change the simulation.

## Keep crowded audio priorities without copying voice lists (v0.9.170 candidate)

Voice admission scans existing voices without allocating intermediate arrays. The original bus priorities, 18-voice maximum, replacement margin, and earliest ties stay exact. Recorded takes, levels and the limiter are unchanged.

## Return the Footman’s original sword and shield (v0.9.169 candidate)

After detaching gear, grab it again and release the aligned grip at the same Footman’s correct hand. The same dynamic body closes its real joint without teleporting. Blocked grips, the wrong hand, fast throws, canceled drags and downed owners do not remount. A real mount plays the existing pickup recording.

## Keep exact rig alarms without measuring already smaller gaps (v0.9.168 candidate)

The solver still measures all joint anchors. It skips exact length math only where a conservative squared-distance bound proves that the gap cannot be the largest or require a repair. Max/peak telemetry, limp and active repair thresholds and outcomes are unchanged.

## Aim and place with the keyboard (v0.9.167 candidate)

Select a catalog item, aim with the arrow keys, rotate with Q/E and press F. Escape cancels and returns focus to the selected catalog item. The original exact surface and occupancy checks still apply; mouse and touch placement work as before.

## Keep separate strikes visible when they land together (v0.9.166 candidate)

Up to three real, separated contacts can use the existing impact rings in one physics step instead of showing only the last. Nearby duplicates stay collapsed, and Thunder and Powder keep their own visual effects. No change to damage or sound.

## Read body inertia only for the contact that can use it (v0.9.165 candidate)

Resting contacts and aggregate floor impacts avoid unneeded inertia reads. The strongest real contact still uses the original body and blade work rules; damage, parries, charged hits and trap effects remain unchanged.

## Keep offscreen blades and reeds out of close meadow draws (v0.9.164 candidate)

The same single-draw approach skips meadow geometry outside a close, shadow-free camera view. Visible grass, ferns and reeds and the original shadow and overview paths remain unchanged.

## Keep offscreen fort triangles out of close Timber views (v0.9.163 candidate)

Near views with shadows off can draw only the visible portion of the fort in one submission, reusing its original vertex buffers and materials. The wide view and shadow pass still use the full fort, and no collision geometry changes.

## Verify healthy walking on Timber’s bridges (v0.9.162 candidate)

The regression tests cross both intact wooden bridges with plain and armored fighters without losing health. A deliberate free drop above the same bridge must still produce a real damaging floor impact. No damage or terrain rules are changed.

## Draw different pupil sizes together (v0.9.161 candidate)

Pupils share one draw without changing the original curved vertex positions, gaze, exact lighting normals or camera culling. A small immutable texture holds the original surface data for each size.

## Avoid recomputing a still audio listener and creek location (v0.9.160 candidate)

The ambience remembers only exact camera coordinates and selects a fresh creek point when the camera moves horizontally. Turning, elevation, volume and gameplay sounds still respond immediately using the same mix.

## Keep empty dust and chip batches out of the renderer (v0.9.159 candidate)

Actual impacts still create and update the same dust and chips, using only the active part of their buffers. Empty or expired effects submit no draw work, and later impacts reuse the same pools.

## Keep archer draw poses while submitting fewer pieces (v0.9.158 candidate)

Nocked arrows reuse the same joined feathers as flying ones. Bow and string positioning still follows the actual drawing hand, without traversing unrelated clothing during each pose update. The arrow path, hits and bow grip are unchanged.

## Draw the Spring Fist launcher with fewer pieces (v0.9.157 candidate)

The housing joins only pieces with the same paint and shadow behavior. The moving glove, rail, physical pickup, and distinct ready and recharging enamel stay independent.

## Refresh only the changed prop batch in a still view (v0.9.156 candidate)

Moving an intact stone, barrel, or crate refreshes its own geometry batch rather than re-uploading nearby static batches. Camera and shadow changes still recalculate all relevant groups; picking and physical poses are unchanged.

## Reuse physical contact records during battles (v0.9.155 candidate)

Every tick still samples fresh collider and body data. The temporary per-collider records are reused within the current world, with unused entries released, instead of allocating another full set every tick. Contacts, damage, and trap effects remain unchanged.

## Reuse same-tick collider poses before Timber impacts (v0.9.154 candidate)

The destruction pass can reuse the exact collider position and rotation already sampled for physical contacts. It still reads freshly updated velocities, newly seen colliders, and all poses when physical contact damage is disabled. Blast and destruction rules are unchanged.

## Keep a stalled loaded Knight moving through the right gallery landing (v0.9.153 candidate)

After a Knight repeatedly stalls at the flat corner on the same manual route, it keeps the next adjacent waypoint instead of turning back. This only applies inside the supported right landing corridor and clears on a new goal, combat, or leaving the route. No movement force, speed, collider, or general path changes.

## Avoid rewriting unchanged game labels (v0.9.152 candidate)

The active FPS, roster, battle and live-status labels still update when their values change. Repeated polling no longer rewrites identical text or churns the live-status region.

## Keep debug telemetry out of normal play (v0.9.151 candidate)

Normal play keeps the FPS, roster and fight status live without polling every rig body for the hidden inspector. Developer mode still shows the same tick, contact, body and timing diagnostics.

## Sample the Spring Fist rail once per drive (v0.9.150 candidate)

The scale, retraction, and two motor impulses reuse one current rail axis and extension. The order and strength of the impulses, shape changes, contact and sound rules are unchanged.

## Avoid unused fighter ray tests while dragging objects (v0.9.149 candidate)

Loose props and gear still follow the same drag plane and ground. Only a dragged live rig part checks another fighter for a surface to press against; that contact and the physical grip are unchanged.

## Show when the Spring Fist is ready while muted (v0.9.148 candidate)

The launcher’s existing enamel lightens when it can really fire, and the stars dim during the physical recharge. Both mounted and loose launchers use the same readiness rule as the fire control. No light, extra mesh or new draw call is added.

## Keep a dragged prop with its owning finger (v0.9.147 candidate)

Moving or losing capture on a second finger no longer pulls the held prop away or releases it. The original drag still follows its finger, a genuine release still drops the prop, and cancellation never acts as a deliberate release.

## Skip repeated eye visibility checks on a still view (v0.9.146 candidate)

Paused fighters no longer traverse both eye batches on every identical render. A change to the precise camera matrices, layers, or fighter pose immediately resamples visibility. No camera movement is rounded and the gaze, render geometry, and shadows are unchanged.

## Let a nearby Timber gallery fighter collect a resting Thunder Bat (v0.9.145 candidate)

Before going down to a lower fight, a Wobbler can retrieve a bat resting close by on the same broad, level boards. A bat below, above, through a gap, or forward along the descent cannot claim that detour. The same physical reach, clearance, grip and recorded pickup are required. Ordinary ground pickup remains unchanged.

## Reuse the same browser gate for repeated crowd battle resets (v0.9.144 candidate)

The new acceptance audit runs six actual 8v8 starts and resets in each desktop and touch browser, alternating Grid and Timber. It checks battle hits, rig integrity, cleanup of every fighter and equipped render state, settings, and warmed renderer memory. This is not a real-device FPS measurement.

## Keep the audio mixer from repeating unchanged targets (v0.9.143 candidate)

Wind, creek and waterfall still follow the same listener, volume and filter curves. At rest the mixer no longer reschedules identical browser audio ramps. Changes in hearing position, Environment volume or foreground activity still use their original smoothing.

## Honor reduced motion for Timber camera shake (v0.9.142 candidate)

Players whose system asks for reduced motion keep a steady view during real log blasts and slams. The trap still releases, launches logs, rattles the arena and shows its usual particles; only artificial camera movement is skipped. Updating the system setting applies immediately.

## Show the last real sweep of a committed sword (v0.9.141 candidate)

Quick crosswise movement of an attached Knight blade leaves a brief muted-readable ribbon only across the outer blade’s last solved positions. A rested blade, straight thrust or large snap leaves no broad streak. It uses one shared draw only while active and adds no collision, damage or animation changes.

## Build armored grab details only on a real pointer hit (v0.9.140 candidate)

The view no longer reads equipment and debris mass or calculates grab bounds on every render sync. Those details come from the same visible geometry and body when the ray actually hits it. Draws, damage visuals and native mouse/touch selection stay the same.

## Show the Ram’s real brace on the shield (v0.9.139 candidate)

The brass horns brighten on the existing shield only during the Ram’s actual grounded windup, then go dark at launch or interruption. The cue shows with sound muted and uses the existing shield draw and geometry. Charge timing, direction, damage and recordings are unchanged.

## Don’t replay muted gear events on unmute (v0.9.138 candidate)

A gear pickup or detach that happened while muted or hidden is not queued for later. When sound resumes, the current mount is the new baseline. Newly audible physical transitions still use their original recordings, and water effects are unaffected.

## Play the recorded release only when the player lets go (v0.9.137 candidate)

A deliberate mouse or touch release of a loose bat or Spring Fist has the same quiet recorded foley as a prop release. Pointer cancellation is silent. Successful handoffs play their actual mounted pickup cue even if the loose weapon was grabbed before the next simulation sample and a later physical landing remains a separate event.

## Fold the same balance samples without intermediate vectors (v0.9.136 candidate)

The controller adds live mass, position and velocity in the original order, including mounted armor and the real center of mass of held sword and shield. It avoids making scratch vectors for each part but keeps the same solver samples, movement and stance.

## Keep grabs on the visible side of Timber’s fort (v0.9.135 candidate)

Mouse and touch cannot grab a prop or fighter through opaque Timber scenery. The check uses the exact rendered fort, yard and creek-bank triangles, not wider collision boxes, so real openings work. Transparent water and grass, debug joint handles and Physics Grid keep their existing behavior.

## Make the shield’s real parry contact visible (v0.9.134 candidate)

A brief gold shard burst shows the exact point of a committed Knight shield parry even when muted or another blow lands on the same tick. The sword’s longer Riposte glint, an ordinary block and the used-up counter stay distinct. The visual adds one small temporary draw, with no change to defense timing, damage, recordings or physics.

## Reuse velocities just checked before a collision (v0.9.133 candidate)

Breakable props and armor reuse unchanged rig velocity readings from the immediately preceding safety pass. Clamped, sleeping, sinking and non-rig bodies still have the appropriate fresh readings. There is no cross-tick cache and no change to safety limits, damage, props or sound.

## Give Timber’s footpaths and verges a ground finish (v0.9.132 candidate)

Compacted earth and grass now have different restrained detail on the existing yard and creek-bank meshes. One small shared mipmapped texture adds variation without new geometry, draws, height changes, collision or sound-material changes. Grid stays unchanged.

## Help loaded Knights descend steep galleries (v0.9.131 candidate)

During an already grounded, noncombat step down a steep elevated walkway, allow a little more of the Knight’s existing bounded downhill traction. Keep regular ground walks, ascending, other fighters, pickup and airborne behavior unchanged. This helps the verified right-stair routes without changing stairs or equipment.

## Reuse settled-body poses during each walking step (v0.9.130 candidate)

Walkers share the same fresh knocked-out body positions within one pre-solver pass. They still check the same local stepping corridor and keep the original collision and route behavior. The cache expires before the solver, and direct read-only calls remain uncached.

## Read the Bowman’s arrow flight more clearly (v0.9.129 candidate)

A fine glint traces the last unobstructed slice of real arrow travel. It is not a predicted route, ends the instant an arrow lodges, and adds one draw batch only while arrows are flying. Arrows, blocks, damage and pickup are unchanged.

## Give Powder a second lane when cover blocks the first (v0.9.128 candidate)

When solid cover blocks a target in range, the Juggler can wind up toward a different visible opponent already in front. The alternate must also be clear of allies within the toy's effect radius when the Juggler aims. Range, warning, damage and reload are unchanged. Open fights and solo encounters are unchanged.

## Make the Powder toy warning readable with sound muted (v0.9.127 candidate)

The amber countdown ring follows the toy and shrinks over its already-existing final 22 ticks. It uses the same one warning draw, disappears on pop and never shows during ordinary flight. The fuse, range, damage and recorded phases are unchanged.

## Show every real Thunder Bat discharge (v0.9.126 candidate)

A charged hit now emits brief cyan arcs as well as the existing impact ring, even with sound muted or another hit in the same tick. The arcs share one short-lived draw batch and add no lights, shake or physics. Grips, damage, charge timing and audio are unchanged.

## Batch unchanged Thunder Bat shell pieces (v0.9.125 candidate)

Reuse the same draw for visible copies of each solid shell piece in no-shadows mode. Individual charge lights, physical grips and clicking/tapping stay unchanged. With shadows on, the original shell rendering is restored.

## Batch pupils without changing gaze or shading (v0.9.124 candidate)

Draw visible pupils in groups by their original shape. Exact lighting normals follow the moving gaze under the nonuniform eyeball scale, so the same eyes need fewer draw calls without flattening the expression or changing the lids.

## Make grounded Grid bat pickups more reliable (v0.9.123 candidate)

On Grid, after a Thunder Bat has been loose for 3.5 simulated seconds, retry using the hand’s incoming speed before its reach impulse. Early attempts keep their original timing. The bat still needs actual clearance and a supported fighter, uses the same physical lift and seats into the existing grip. Timber timing and user-driven handoffs are unchanged.

## Share exact pre-impact samples with armor (v0.9.122 candidate)

Armor and breakable props now share body velocities and collider poses captured at the same instant before the solver. Kinematics and other missing samples still use the original reads. Armor damage, debris and fighter results are unchanged.

## Load a fixed 8v8 crowd trial in debug (v0.9.121 candidate)

Use the debug-only crowd trial to compare settings on the same roster. It takes an empty arena, leaves placed props and preferences alone, and starts paused. Enable Auto fight and use Run to measure FPS and physics tick time on the actual device. The regular 3v3 stays unchanged.

## Batch visible Wobbler eye whites (v0.9.120 candidate)

Draw the visible eye whites together while keeping the existing gaze, lids, expression and camera culling. The same geometry and face poses need fewer draw calls in a crowd, including when a fighter is knocked out.

## Reuse pre-impact snapshot records (v0.9.119 candidate)

Read all the same body and collider poses before the solver. Reuse the short-lived records that store them, without caching physics values across ticks or changing property damage, debris or sounds.

## Give loaded Knights steadier Timber walks (v0.9.118 candidate)

Share a little more of the load across the hip and torso during ordinary Timber ground walking with a planted foot. This does not change the sword, shield, armor mass, combat rush, steep slopes or ledge traversal.

## Replace detached gear by hand (v0.9.117 candidate)

Move the detached weapon clear of the Wobbler, then gently release a replacement by their empty right hand. The old weapon stays where it was dropped, including its body, charge and spring state. Automatic pickup is unchanged.

## Pass a ready Spring Fist to a free right hand (v0.9.116 candidate)

The same deliberate release works for a loose Spring Fist when its launcher is oriented near the hand and both pieces have room. The launcher and glove keep their existing rail; a firing, extended or fast-moving glove cannot be equipped by release.

## Pass a Thunder Bat directly to a Wobbler (v0.9.115 candidate)

Release a loose handle slowly beside a grounded Wobbler’s free right hand. They lift the same bat into their grip when there is room, even without an enemy nearby. A throw, cancelled grab, blocked hand or already-equipped fighter cannot make the handoff.

## Use the local trail bands for Timber footsteps (v0.9.114 candidate)

Ground material classification ignores paths that cannot touch the dirt or gravel band. The actual distance boundaries, bridge/corpse/water overrides, visual ground colors and recorded audio stay unchanged.

## Look up nearby brush before playing foliage sounds (v0.9.113 candidate)

Timber footsteps only test patches in the shoe’s local cell, then use the unchanged exact distance and height conditions. Browser play kept the same plant and grass recordings at the same physical contacts.

## Give the Timber creek bank real leaf silhouettes (v0.9.112 candidate)

Thirty former green rock markers now read as small broadleaf plants. Their roots stay on the same banks, the foliage sound map still covers the same spots, and the merged landscape has thirty fewer triangles with no new draws or physics shapes.

## Reuse opponents’ torso positions within one AI step (v0.9.111 candidate)

Synchronous targeting during the fixed pre-solver phase now shares a fresh torso position. The cache expires before the world moves, invalidates a reused fighter slot, and doesn’t change committed Ram aim, target selection or damage.

## Reuse natural ground samples while choosing fight routes (v0.9.110 candidate)

Each navigation decision samples natural ground once at the fighter and once at the target. It reuses those values when distinguishing elevated routes. Support surfaces, goals, pickup choices and physical combat stay unchanged.

## Avoid distant walkable casts while dragging on Timber (v0.9.109 candidate)

The drag floor keeps the same eligible terrain, planks, ramps and decks. Ignore only bounds the camera ray cannot reach. Earlier nearest hit, actual drag torque, the grabbed body and explicit placement rules are unchanged.

## Spend fewer exact collision queries on the Timber placement cursor (v0.9.108 candidate)

Only clearly distant immutable Timber parts are skipped. The nearest actual hit, target location and volume checks still use the real collider, and newly spawned objects still participate immediately.

## Avoid copying unchanged defeated limb poses twice (v0.9.107 candidate)

Settled defeated limbs reuse their existing visual position and rotation directly for head, sockets and outlines. Moving limbs and topology changes still populate fresh transforms, and the health and eye presentation stays intact.

## Rotate loose props or gear with a second finger (v0.9.106 candidate)

While a prop or piece of equipment is held, the stage shows two compact rotation arrows. They use the same physical grab rotation as desktop Q and E, keep the primary drag active, and disappear when released. Nothing changes for dragged limbs.

## Detach held equipment on a touch screen (v0.9.105 candidate)

The stage offers **Detach** only while a mounted weapon or shield is genuinely held. A second-finger press releases the equipment joint without dropping the player's grab. The existing G binding does the same on desktop.

## Keep settled arm socket transforms (v0.9.104 candidate)

When both rendered limb poses and the joint slot are unchanged, reuse the shoulder, elbow or wrist marker's exact matrix. Active limbs, motion, retint, selection and rig replacements remain live.

## Stop rebuilding matrices for settled defeated bodies (v0.9.103 candidate)

Unchanged, consecutive defeated body slots reuse their exact rendered pose. Moving or grabbed bodies, sinking corpses, selection, and packed slots affected by removal or respawn keep updating. Physics and draw quality stay unchanged.

## Keep the physics engine cache across game updates (v0.9.102 candidate)

The pinned Rapier engine builds as a separate content-addressed asset. Gameplay updates no longer invalidate its large download. The first visit still initializes the same engine and every existing entry page stays available.

## Give ordinary ground fights steadier footing on Timber (v0.9.101 candidate)

The same predictive contact now applies to feet and shins during living, unarmed ground fights on Timber. This avoids launching the body when the old solver stopped one foot mid-step. Elevated fights, gear, manual movement, grabbed characters and Grid retain their own paths.

## Keep defeated Timber legs together on hard impacts (v0.9.100 candidate)

Only knocked-out Timber feet and shins switch to predictive contact solving. Living rigs, Grid, grips and the hard separation safeguard are unchanged. Hard falls and rolling bodies remain physical; this is not a living gait change.

## Fire the Spring Fist on touch screens (v0.9.99 candidate)

Hold the Spring Fist with one finger and press Fire spring with another. The button appears only while a valid spring grip is held, shows recharge, and never starts a grab. Desktop still uses F; physics, timing and damage stay the same.

## Reuse unchanged overhead health bar instances (v0.9.98 candidate)

Keep equal overhead bar positions, orientation, fill and tint from the previous render sync. A moving or reacquired slot still updates; damage only changes the fill, and the camera still makes both planes face it. No visual or health changes.

## Read the current controller settings once per fixed step (v0.9.97 candidate)

The whole roster uses one snapshot of balance, recovery, muscle strength, idle motion, damage and cleanup settings for each physics tick. Changes still apply on the next tick. No defaults, frame scheduling or simulation logic change.

## Give grounded Thunder Bats a physical pickup (v0.9.96 candidate)

A supported fighter within reach of an unobstructed handle can lift it with a short spring grip before the ordinary fixed grip engages. It is not equipped during the lift, remains solid against the arena and lets go on interruption or timeout. Uneven ground uses a slight right-hand approach offset. Pickups still fail when a fighter cannot reach or align the bat; Spring Fist behavior is unchanged.

## Reuse the limb render pose for arm joint sockets (v0.9.95 candidate)

Shoulder, elbow and wrist markers now use the same interpolated position and rotation already drawn for the attached limb during the current render sync. Missing poses still fall back to the original interpolation; tint, topology, selection and the physical rig stay unchanged.

## Bowmen walk around solid cover (v0.9.94 candidate)

If static scenery or a physical prop blocks the same target's shooting lane for about two-fifths of a second, the Bowman can approach through normal navigation until the lane opens. Allies still block the shot without triggering pursuit. Normal clear-lane timing, physical impacts, bow returns and range limits stay unchanged.

## Skip unchanged arrow instance updates (v0.9.93 candidate)

When the current solved arrow poses match the previous render sync, preserve their instanced matrices and avoid GPU uploads. Rebuild changed poses and reactivated slots; preserve pending updates when several syncs occur before rendering.

## Keep arena-lodged arrows at their solved pose (v0.9.92 candidate)

After the original post-impact pose reconstruction, arrows in immutable arena ground or scenery keep a stable world pose rather than reading the same Rapier transform on every simulation step. Moving bodies, breakable props, armor, first-hit damage/audio and arrow removal keep the original paths.

## Reuse exact edges in crowded route searches (v0.9.91 candidate)
- Nearby Timber fighters can reuse the same direction-specific obstruction checks inside an unchanged navigation snapshot. Reversed segments, changed obstacles, sparse arenas, and public mutable calls keep their original decisions. No path, target, or collider change.
- Real 16-fighter replays preserve contact and pose traces. In one Timber replay the route profiler saw 2,589 reused edges and 77,507 obstacle candidates rather than 88,403. These are query counts, not measured FPS.

## Make the Ram’s shield handle like a prop (v0.9.90)
- The round shield now uses object-weight dragging and the existing Q/E orientation lock, rather than the heavier force used to move a whole ragdoll by its limb. No change to its shield collision, charge, or damage.
- In the same Chromium off-center grip and rotation test, the held anchor settled about 1.1 cm from the cursor target instead of 4.5–6.5 cm. All other grab types use their existing paths.

## Reclaim lost pieces of a Knight’s kit (v0.9.89)
- A detached sword or shield far beneath the arena can retire on its own. Its Knight, the other equipment, and reachable loot remain intact. Equipped pieces, player-held pieces, and upward motion are protected.
- The matched Chromium scene removed a physically escaped sword and its three colliders while keeping the same Knight’s mounted shield and another dropped shield on the floor. No damage, armor, or scoring rules changed.

## Reclaim intact props after they fall out of the arena (v0.9.88)
- Ordinary crates, barrels and heavy stones that fall far below the floor now free their physics bodies and catalog slots instead of falling forever. Reachable props, player grabs, rising objects, and the trap logs stay unchanged.
- In Chromium the same three actual throws used to leave three bodies and eight colliders in the void; they now retire, while the crate on the floor stays physically intact. Neither version counted an escape as breakage.

## Less repeated setup in the fixed physics step (v0.9.87)
- The neck spring reuses one torso rotation, and the world advances rig and prop interpolation without copying their lists into a temporary array. Physics order and all force formulas remain unchanged.
- Four matched crowded replays preserved the exact solver trace and scored contacts. A 16-fighter Grid test used 13,440 instead of 20,160 torso rotation reads inside the world step. This isn't a device FPS measurement.

## Royal Riposte for the Knight (v0.9.86)
- A real timed shield parry briefly lights the sword gold. For 2.5 seconds, a new committed cut against that same opponent can spend the charge for up to 4 extra health damage. One use, eight-second cooldown, no bonus for a miss, glancing contact, shield, armor, or another opponent. No new forces, invulnerability or changes to contact arbitration.
- Real armored Grid and Timber duels showed actual parries and qualifying follow-ups. Chromium confirmed one genuine strike used the charge, preserved the draw count, and added exactly the capped damage. The existing recorded parry and ordinary clashes remain separate.

## Reuse the solved poses for Wobbler eyes (v0.9.85)
- The eye-expression pass uses each head’s already captured solved pose, including any integrity repairs. Look targets and pupil motion are unchanged; it no longer rereads the physics body for the same pose.
- Compared fixed-step facial expressions, death and slot reuse against final solver positions. No collision, timing, mesh, or input change.

## Grab the padded end of the Spring Fist (v0.9.84)
- The glove mesh now selects its own real rigid body, not the invisible area around the housing. The rail still moves naturally. The rest of the fist keeps its existing controls, and a Wobbler cannot claim the item while the player holds either end.
- The previous build could not select the visible glove in the matched mouse test. The new build passes unassisted pivot, Q/E orientation, activation and release, plus a real touch drag. No spring damage or contact settings changed.

## Keep exact joint checks without rebuilding endpoint objects (v0.9.83)
- The private joint-gap scan uses two reusable vectors with the original rotate/add arithmetic. The public exact anchor points, threshold, telemetry, and real repair path stay unchanged.
- Four matched 16-fighter replays over 420 ticks each have identical poses, peak gap, and scored hits. A busy run replaced 94,080 temporary endpoint pairs with reused scratch values. This is measured work avoided, not measured FPS.

## Reuse exact opponent distances within each AI phase (v0.9.82)
- The same fighter-to-fighter distances are no longer recomputed for idle, chase and combat queries in one fixed step. Every query still checks current enemy eligibility and committed targets. Distances expire before another solver step or a replacement rig.
- In one 16-fighter matched replay, opponent distance calculations went from 327,416 to 53,760 without changing hits, poses, or choices. This is measured work avoided, not measured FPS.

## Share exact opponent positions before each physics step (v0.9.81)
- The AI reads a given pelvis once during the same synchronous pre-solver phase. Target selection still checks living enemies and real committed attacks; the snapshots are dropped before the world moves. Moving, rebuilding, or starting a new fight outside that phase gets fresh positions.
- Four matched crowded replays preserve contact and pose traces. One 16-fighter case used 6,720 instead of 368,343 opponent-query position reads. This is measured work avoided, not measured FPS.

## Skip pickup searches when nothing is available (v0.9.80)
- The fighters no longer search for an enemy position just to rule out a pickup when every weapon is held, moving too fast, or unavailable. When there's loose equipment, the contender scan uses its single current position without changing priority or reach.
- Four matched 16-fighter replays preserve claims, hits, and solver state exactly. A focused Chromium scenario still walks to the actual catalog bat, picks up the same body, and loses the loose entry without a repair.

## Broadleaf undergrowth on Timber’s dry edges (v0.9.79)
- Eleven little clusters of angular leaves break up the grass near the existing forest and supply lanes. Ground, paths, bridges, reeds, and pickable or solid objects stay unchanged.
- The plants share the same 4,500-triangle grass mesh and occupy the budget of a few ordinary tufts. Matched desktop and phone-size views preserve draws, total triangles, bodies, and colliders.

## Keep the divergence guard without measuring every ordinary velocity (v0.9.78)
- Ordinary linear and angular velocities definitively inside the existing limits no longer run the exact length calculation. Near the threshold and for exceptional values, preserve the original measurement and scaling. Resting and sinking cleanup are untouched.
- Four matched 16-fighter replays preserve body state and real hits exactly. One Timber case uses 116 instead of 403,200 full length calculations in this guard. This doesn't measure whole-frame FPS.

## Less repeated work inside each balance pose (v0.9.77)
- The joint motors share one per-rig sample of held equipment and gait waves, plus fixed joint classifications. Each moving weapon wrist still notices the change from hinge to spherical joint or back.
- Five matched solver replays, including mixed 16-fighter Timber and actual equipment changes, preserve poses, hits, and wrist reconfiguration. In one crowd the measured pose calculations used 103,439 sine evaluations instead of 697,274. This isn't a device FPS measurement.

## Less circle scanning while smoothing Timber routes (v0.9.76)
- The existing obstacle index now also checks route entry, exit, and shortcut segments in dense immutable snapshots. Keep the same start direction, tangency, waypoints, dynamic refresh and conservative fallbacks. Sparse arenas and public mutable callers remain on the direct scan.
- Three matched 16-fighter Timber replays preserve route-search counts, outcomes, and exact solver traces. The profiler counts far fewer obstacle candidates; this isn't a device FPS measurement.

## Share pre-contact motion samples within compound bodies (v0.9.75)
- Compound prop and weapon colliders share the same fresh center-of-mass motion before the solver. Each collider keeps its own pose for hit geometry. Central body velocities are also read once for fall checks.
- Matched Grid and Timber 16-fighter replays compare actual hits, solver state and sound traces. This is measured work avoided, not measured FPS.

## Falling equipment no longer exhausts the loose slots (v0.9.74)
- The game cleans up a loose Thunder Bat or both bodies of a dropped Spring Fist only after it has fallen well below either map. Attached kits, valid floor loot, an object the player is still dragging, and partly visible equipment are left alone.
- In a matched Chromium scene, the lost bat and fist used three physics bodies and four colliders indefinitely on the old build. The new build removed those bodies, cleared their visuals, and reused the released slot while preserving the exact position of the intact floor bat. No score, hits, or normal pickup limits changed.

## Reuse the exact transforms of settled props (v0.9.73)
- The prop renderer skips transform and batch updates when both physical snapshots still describe the same pose. Any change in pose, interpolation, membership, or the camera still updates what it should. Actual breakage remains individual.
- Over 120 matched Chromium frames of 24 settled props, 2,880 transform updates and 90 batch uploads became zero. A prop moved by the solver, replacement, and reset still worked, with exact transform sequences and framebuffer equality. Draw/triangle counts unchanged; no device FPS claim.

## Reuse the motion samples already fetched for sound (v0.9.72)
- The wet-entry filter reuses the already observed center of mass from the same before-step sample, and fast torso contact audio keeps its already-read velocity. The after-step water sample is still fresh.
- A matched 16-fighter Timber run used 11,968 instead of 16,743 pre-step center reads, with identical sound requests, damage and physical trace. The Grid run matched too. This is measured work avoided, not measured FPS.

## Real water wakes for dropped gear and props (v0.9.71)
- The same physical water entry that drives recorded prop splashes now makes a small visible wake for loose bows, Powder toys, and arena props. Heavy stone gets a slightly larger wake. Muting audio leaves these rings visible without running the ordinary prop and body sound collector.
- In Chromium the real stone, bow and toy produced three wakes in the creek with sound off. Props caught by bridge boards and dry ground produced none. The existing capped ripple draw, active-audio splash behavior, and collision rules remain unchanged.

## Less collider work for prop and body sound (v0.9.70)
- The contact sound collector fetches another collider’s pose only once a genuinely strong enough solver contact needs a world-space source point. Quiet support contacts and resting stacks do not pay for unused reads; every actual event retains its prior gain, point, and surface.
- Matched 16-fighter scenes over 420 ticks each took 73,320 collider pose reads before and 6,096 after. Cue, interaction, and physics hashes were identical, including rolling logs, broken props, exerted body contacts and gear drops. This is measured work avoided, not measured FPS.

## Avoid submitting off-camera props when zoomed in (v0.9.69)
- The intact-prop batches use the individual meshes’ camera bounds when shadows are off. A moving camera refreshes the visible group; a stopped camera and unchanged scene do not rewrite it. With shadows on, outside props still cast into the visible area as before.
- In the matched phone closeups of 24 props, the scene submitted 7,436 and 5,212 triangles rather than 20,108 at both angles. Draw counts remained five. All eight desktop/phone views were pixel-identical, including wide and shadowed views. Physics and picking are unchanged.

## Less repeated arm-socket rendering work (v0.9.68)
- The shoulder, elbow, and wrist covers keep interpolating from their actual joint anchors. Invariant sizes and joint lists are reused, and color data is only rewritten when the equipment, team, selection, or physical rig changes.
- A 16-fighter Chromium run eliminated 11,520 redundant arm-color writes over 120 steady frames. The arm matrix/color trace and the matched framebuffer were bit-identical, including selection, team color change, removal, replacement, and reset. Draw and triangle counts stayed the same.

## Steadier grounded combat approaches on Timber (v0.9.67)
- Ordinary fighters rushing a standing-height opponent on ordinary Timber ground no longer concentrate the whole heavy spring reaction in the light shoe. The excess goes to its linked shin along the same line of force, preserving the original resultant and moment. The supporting shoe retains traction. Ground goals, held or recovering fighters, the Knight’s loaded gait, obstacles, steep or elevated ground, and Grid keep the prior path.
- Across five seeds each at 2, 4, 10 and 16 fighters, actual short stance recontacts went from 7,100 to 4,201. Falls with no recent scored hit or opposing-rig impulse went from 18 to 0 in that sample. This is a scoped approach fix, not a fix for every fall, heavy armor gait, or downhill movement.

## Tiny wakes where arrows enter the creek (v0.9.66)
- The exact swept entry that plays the recorded splash now creates a brief expanding ring, even if audio is muted. No visual or audio splash appears on dry land or through bridge planks. No arrows, water height, damage or hit rules changed.
- One capped batch when a ring is visible and zero draws when idle. Actual Chromium shots verified the wet/dry/bridge distinction, independent mute behavior, one rendered ring, and clean reset.

## More depth in Timber’s creek (v0.9.65)
- The existing water pass now shows brighter shallows, a cooler center, and faint tonal bands that drift downstream. The shading follows both banks and the bends using the original geometry. There is no added texture, mesh or draw, and the water height and physical splash rules are unchanged.
- Inspected matched near-bank/bridge views at desktop and phone sizes. The existing 82 vertices, 80 water triangles, and total scene draw/physics counts matched at each size.

## Cheaper rendering for intact arena props (v0.9.64)
- The same opaque, intact crates, barrels, logs, and stones share a draw, while their actual raycast targets and physical bodies remain separate. Individual breakage pieces retain their geometry and picking; this does not merge or approximate them.
- Matched desktop and phone-viewport frames of 24 props used 5 scene draws instead of 26, with identical triangles, bodies, and colliders. Fewer than 0.04% of pixels differed. Mouse and touch picked the exact body, real crate breakage showed every fragment, and reset left no stale batches. No device FPS claim.

## Exact contact lookup for footsteps and arrows (v0.9.63)
- The resolved shoe or arrow contact looks up its exact live physical part or prop instead of scanning the arena. The registration follows compound props and rig replacement, preserves material precedence, and clears on removal or reset. Grid footsteps and already classified contacts skip redundant terrain reads.
- In two matched 16-fighter, 450-tick Grid and Timber scenarios, footsteps and arrows eliminated 1,725,070 linear membership checks. Combat and cue traces, including first-hit materials, body contact, and lodging, matched exactly; this is a lookup count, not a device FPS claim.

## A clean single sound for a timed parry (v0.9.62)
- The dedicated Knight parry now owns its exact sword-to-shield sound for the already-spent attack. It no longer stacks a generic shield clang on top of the same impact. Ordinary shield blocks, sword-on-sword steel, later strikes, and optional-bank fallback stay as before.
- In the same browser duel, three recorded parries and ten genuine normal shield requests remained. The obsolete duplicate at solver tick 758 disappeared. Health, physical hits, and parry timing matched the original run. With both optional-bank downloads deliberately failed, three different core shield recordings played once each as the fallback.

## A brief golden blade glint after a real parry (v0.9.61)
- The Knight’s held sword gleams warm gold for 0.6 simulated seconds after a confirmed shield parry. Only the successful defender’s actual sword changes material, then returns to normal. No glint from dodge alone, ordinary blocks, detached weapons, or the Ram.
- No damage, armor, timing, draw count, physics, or audio changes. A real Chromium duel triggered three distinct decoded parries and three actual blade glints without changing draw count between lit/unlit copies of the same frame.

## Less repeated leg pose work (v0.9.60)
- The three joint motors in each leg now share one exact geometric pose instead of recalculating it independently. Contacts, targets, timing, gait, and solver settings are unchanged.
- Five matched 600-tick scenes (Grid/Timber walks and two 16-fighter Timber crowds) had byte-identical hashes of physical transforms, velocities, controller state, and hit results. The two crowd runs reduced terrain support queries inside the pose routine from 346,740 to 115,580. This removes overhead but does not fix or conceal the separately measured Timber foot tapping.

## Fewer draw calls for pristine armor (v0.9.59)
- Share a render batch only between pristine, attached copies of the exact team-colored armor geometry and material. Singletons, worn plates, detached pieces and held weapons still render individually. The same raycast proxies keep precise picking, and all physics bodies and colliders are unchanged.
- In matched Chromium frames of 16 Knights and Rams, armor drew in 30 batches instead of 156 individual draws. Total scene draws went from 291 to 165 with the same 210,068 scene triangles. Desktop and phone-sized comparisons with shadows off/on differed in no more than 0.033% of pixels, almost all edge pixels. Real-device FPS was not measured.

## Readable arrow impacts (v0.9.58)
- The exact first surface an arrow hits produces a tiny brown wood splinter, pale stone chip, or warm metal spark. The surface normal sends the chips outward; a bridge still blocks the arrow and no separate contact can replay FX.
- Reuses the existing capped cosmetic chip mesh with no physics bodies, damage, extra audio, or camera shake. Flesh retains the independent combat feedback. Arrow physics and lodged models are unchanged. In Chromium, real swept hits on a crate, ground, and a shield each played one visual burst. Flesh and repeated lodged ticks produced no surface debris.

## Return a lost bow by hand (v0.9.57)
- Drag and release the center grip of a dropped bow within the original Bowman’s left-hand reach. He must be alive, grounded and free to take it, with a clear path between grip and palm. Wrong fighter, wrong hand, obstructed return, fast throws, pointer cancellation and recycled slots do not rearm the fighter.
- The pickup removes the one loose rigid body and its six colliders, then restores the held kit. Lost bows are not automatically retrieved. Browser mouse and touch drags physically returned the bow; Escape and touch cancel did not. The rearmed desktop Bowman fired a fresh lodged arrow with zero rig repairs.

## Cheaper Powder toy rendering (v0.9.56)
- Flying Powder toys share the same four opaque material draws. Transparent warning halos still sort individually; held toys, puffs, fuse, impacts, and damage are unchanged.
- 12 flying toys with six warnings went from 54 toy draws to 10 with identical scene triangles and pixel-identical before/after frames. Normal catalog duels retained held, flight, warning, bounce and pop effects, recorded cues, and mobile placement.

## Cheaper arrow rendering (v0.9.55)
- Flying and lodged arrows share three instanced batches while retaining their actual poses, materials, and silhouettes. Held/nocked arrows are unchanged. The batches clear to zero on reset and do not change arrow physics, hits, or state limits.
- A matched browser frame of 48 arrow models, half already lodged, dropped from 240 arrow draws to 3 with identical triangles and a byte-identical rendered image. This is measured GPU submission work, not a device FPS claim.

## Ready-made mixed 3v3 (v0.9.54)
- The Battlefield panel can load a six-fighter mixed demonstration with one action: two Footmen, a Bowman, a Spring Wobbler, a Powder Juggler, and a Thunder Wobbler. It is only available when no Wobblers are already present, and if an intended spot is blocked it adds none. Existing props, selected team, graphics and audio preferences, camera, and simulation state are untouched.
- The playable browser test verified the exact roster, live hits, toys and arrows in Grid on desktop and Timber on touch, with no integrity repairs. This is a setup shortcut, not a separate mode or a simulation start button.

## Quiet arrow splashes (v0.9.53)
- The tip of an arrow entering Timber's actual creek plays one small recorded splash. The existing swept segment stops at any earlier solid surface, so an arrow into bridge boards never plays the creek cue. Dry impacts and arrows lodging under the surface never repeat the splash. Arrow damage, trajectory, and lodging are unchanged.
- Four short edits from credited real water recordings, with a separate compact bank. Actual browser hits verified one decoded splash for the creek and none on a bridge or dry yard.

## Short catalog hints (v0.9.52)
- The selected Wobbler, loose weapon, or prop shows one short explanation of what it does or how to counter it. The hint clears when placement is canceled and is associated with its selected button for accessibility. It doesn't add a persistent HUD panel.
- Measured the same placement flow on desktop (F) and touch, including cancel and choosing a different unit. Both spawned the correct selected Powder Juggler.

## Physical Knight shield parry (v0.9.51)
- The Knight can deflect an enemy's committed sword strike during a brief shielded sidestep. An actual solved hit on the shield's front face is required. A deflection checks the attacker's follow-through and plays one of five dedicated blade-on-shield recordings. No passive invulnerability, bonus health damage, or guaranteed counterattack; an independently landed flesh contact still resolves normally.
- Real Browser Knight duel produced three parries and three distinct recordings, plus the existing shove and all four moves. Solver tests reject rear, slow, missed, closed-window and disabled-contact cases and preserve ordinary Knight duels.

## Audio bank recovery (v0.9.50)
- The arena starts with decoded voices, steps, and combat. One stalled optional kit no longer prevents all sound from enabling. A failed kit download gets one background retry; a missing special hit can temporarily use its related real electric or shield recording instead of going silent. No event plays both a dedicated take and a fallback.
- Browser fault injection deliberately failed two Thunder bank requests and the first Spring-latch request. Core voice and one fallback charged effect still played, and the Spring latch loaded on its retry. Normal recorded launch, contact, and latch checks remain separately verified.

## Recorded Knight shield-shove impact (v0.9.49)
- The Knight's committed shield shove uses its own short, heavy recorded contact rather than the common shield clang. The sound is gated by existing front-face solver contact; whiffs, passive guards, and the Ram keep different feedback. No changes to damage, motion, armor, knockback, or visuals.
- Each verified non-Ram shove emits exactly one dedicated event. Actual browser duels played different decoded shove takes as the real physical shoves landed.

## Spring Fist retraction click (v0.9.48)
- The held Spring Fist now makes a quiet recorded latch click when its real retraction and cooldown are complete. Five recorded mechanical takes, distinct from extension and combat impact. No cue on initial placement, dropped gear, or a stale cycle after unmuting.
- Actual Browser fight confirms the recorded launch, a solver-scored Spring strike, and one lower-volume latch at retraction. The spring's physics, timing, damage, and cosmetics are unchanged.

## Timber board finish (v0.9.47)
- Timber's existing boards have subtle piece-to-piece tone and warmer exposed ends. The fort, gate and bridge keep their existing warm palette, geometry, materials and colliders. Clipped coplanar faces share the finish of their original board; no triangle seams, new textures, or draw calls.
- Gate and bridge browser frames showed the finish on the actual map. Both matched base vertex, draw, triangle, body and collider counts; position and normal arrays were identical in the model tests.

## Surface-aware prop impacts (v0.9.46)
- The same recorded prop sound now changes with what it physically strikes: hard stone stays bright, bridge decking rounds the attack, and exposed earth or brush sounds more muted. Rolling and scraping use the real support surface too. This combines with distance filtering in one node, with no extra voices or sound download.
- Controlled browser drops compared the same stone on a real Timber deck and bare terrain. Both used a real stone recording, with a shallower cutoff on wood and extra damping on soil. Gate, wheel, footsteps, and physical splashes keep their own cues.

## Lighter directed gaze (v0.9.45)
- The movement and combat gaze controller skips nearest-head queries when its target is already known. Idle glances, tie behavior, and camera/physics are unchanged. In a seeded 8-on-8 Timber scenario, 3,507 gaze updates took 3,507 head reads instead of 56,112; match trace was identical.

## Less corpse-support work in Timber battles (v0.9.44)
- The stance controller checks the collider's exact rig owner before a high-cost terrain query. A live fighter, prop or remote corpse no longer triggers a speculative supporting-floor query. Settled local corpses still support feet; sinking corpses do not.
- Eight active and eight limp bodies: 10,143 speculative/contact floor queries became 2,080 with byte-identical pelvis/health/grounded trace over 480 fixed ticks. This is query reduction, not a measured FPS improvement.
- Owner lookup regression covers props and exact collider identity when a retired fighter slot is reused.

## Wet gear and lighter Powder targeting (v0.9.43)
- The loose bow and Powder toy play spatial recorded splashes when physically entering Timber's creek. A toy landing on the bridge stays dry, and submersion does not repeat the splash or suppress the existing bounce and landing sounds.
- Reloading Powder Jugglers skip hand-pose reads and cover queries until a throw is possible. Teammates and cover still cancel a windup; a replacement fighter in a reused slot gets a fresh kit.
- Four seeded mixed-team runs produced identical damage, hit, throw and pop results. In the six-Juggler case, hand-pose reads fell from 8,257 to 1,008 and path checks from 8,281 to 1,032. This is measured work avoided, not an FPS estimate.
- Browser audit verifies one audible splash each for the loose bow and toy, none for a toy onto the bridge.

## Loose Bowman bows and crowd rendering (v0.9.42)
- The Bowman holds onto the bow through brief stumbles, but releases it after a sustained fall or knockout. The bow keeps hand momentum, has six lightweight colliders, and can be grabbed and rotated like a loose prop. It remains after corpse removal. The unarmed Bowman switches to ordinary melee; weapon pickup is not required for recovery.
- Contact plays recorded wood and restrained string cues; a stationary bow remains silent. Brief owner-only collision grace prevents snagging the bow in the releasing hand, while other contacts still resolve. One bounded loose pool with expiry preserves active mouse grabs.
- Batched existing health bars into two draws without changing their size, contrast, or visibility. In a 16-unit Timber browser frame, bars cost 2 draws instead of 32; triangles and physics counts stayed the same.
- Existing Bowman and loose bow regression/browser audits cover draw direction, arrow lodging, release, contact audio, and grabbing. No real-device or human listening claim.

## Powder Juggler and real Timber falls (v0.9.41)
- The **Powder Juggler** has its own workshop model, grounded wind-up and physical toy lob. The ball bounces, gives one readable warning, then pops; near figures and light props react, while cover, armor and shield angle offer counterplay. Interrupt the winding arm and it can drop its own toy. Low active cap, reload and ally avoidance keep the unit from dominating through spam.
- Added 25 soft, varied recordings: toy handling, rubber bounces, a warning sound and a deliberately small balloon-style pop instead of the log explosion. The real Timber waterfall has a separate gapless positional field recording. New gate and wheel contact variations stay audible when ambience is muted, with no motor or door loops on static structures.
- Defeated, unheld rigs that have entirely fallen below the arena retire rather than falling forever and repeatedly invoking neck repair. Their eligible dropped equipment stays available. In-bounds corpses and the settings-driven sink behavior are unchanged.
- See `scripts/powder-mixed-match-audit.mjs` for four seeded match cases and `audio/WATERFALL-SOURCES.json`, `audio/TIMBER-CONTACT-SOURCES.json`, and `audio/POWDER-SOURCES.json` for source credits.

## Crowd simulation, impact audio and creek banks (v0.9.40)
- Simultaneous solved contacts no longer lose their sounds when only the last hit renders. Ordinary impacts still share a cooldown; Spring and Ram have short independent lanes with a common voice cap. Nearest plausible hit wins the common lane, and dedicated projectile/Thunder cues are not doubled.
- Rig integrity and telemetry share fresh Rapier poses without changing the solved match. Bowman ray filters are reused per actual shooter rig and handle recycled fighter slots. See `docs/CROWD-AUDIO-PERF.md` for the measured 16-Wobbler match, with run-to-run and hardware caveats.
- Rooted creek reeds use the existing foliage budget, with dry travel approaches and bridge clearances preserved.

## Thunder Bat sound follow-up (v0.9.38)
- The held AI or detached/manual Thunder Bat now gets one dedicated snap and body-weight transient only when charge actually discharges into a fighter. A same-frame shield hit or shatter cannot overwrite or rate-limit that event. Full recharge has a much quieter, short fizz instead of reusing the impact cue. No new damage, recoil, parry or visuals.
- Five nonrepeating takes per cue in a 60 kB mono bank, routed through the existing distance, crowd and limiter mix. CC0 sources/edits: `audio/THUNDER-SOURCES.json` and `scripts/build-thunder-audio.py`.
- Verified a play-mode catalog Thunder versus Wobbler fight: the bat scored three physical hits before the audit ended; there was one audible discharge followed by its quieter recharge exactly 240 simulation ticks later. This headless check validates Web Audio scheduling, not speaker listening.

## Timber surfaces and contact follow-up (v0.9.38)
- Fast props and loose equipment crossing the actual creek surface play a spatial recorded splash. Bridge decks, dry land, and steady submerged props stay quiet.
- Timber paths have worn centers, patchy turf shoulders and silty creek banks. Uses the existing vertex colors with no new textures, collision changes, or draw calls.
- See `docs/SOUND-COVERAGE.md` for current gameplay coverage and remaining audits.

## Combined arms and bespoke Foley (v0.9.39)
- **Bowman** is playable, not only a workshop model. Builds a grounded, hand-down draw before releasing; bounded flight uses swept collider tests and sticks into bodies, shields, armor, scenery or moving props. Shield/armor interpose as real colliders rather than letting arrows score health through them. Projectile tuning versus the Footman needs more matchup play.
- **The Ram** winds up behind a brass-horn buckler, drives along one committed line, and must recover. The padded kit leaves his face exposed but the fitted crown still breaks and detaches. Only real, forward shield-face contact can score; no ranged launch or instant defeat. Opposition shields can blunt the hit. No generic sword whoosh substitutes for the launch or clean recorded Ram hit.
- **Spring** gets an original trickster outfit with a gold wrap and mismatched sleeves, without mechanical changes or expanding the comic style to other units.
- **Thunder** wears a light charcoal suit, with different team accent colors and visible head/hands. It adds one shared cosmetic draw when present. It stays on after the bat drops; no extra armor or physics objects.
- Adds 24 Bowman and 7 Ram cues with cue-specific variation and source records in `audio/BOWMAN-SOURCES.json` and `audio/RAM-SOURCES.json`. Wheel strikes still play with the Environment slider down. Crowd QA meters the actual output after the limiter, not the summed inputs.
- Browser audits: `browser-playable-bowman-audit.mjs`, `browser-ram-audit.mjs`, `browser-thunder-suit-audit.mjs`, and `browser-audio-crowd-audit.mjs` against local Vite. Headless audio graph checks are not human listening tests.

## Fighter-first mix and physical model contact pass (v0.9.37)
- Timber's overview no longer puts the fight at a 60 m virtual microphone. Action uses a view-projected listener with zoom attenuation and quieter/farther contacts; river and waterfall still follow the real camera's proximity to the water. Wind is quieter, the creek is silent past its local range, and audible fight/prop sounds duck ambience. **Audio → Environment** adjusts the quieter bed independently of master volume.
- 431 recorded takes: 183 additional variants for real log impacts/rolls/slides, enchanted-log blast, rock rolls/scrapes, light wood contacts and heavy crate/barrel breaks, fragments, detached sword/shield/bat/glove/armor impacts and scrapes, gear pickup/drop/handling, rope lash release, gate and waterwheel material contact, and foliage. Real layered edits use verified CC0 originals; no oscillator Foley, copies from TABS, or generic rock sample for the blast.
- The contact sampler observes real Rapier contacts, closing motion, and support. This gives static scenery material-specific response when struck, without turning nonmoving decoration into constant sound sources. Loose-model and impact audio works with HP damage disabled. Uncharged and charged equipment remain distinct; Spring Fist keeps the only comic text.
- Creek, waterfall, wind, and bird sounds are spatial/contextual. The gate and waterwheel in Timber are fixed models; they make contact sounds when actually hit, not a fictional always-running mechanism. Footsteps still use the real support (bridge above water is wood). Tree/low foliage can rustle on a nearby walking step. No Bowman or other workshop-only model was added to the playable catalogue.
- Test: enable audio in Timber at the stock camera; nearby Wobblers and fighting must lead. Zoom towards/away from the creek. Toss a stone, tap then smash a crate/barrel, and release the ordinary/marked logs. Ordinary logs roll/strike but never blast. See `audio/CONTACT-SOURCES.json` for component sources and `scripts/build-contact-details.py` for assembly.

## Recorded sound library and spatial mix (v0.9.36)
- Replaced synthetic placeholders with 248 recorded, edited CC0 takes (62 human voices, 63 footsteps/gear, 111 combat/prop cues, 12 ambient assets). Six footstep materials: dirt, grass, gravel, stone, timber, and shallow water. Support collider wins over the projected ground (a bridge over the creek still sounds like wood).
- Attack effort, clean hit, armor, shield, armor break/drop, wood/barrels, rock, Spring, and Thunder have separate cue pools. Timing comes from real movement and solver events, not from playing a scripted fight recording. Timber uses a stereo forest bed and a separately positioned creek loop plus occasional local bird calls.
- Recorded takes use nonrepeating shuffle bags, with editorial voice-family casting per fighter. Distance reduces gain and brightness, and world position pans one-shots. The mix keeps per-group and global voice limits, ignores quiet far-off effects, softly caps stacked peaks, and offers a persistent master-volume slider. Audio is still opt-in; banks load only when needed.
- Source/trim metadata: `audio/SOURCES.json`. `scripts/build-recorded-audio.py` combines edited audio into six compressed banks indexed by measured PCM frame offsets. No TABS or other proprietary game audio was used.
- Test on the shared playtest: enable sound, stand on the bridge and then walk through the creek, zoom into/out of a crowd fight, then throw a crate, barrel, or stone. The first-pass visual policy (Spring-only comic text) and helmet clearance remain.

## Helmet clearance and original audio foundation (v0.9.35)
- Comic text is now Spring Fist-exclusive. The CLANG texture and all parry-triggered comic overlays are gone; actual solver parries and non-comic effects remain.
- Detached helmet shells/visors peel away with a bounded physical impulse and keep owner-only collision grace until clear. Live bodies are not repositioned; debris falls and collides normally with the world.
- Enable sound beside Reset camera. The mix is opt-in before any Web Audio context is opened, respects mute after refresh, goes quiet when hidden, and caps simultaneous effects.
- First-pass original Foley, voices and ambience: Timber wind/birds, footfalls and armor movement, body hits, steel/plate/shield, armor breaking, Spring and Thunder cues, and sparse synthesized idle/effort/hurt/battle cries. All sounds are generated from Wobble code, not copied from another game. First tuning priority after playtest: voice character and crowd mix on actual speakers.
- Review with a two-Knight Grid duel, Spring vs Thunder for visual contrast, and a quiet Timber scene for wind/birds. Confirm helmet removal on a real break.

## Knight combat revamp (v0.9.34 candidate)
- Cumulative base: v0.9.33 Heavy Stone / Timber finish, preserving v0.9.32 Knight armor, stance, fixed grips, and all prior playtest paths.
- New Knight AI: committed high and low cuts, shoulder-driven overhead, chambered thrust, occasional defensive sidestep, and one shove per verified shield-face contact. Uses real impulses, no target snaps, no dodge immunity, no contact-free damage.
- Actual committed enemy blade impacts can wear armor more quickly; armor continues to take protected hits with no HP overflow. Existing HP value and Royal Riposte are unchanged.
- Shove uses the same real frontal-contact proof from #123 with a moving-plate rather than incoming-strike gate. This is not a timed parry integration.
- Review gate: repeat the catalog/browser duel, inspect the attack and recovery readability in play, and run independent review before moving the stable alias.

## Stone finish checkpoint (candidate)
- Exact reviewed Producer #116 palette-only port ddce3e85. No new geometry, physics, placement, draw batches or texture assets. Current-base validation pending.

## Knight overhaul checkpoint (inherited candidate)
- Source: B 5087dbd and A e1a64169; actual full-body load, physical upright shield, held soft CCD and hard CCD on drop, overhead attack, plate durability thresholds approximately 1.8×. No HP increase or Riposte yet.
- Combined core, browser and seeded matchup gate pending; only publish after exact candidate passes required checks. Previous live v0.9.31 rollback retained.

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
- General 3D navigation beyond the scoped gallery graph, remaining prop/scenery intersections, visual 1:1 composition, final art and multiplayer are incomplete. One reference image is in the project conversation; the actual image is not checked into this public repository.
- No npm lockfile currently tracked; exact direct dependencies are pinned, but transitive reproducibility is not guaranteed. Add a generated lockfile using Node 22/npm in a separate tested tooling change.

## Physical foundation audit (v0.9.15)
- Newly tagged solid landmarks use the same visual pose and size for collision; stumps use cylinders, landmark rocks use matching convex hulls. Bridge posts/ropes, gallery rails, shed roof, crane stone, axe and waterwheel are physical. Small foliage, cloth and distant scenery are non-solid by design. Planar navigation ignores elevated rails and bridge rails to preserve crossing lanes; full elevated AI remains incomplete.
- Ivy uses ray intersections on the rendered rock geometry. Grass is one static mesh, capped at 4,500 triangles, avoiding paths, water, structures and initial props. Yard height amplitude reduced while retaining shared render/collision triangles. One nonphysical scenery mesh (16,800 triangles) now replaces the flat surround, with an edge-matched height field, distant hills and 114 rooted pine trunks. The actual playable collider remains the 40 x 40 m slab.
- Original reference reopened and compared against two actual Chromium renders at 16:9. Central and secondary rocks moved toward their projected reference anchors, camp shifted forward 1.2m, mine moved 1.2m right and .5m rearward, eastern creek bends forward and narrows, foreground fence follows the dry bank. Both existing physical bridges retained. 383 fixed landmark colliders, including 210 tagged solid shapes (some replace previous rough colliders), six physical stumps and 24 rope segments. Real heavy-body stump contact passed. Measured yard range .776 m, max axis slope .318, walking test reached z=-1.56 while balanced. All 171 tests, benchmark, TypeScript and Vite passed in the sandbox before adding the scenery-root regression. Matched-host simulation sample with ten Timber fighters: 7.262 -> 6.947 ms/tick; contact capture .733 -> .534 ms/tick. This single sample does not establish a general speedup or device FPS. Fixed collider snapshots cached per world to reduce overhead.
- Remaining: workshop/primary bridge foreground alignment, redundant secondary crossing relative to the single visible reference bridge, detailed structure/prop overlap and grounding sweep, complete elevated navigation, final vegetation/art polish. A single perspective image cannot establish exact unseen geometry. No 100% completion claim and no intermediate owner review requested.

## Structural access checkpoint (5287b92)
- Fixed tower railing openings along actual connected gallery directions; trimmed gallery rails and posts outside shared landings. Added physical gate posts/caps/lintel, shed beams, crane beam/brace, and terrain-rooted edge cliffs. Actual Rapier ray tests verify unobstructed rail passages at two heights and three lateral offsets at four tower connections. Full sandbox build: 174/174 tests, sequential performance benchmark, TypeScript and Vite passed.
- The owner requires a rendered preview and approval before major unagreed design changes. The single-bridge alternative (remove the western crossing, move workshop forward, reshape creek) is a visual study only, on separate branch [art/foreground-preview](https://github.com/vilagiadam13-svg/wobble/blob/art/foreground-preview/docs/previews/foreground-one-bridge.md). No gameplay change committed from that temporary worktree. Keep both crossings until owner approves; then implement and validate the alternative. Existing review alias remains v0.9.14.
- Remaining: full gallery locomotion validation, complete grounding/overlap sweep (including timber bundles), reference alignment and fence/path dressing. Foundation is not 100% complete.

## Timber assembly and corridor audit (1ab9a57)
- Stored timber: 18 independent cylinder colliders replace four coarse packing boxes. Shared reference-timber.ts computes terrain-aware lower centres, tangent upper logs and outer rope paths; tests verify contacts, root heights and rope clearance. The trap's five dynamic logs are unchanged.
- Added 24 physical stump roots, 16 tower braces, four bridge underside beams, mine doorway trim and a supporting waterfall shelf. Palisade posts extend into terrain. Tests check actual stump/root impacts and all 22 supply props for initial structural penetration and unintended drift over four simulated seconds.
- Capsule audit of 10 elevated gallery centrelines (31 samples each) found posts, rail intrusions and a cliff blocking corridors. Shifted two corner posts .55m, trimmed right gallery rail/supports away from stair opening and moved left cliff rock 1.1m left/1m back. All 310 samples now clear non-walkable geometry at the tested capsule size. This is not a full traversal test: overlapping sloped deck/landing surfaces still need transition work and elevated AI routing remains incomplete.
- Exact code checkpoint 1ab9a57: full sandbox build 179/179 tests, sequential performance benchmark, TypeScript and Vite passed. Chromium actual render captured at 16:9: [current checkpoint](previews/timber-physical-checkpoint.jpg). No browser FPS measured. The render still differs from the original in foreground composition; single-bridge study remains pending explicit approval. Stable review alias unchanged. Do not mark the foundation complete yet.

## Current task queue
[Timber milestone backlog](TIMBER-BACKLOG.md) is the authoritative task list. TF-01–07 complete for their stated acceptance scope; TF-08 blocked on one-bridge design decision; TF-09 onward available for work. c689c54: 181 tests verified isolated physical gait. Latest code 9cee6ff: **184/184**, full build and sequential performance benchmark passed. Actual navigation exercises six ramp routes and two disconnected elevated platform routes. Browser manual goal selection verified y=3.25 deck and y=-.127 yard surface; marker follows selected height; no page errors. No review promotion.

## Latest physical shell and reference audit (ba80fcd)
- Full sandbox build verified on matching Git blobs: 186/186 tests, sequential performance benchmark, TypeScript and Vite. Added 13 convex hulls for exposed mine stones and tower roofs, with 52 actual render-vs-collider ray samples; large gray rock hull coverage regression. Mine entrance remains open. Ten-Wobbler Timber sequential sample: 7.563 ms/tick, navigation .074 ms/tick (not device FPS).
- Reference reopened, actual Chromium screenshot and 16:9 anchor projections compared in [TIMBER-REFERENCE-AUDIT.md](TIMBER-REFERENCE-AUDIT.md). Central rock, gate, crane and ramp toe are close; workshop, main bridge, mine threshold and waterfall have remaining mismatches. TF-09 and TF-10 remain open; TF-08 design approval still pending. No preview promotion.

## Intermediate owner-requested preview (2026-12-16)
- Vercel READY: dpl_HdKBdJxodah1HFxjjzfTmiRMSv3R, exact source 62b769fb0f021eb2cbd80675897097616743f451. Separate preview https://wobble-warfare-foundation.vercel.app/ragdoll.html; deployment protection redirects unauthenticated requests to Vercel login. Existing stable review alias unchanged. No production promotion.
- Local full suite 186/186 and Vercel build/benchmark successful. Headless Chromium mobile viewport 832x384: Timber canvas rendered, controls loaded, FFA toggle worked, no page errors; zero fighters in this smoke check, not a complete mobile battle test. Vercel runner 10-fighter sample 16.302 ms/tick, p95 25.677 ms; not comparable to local sample without matching environment. TF-11/12 remain open.

## Owner hotfix: grab bounds and terrain shading
- Exact code 2e00a8a: removed hard-coded Grid grab bounds from Timber, preserving Grid behavior. Timber horizontal bounds ±19.85 m, lower creek clearance and actual walkable-surface raycasts. Fixed wheel depth clamp relative to camera.
- Terrain meshes no longer cast shadows onto their own shallow surfaces; they still receive structure/character shadows. Verified before/after Chromium render and touch drag test. Full sandbox 189/189 tests, sequential benchmark, TypeScript/Vite passed. Real-device verification pending.
- Preview deployment READY dpl_CneCJojoiSJmA1JGuLqnbC5G3GFB, exact source 2e00a8a6b15c2a39a94e7264dba061e265ebbbb4. Foundation alias reassigned: https://wobble-warfare-foundation.vercel.app/ragdoll.html. Stable review unchanged.
- Resume remaining foundation backlog after these hotfixes.

## Editor input checkpoint
- 1e81ebe: removed left-click placement branch; F confirms, touch uses explicit confirmation. Added camera-relative free-look, orbit and movement helpers in editor-camera.ts. Existing grab and weapon controls retained. Full sandbox 191/191 tests, sequential performance benchmark and TypeScript/Vite passed. Chromium desktop and touch Grid browser audit confirmed no spawn from click/tap, F and Place button spawn, left orbit and right free-look and WASD, Escape cancels. Real device and full Timber browser audit still pending. Preview deployment dpl_L4PDsMp3LBQFaNaix9kAKLewVGXv initiated; do not claim alias updated until READY and verified.

## Owner hotfix: joint stability, walkable damage and coplanar faces
- Code 3c29c9b, full sandbox 196/196 tests, sequential performance benchmark, TypeScript/Vite successful. Actual same-camera Chromium render inspected. Coplanar box faces use polygon subtraction, not collider or depth offsets.
- Extreme grab force distributed through rig; divergence safety caps (60m/s linear, 180rad/s angular trigger), anchor repair at .48m active/.32m limp. Normal physics not reset. No guarantee of zero transient gap; real-device performance remains unverified. First attempt caused four regressions; corrected without weakening tests. Deck damage fixed with proper static surface handling and central-mass/normal speed gates; real falls and fixed-wall collisions still damage.
- Vercel deployment dpl_4iexNUC6Z692gCKmrmqD4uuNJxf5 for exact code. Check READY before changing foundation alias. Previous editor preview dpl_L4PDsMp3LBQFaNaix9kAKLewVGXv was assigned to foundation alias. Stable review unchanged.
- Resume foundation tasks TF-08–13; major one-bridge study approval still pending. Grappling is a future proposed feature, not implemented.

## Worn yard and mobile placement checkpoint
- ff565fd: gently reduced terrain amplitude (.68 to .62) and additional path wear mask (.90 to 1.0); shared reference-paths.ts drives paint and height. Several stronger flattening candidates broke cross-gallery navigation and were rejected. Final yard range .686m, max axis slope .290, 638 nonflat vertices; actual walk variation .115m. 197/197 tests, sequential benchmark and TypeScript/Vite passed.
- Direct touch placement restored on Timber: select catalog entry, viewport scrolls into view, tap terrain to spawn, drag to orbit. Multi-touch suppression; desktop F still required. Chromium touch tests confirmed spawn and no spawn from swipe. Real device confirmation pending.
- Preview dpl_8hPZMSK9hgph2jmY9R1niLkvHnuo created from ff565fd. Confirm READY before reassigning foundation alias. Resume TF-09/10 and browser/performance gates; TF-08 still needs explicit approval.

## Structural support and browser combat checkpoint
- 4c1cc86: anchored waterfall shelf to actual creek bed, added waterwheel axle/bearings/supports and camp frame, adjusted lamp/log attachments. 199/199 tests and build passed.
- b9d5096: committed reusable browser-gameplay-audit.mjs, optimized zero-work impact contacts without changing damage thresholds, fixed duplicate ground effect counting with regression. Exact committed code passed **200/200 tests**, sequential performance benchmark, TypeScript/Vite, and actual Chromium browser gameplay test. Desktop spawned four fighters via editor F, mouse clicks did not spawn; 600 actual app steps, 19 hits, blue wins with two survivors. Mobile emulation 393×852 spawned two fighters by tapping, 420 steps, eight hits. No page errors. Fixed stepping isolates actual app gameplay from slow software rendering; short live animation-loop sample also ran. Not full trap/pickup/corpse browser coverage.
- Matched-host single 10-fighter simulation sample 7.368→7.117 ms/tick, p95 12.536→10.818, cleanup 1.011→.606 ms/tick. Chromium software renderer 1 FPS; not representative of device performance.
- Browser audit usage: install optional Playwright 1.66.0 without modifying package files (`npm install --no-save --package-lock=false playwright@1.66.0`), install Chromium (`npx playwright install chromium`), run local dev server on port 4173, then `node scripts/browser-gameplay-audit.mjs`. Set CHROMIUM_PATH for an existing browser. Test instrumentation is confined to local dev responses; no production debug hooks.
- TF-08 still blocked on single-bridge approval. TF-09/10/11/12/13 remain open. No claim of complete foundation.

## Barrel destruction checkpoint
- TF-22: `barrel-shell.ts` defines twelve tapered staves and two lids; intact art and fragment art share panel geometry. Seeded groups yield five or six rigid bodies with fourteen total colliders. Hoops remain attached to wooden sections; they are not extra physics bodies. Intact cylinder collider retained to avoid changing settled terrain fixtures.
- Fracture uses actual measured contact work, higher resistance than crates, no ordinary contact damage. Fragments conserve total mass (12kg), inherit velocity and angular velocity, and receive a bounded mass-balanced separation. Crates and barrels share the existing 24 physical fragment cap; if the pool is full, further fractures are deferred. Held barrels defer fracture until release.
- Seven new tests and **207/207** full suite, TypeScript/Vite and sequential performance benchmark passed. Chromium actual heavy collision, fragment mesh generation and reset cleanup passed; inspected actual intact/broken renders. Browser audit script `scripts/barrel-browser-audit.mjs` uses same local Playwright setup as gameplay audit. Synthetic test applies a stone's initial velocity; it does not claim manual player interaction or hardware FPS validation.
- TF-23 added to track repeatable integrated gameplay validation; TF-08 still needs approval and remaining foundation tasks remain open. No guarantee of bug-free/glitch-free behavior until observed on real devices, and even then no absolute guarantee.

- Follow-up browser input audit used production raycaster, pointer grab and actual simulation steps on a rendered barrel fragment; moved .389m during the drag. Reset cleared fragments. Re-ran desktop/mobile combat and barrel browser audits on exact committed source f95d572 successfully. 10-fighter simulation sample 7.208 ms/tick vs earlier 7.117; p95 10.319 vs 10.818. These are isolated samples, not hardware FPS guarantees.
- Preview dpl_FxktiEcp7B8U2co62CHFQ8opcyju READY, exact gameplay source f95d572; foundation alias verified pointing to it. Stable review unchanged.

## Next action
1. Resume TF-09 landmark inventory and reference-anchor comparison; then TF-10 collision/grounding audit. TF-08 remains blocked until single-bridge composition is explicitly approved. Do not wait on it to execute independent safe tasks. Owner requested review only when foundation is complete.
2. If a physics defect persists, reproduce and isolate it in a new `fix/` branch from `develop`; no further map changes yet.
3. Maintain performance regression coverage; if device FPS remains low, profile GPU/browser rendering separately. See [Timber foundation](timber-foundation.md).
4. Keep final art, broader maps and multiplayer for later milestones.

Architecture: [ARCHITECTURE.md](ARCHITECTURE.md). Workflow: [DEVELOPMENT.md](DEVELOPMENT.md). Historic implementation notes: [README](../README.md), [arena design](arena-design.md), [Timber foundation](timber-foundation.md). Earlier notes may describe superseded implementations.
