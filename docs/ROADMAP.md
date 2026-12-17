# Wobble roadmap — Director / Producer, 2026-12-17

Source of current assignments: #8. This is a staged roadmap, not a blanket write reservation. Prioritize a small playable, performant, genuinely funny sandbox over feature count. Staff are flexible; split work by files and interfaces, not permanent silos. Independent non-author review and Director integration approval remain mandatory.

## M1 — Timber Fort physical foundation and verification (active)
- P0: reusable exact-SHA Chromium CI; #12/#13 pilot passed on foundation a631d5457102ca7d0e8894736f98bfa8a3ba3b4c. Producer owns isolated workflow; QA #9 independently verifies. Fresh candidate runs required.
- P1: gate brace collider test and bounded correction (#10); reference alignment TF-09/10, original image needed for new landmark changes. Preserve both bridges until TF-08 single-bridge visual study approved.
- P1: reproducible physical parry regression (#11), deterministic fragment-grab audit (#14), touch gesture/control, integrated trap/pickup/corpse/reset smoke TF-11/23. No duplicate TF-17/20/21/22.
- P1: measure actual performance on matched real device, Grid/Timber, seed 42, 1/6/10 fighters. Compare frame time, simulation and rendering, dropped ticks, cleanup and body counts. Owner's older ~5 FPS report remains unverified on current build. Do not trade away physics quality blindly.
- Exit: no unresolved critical reproduced defects; integrated candidate passes unit/build/browser checks, real device controls and measured performance reviewed, map reference comparison and explicit foreground decision, Director accepts #7 integration to develop. Production remains separate #3.

## M2 — Active ragdoll and combat polish
- Establish reproducible standing/walking/turning/stumbling/recovery/drag and crowd baseline. Fix measured defects; no broad retuning.
- Unarmed fights: readable wind-up/contact/follow-through, varied attacks, meaningful reaction, locomotion toward target, reliable pickup/drop. Explore grappling as a separately approved prototype with escape/release, no infinite forces or joint explosions.
- Exit: seed-based battles and manual review demonstrate fun readable physical combat and bounded stability/performance; existing weapons still behave as intended.

## M3 — Equipment foundation and basic medieval roster
- Design reusable equipment interfaces before expanding roster: grip/attachment, collision shape and mass, contact attribution, pickup/drop, damage source, optional ability/cooldown and AI use. Avoid duplicating existing Thunder Bat and Spring Fist.
- First prototype: one ordinary footman archetype with basic sword (or club) and a single helmet. Footman is a loadout, not a forced new character class. Next: spear and shield; then axe, chest armor, other pieces.
- Zoned armor design intent: intact helmet intercepts covered head hits, durability absorbs eligible damage instead of routinely reducing body HP. Uncovered zones still take damage; broken/missing armor no longer intercepts. For initial prototype consider no HP overflow on the breaking contact, with subsequent exposed hits damaging normally; Director review before setting exact rules. Impact still transfers momentum/knockback, and coverage must not imply invulnerability to unrelated falls. No duplicate armor/body scoring for the same hit. Visible damage/break state and detached fragments with capped count/lifetime; no rigid-body leaks or unstable attachments. Later consider torso/limb coverage, gaps, weapon-specific penetration only with explicit design decision.
- Exit: actual helmet-on/off, break/exposed, body-zone, cleanup and pickup tests, clear visual distinction, Director approves models and playfeel. No blanket percentage damage reduction as primary mechanic.

## M4 — Chaotic weapons lab
- Concepts first (#15), small prototypes with distinct physical verbs. Candidate roster (not commitments): basic club, sword, spear, axe, shield, pitchfork, broom and frying pan; warhammer (weight/impact), hook (pull/off-balance), giant shield (push/block), flail (swing/momentum), rocket hammer (recoil), wizard staff (strange bounded force), oversized improvised props. Keep Thunder Bat and Spring Fist.
- Each prototype needs a clear silhouette, grip/contact, force and cooldown limits, counterplay, funny failure case, cleanup and AI/manual use; test one at a time, optionally divide parallel work by model, mechanics and independent testing.
- Exit: a small excellent equipment set; no redundant gimmicks or unreviewed mechanics.

## M5 — Visual identity and audio
- Polish Timber's model/detail, vegetation, lighting, distinct Wobbler faces, impact effects and sound. Real rendered previews and performance comparisons before major art choices; keep XP/Vista debug UI as internal tooling, later design player UI separately.

## M6 — Complete sandbox, then player-controlled party arena
- Usability, spawn/loadout workflow, repeatable scenarios, settings and performance. Player control prototype, then party arena. Multiplayer/networking is future scope only after Director approval and stable local physics.

Concept previews must distinguish real game/model renders from illustrative art. Every task must have an explicit reservation, test/acceptance criteria and a non-author reviewer before integration.
