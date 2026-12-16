# Wobble Warfare — Physics Labs

**Start here: [current checkpoint](docs/CURRENT.md) · [developer workflow](docs/DEVELOPMENT.md) · [architecture map](docs/ARCHITECTURE.md) · [agent instructions](AGENTS.md).**

The current integration line is `develop`; `main` is reserved for owner-approved releases. The live review URL and verified gameplay SHA are recorded in CURRENT.md. Use Node 22, `npm install`, `npm run dev`, `npm run test:terrain` for focused terrain regression, and `npm run build` for the full gate.

The notes below are historical and may describe superseded versions. The current checkpoint and actual source take precedence.

v0.3.0 active-ragdoll prototype. Install Node 22, run npm install, npm run dev; npm run build runs tests and type checking. Physics Lab and Ragdoll Lab are separate pages. Six passive dummies maximum, same world, 90 rigid bodies and 84 joints. Drag limbs/joints, shift drag pans, empty drag orbits, WASD/QE camera movement. Mouse spring stops at the floor with shape-dependent clearance. Fixed seeds reproduce starting perturbations, not every possible interactive trajectory. Shadows opt-in. The original archive is retained as historical data; source files are authoritative. Git integration must be verified separately. No active balance, walking or combat yet.


## Chapter 03 — Active Ragdoll prototype
The Ragdoll Lab now includes an experimental active controller: capped PD torque control across the existing joints, upright posture correction, a foot-support/centre-of-mass balance hint, and a simple tuck/extend recovery state machine. Mouse dragging remains a physical spring and is not replaced by kinematic movement. Active muscles and automatic stand-up can be disabled independently; strength is adjustable. This is a first controller prototype, not learned locomotion or a finished get-up animation. It does not create fixed anchors or apply a hidden upward force.

## v0.3.1 — grounded balance correction
The first controller oscillated and did not demonstrate actual standing. This replacement runs native damped joint motors in Rapier's solver instead of per-frame explicit torque PD for individual joints. A grounded stance preset starts on the floor, without the passive drop's initial shove. Contact-gated gameplay assistance applies bounded upright angular impulses and paired leg/hand support impulses (equal and opposite linear impulses, real floor reaction). This is an assisted procedural controller, not an anatomically pure muscle simulation. Native motors have finite gains but the pinned JavaScript API does not expose a hard motor-force limit. Tests now assert real pelvis/torso height, inclination, foot contacts, anchor integrity and sustained recovery rather than only state transitions. Recovery from arbitrary poses remains experimental.

## v0.3.2
Grabbed limb chains yield to mouse manipulation and held feet are removed from the balance support set. Idle head/arm/wrist motors, nearby-dummy gaze, contact-gated hand assistance during recovery. Compact XP-style controls with browser-local preferences; physical scene state is not persisted. No walking or combat yet.

## v0.3.3 — target walking lab
Place a ground marker with Place goal; all active units approach it with spaced destinations. Experimental contact-gated assisted gait with alternating swing legs and solver motors; no teleportation. Grab, Camera and Place goal modes work with pointer/touch, and Camera mode allows native OrbitControls pinch gestures. Preferences retained, goals reset with the scene.

## v0.3.4
Brisker assisted gait, greater knee/hip excursion, longer steps and counter-swinging arms. Head tracking prioritizes the navigation target during locomotion, independently of idle animation. No changes to the mobile layout or physical grab controls.

## v0.3.5 — gait coordination
World-space swing-foot targets, geometric hip/knee/ankle coordination, a stance-aware forward speed limit, upright trunk assistance, and head pitch compensation. Locomotion remains a contact-gated assisted physics controller. New tests measure actual torso/head posture, foot placement and alternating arm motion during walking.

## v0.4.0 — Boxing experiment
Two active dummies pursue each other, alternate guard and strike, and transfer real collision impulses. Damage is a game-calibrated function of the normal contact impulse and relative closing speed with body-zone multipliers. No damage without a contact; each swing can score once. Zero HP disables active motors and recovery. No real-world injury model. Health bars appear in boxing mode; reset returns to sandbox.

## v0.4.1 — reactive boxing
Fighters observe the opponent's incoming fist, choose a physical guard or a brief lateral lean, and may counter after defending. Real arm contacts absorb strikes; guard never grants invulnerability. Reactions have a short decision interval to prevent perpetual defense, not a stamina mechanic. Counters are attempts, blocks are counted from actual arm impacts, and dodge attempts are counted separately from confirmed blocks. No fatigue.

## v0.4.2 — continuous FFA sandbox
Auto fight defaults on; Add dummy joins the current fight and resumes simulation. Fighters retain HP between arrivals, retarget living opponents and score actual fist contacts even against bystanders. Optional removal after 1.5 simulated seconds frees bodies, colliders and slots for further spawns; held corpses are retained until release. Cap 12 concurrent ragdolls to bound mobile workload; this is not a measured mobile performance guarantee. Auto fight off resets to the walking sandbox. FFA uses earlier approach braking, backward steps at clinch range and shorter punch extension; the old duel controller remains available for regression tests. No fatigue.

## v0.4.3 — wild brawling (FFA)
Four different physical attack trajectories (jab, hook, uppercut, haymaker), staggered cadence and short combo sequences, grounded arcade lunges, recovery movement, and fixed strike endpoints that can miss. Real contact impulse and relative speed still determine HP damage. Strong confirmed hits also receive an explicitly arcade-tuned, bounded reciprocal recoil impulse and brief muscle weakness; not fatigue or a real injury model. Pooled contact rings visualize impacts. Legacy duel tests remain as regression coverage.

## v0.4.4 — Brawler motion and KO continuity
FFA-ready arm pose uses stronger joint motors, small controlled gait swing and weaker motors only during active attacks/stagger. Faster combat-only pursuit gait and turning; ordinary walking unchanged. Whole-body directional arcade recoil follows confirmed contacts. KO releases every motor and disables neck elasticity without changing transforms or velocities; the same dynamic bodies continue simulating. This is original gameplay tuning inspired by TABS's publicly described wobbly physics, not a reconstruction of its source.

## v0.4.5 — controlled ready arms
The FFA ready posture now tracks each fist in torso-local space with a bounded reciprocal physical actuator and relative angular-motion damping, rather than relying solely on shoulder and elbow angles. Idle and pursuit share a compact stance, with a small fore/aft gait pump. Attack and defense retain independent hand control. Grab, fall, stagger and KO bypass the ready-arm assist. New tests measure actual torso-local hand tracking in idle and turning pursuit.

## v0.4.6 — relaxed wobblers
Default FFA posture is arms down beside the hips, with slight elbow flex and controlled fore/aft swing in pursuit. The nonattacking hand stays low and the striking hand returns to rest after contact; raised guard is reserved for defensive reactions. Existing physics strikes, stagger and KO remain. Ready-stance tests verify low hands and lateral stability during standing and walking.

## v0.5.0 — Thunder Wobbler
Optional armed FFA fighter with the approved V2 bat profiles, scaled to .82 for the current rig. The bat is its own CCD dynamic body with a spherical grip joint and physically steered swing. The four core segments show the two-second (120 fixed ticks) recharge. First valid damaging weapon collision discharges a large game-tuned whole-body recoil and one-second stagger; misses do not spend charge. Uncharged contacts still use ordinary impact damage. KO releases the grip without changing velocity; cleanup removes the dropped weapon along with its owner's slot. No real-world electrical or injury simulation.

## v0.5.1 — Thunder swing
Alternating side-to-side swing arcs, raised carry pose, follow-through and separate solid handle/barrel colliders. Only the barrel scores weapon damage. Charged recoil impulse doubled; four lights switch off on discharge and return one per 30 fixed ticks.

## v0.5.2 — hand-bound weapon physics
Replace the freely spinning spherical grip with a fixed relative hand transform, while the armed right wrist gains bounded three-axis articulation. Lower and damp physical swing torque through the hand/forearm assembly. The released rigid body keeps momentum, gravity and floor collisions; former-owner collision exclusion prevents overlap impulses on release. Add direct tests for hand/weapon relative orientation, grip separation and drop/floor settling.

## v0.5.3 — Wobbler personality
Larger independently sized eyes and pupils, individual deterministic blinking and eased gaze toward nearby living units. Closed eyes after KO. Seeded subtle per-unit head, hand, limb thickness and foot width variation uses matching physical collider sizes and mass, keeping original skeleton lengths and anchors for controller stability. The original unvaried rig remains available to regression tests.

## v0.5.4 — Spring Fist prototype
Low-poly red glove, blue-gray launcher, gold star and exposed seven-turn spring. Two dynamic bodies, fixed hand grip, constrained prismatic travel and reciprocal extension/retraction forces. Glove-only collision damage while firing, one hit per shot. Drops on KO, removed with owner slot. Based on concept art, not exact image geometry.

## v0.5.5 — Comic Spring Fist
Ranged melee spacing with retreat at close range, consecutive aimed ticks before firing, 1.65m physical travel, extension-dependent glove size (up to 1.85x) and matching spherical collider. Stronger capped arcade recoil on confirmed glove hits and pooled BANG! sprites. 1.60s attack cycle. Thunder and plain Wobblers unchanged.

## v0.5.6 — Crowd Pop
Confirmed Spring Fist hits trigger one radial splash pulse (1.85m radius, falloff damage and launch), stronger direct launch and shorter recoil on the shooter. Thunder Bat reacts with a cross-body guard; an actual held-bat contact takes priority over simultaneous body damage, cancels the glove shot without arcade damage or launch and triggers CLANG! rather than BANG! Physical rail retraction gets a short damped bounce, with visual squash/stretch and roll. No changes to normal or electric damage values.


## v0.5.7 preview — Full-arm Thunder swing
Shoulder-centred physical swing targets for upper arm, forearm and hand, with reciprocal torso reactions and secondary bat orientation assist. Fall-bracing reflex for unoccupied hands in combat. Preview UI version is explicit. No changes to electrical damage or recharge.


## v0.5.8 preview — Stable Thunder grip
Three-axis grip orientation servo with axial roll damping, revised carry pose, weapon-distance approach/retreat band, close-range windup cancellation and coordinated grounded body turn during windup/release. Barrel-only hit rules and real collision remain unchanged.


## v0.5.9 preview — Spring Fist mark and Thunder handling
Centred, flattened X-shaped glove bandage on the striking face. Thunder Bat mass reduced below 1 kg, rotational damping lowered, and the strike phase now uses the dedicated full-power orientation servo with stronger upper-arm, forearm and hand drive. Barrel-only contact and existing electrical damage/recharge rules are unchanged.


## v0.6.0 preview — Physics sandbox
Collision damage uses actual contact impulses and pre-solver closing velocity, independently of AI intent. Toggle Auto fight without resetting; toggle Collision damage independently. Grab a body or weapon with the mouse, Q/E to roll, R/T to tilt, F to fire a held Spring Fist, G to detach a held weapon. Detached Thunder Bat discharges on a physical barrel hit; same weapon recharge applies. The existing AI damage path is deduplicated against physical impacts per victim per tick. No standalone weapon spawning yet; spawn an armed unit and detach its weapon.


## v0.6.2 preview — Interactive Sandbox
Thunder uses a stiff neutral wrist with a single ±12° hinge and a forward-angled fixed grip; the swing moves through the arm, while retaining the four-second recharge. Player grab uses a whole-rig mass allowance so limbs can lift the complete character. Add independent bat/fist, crate, barrel, or heavy block from Sandbox objects; loose weapons use the same manual controls (Q/E roll, R/T tilt, F fire). Props are actual dynamic colliders, including collision damage, and all objects reset with the arena. Maximum 24 props and 12 independently spawned weapons. Obstacle pathfinding and combat sounds are not included yet.


## v0.6.3 preview — Arena Workshop
Original low-poly wood-and-iron barrel, braced plank crate and bevelled stone block, with shared mesh geometry and matching existing physics envelopes. Bat mouse control uses centre-of-mass translation and inertia-aware orientation control; Q/E and R/T still rotate it. Bat mass is 0.96 kg. Prop-aware ground navigation uses short cached grid detours for both combat and manual goals; no teleportation. Spring Fist and the powerful ragdoll grab remain unchanged.


## v0.7.0 preview — Sandbox Editor
Select an entity from the XP-style catalog; F or click places it at the ground cursor, Q/E rotates, Escape cancels. Green/red ghost and footprint indicate availability. Build a scene while paused, then Run. F still fires held Spring Fists outside placement mode. Configuration auto-saves under the existing localStorage key and can be exported/imported as a versioned JSON file. Use the same review hostname across releases to preserve browser-local settings; deployment-specific URLs have isolated storage.

Accidental injury now uses normal contact effective mass (including rotational inertia), relative closing speed, and measured impulse work. Body-zone energy thresholds filter low-energy steps and bumps. Weapon-specific electrical and spring effects still require actual collisions. The existing intent-based combat scoring path is retained for compatibility; the ordinary damage calculation is an arcade calibration, not a medical model.


## v0.7.1 preview — Team Battles
Choose Red or Blue above the entity catalog to assign new Wobblers. Team color affects skin, clothing, health bars and living counts; AI selects and defends against opponents only. Actual incidental body, weapon and Spring Fist area contacts can still harm allies. Neutral objects are not assigned to a team. Team selection is saved using the same config key and export format. Limits: 32 Wobblers, 64 props and 32 loose weapons; high fighter slots share a collision membership bit but use exact weapon-owner filtering through Rapier contact hooks. The existing stable review hostname is retained. Performance at maximum population depends on device.


## v0.7.2 preview — Combat Mobility
Thunder chamber shortened to 160 ms with a committed release that is not reset by transient range and yaw changes. Walking foot targets are shorter, with rounded shoe visuals, original stable colliders and bounded combat sole stabilization. Navigation includes fallen ragdoll footprints; a small grounded hop can assist a nearby low corpse crossing. Player possession is deferred in favor of combat and arena development.


## v0.7.3 preview — Weapon Scavenging
Unarmed AI chooses a nearby, settled dropped or loose weapon if its nearest opponent is sufficiently far away. Claims prevent multiple bots chasing the same weapon. It approaches, crouches, reaches, aligns and attaches the existing rigid body, retaining charge and identity. Enemy proximity cancels scavenging. Weapons from removed defeated fighters persist when loose slots are available. No player possession or new arena geometry yet.
