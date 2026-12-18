# Frost Bowman: isolated playable prototype

The existing Bowman remains his own normal kit. Enable the separate Frost Bowman only in the local Ragdoll Lab with the frost prototype flag. Normal play and the normal lab hide the slot. There is no new live link or public deployment. The Frost-only lab also has a fixed 3v3 skirmish against a Knight, Powder Juggler and Thunder unit; the ordinary demo roster is unchanged. The model workshop and game share the open-face blue-steel Viking helmet, short carved horns, riveted bronze trim, winter fur, and embroidered mantle. The regular Bowman keeps his hood.

## The actual combat loop

- A clean first hit applies 63% walking pace for up to 3 seconds. A second hit in that window refreshes it at 32% pace; a third stops deliberate movement and attacks for 0.8 seconds. Those are real swept arrow contacts, not timer-only casts. The freeze leaves the active balance controller and physical forces in charge: a frozen unit can still be shoved, fall or be grabbed.
- Thaw begins with one 8-HP hit, shatters the visible ice, and ramps pace back over 0.4 seconds. Hits still do their usual arrow damage during the freeze and recovery, but cannot extend the freeze or immediately restart it. Breaking contact long enough clears all unspent stacks.
- Hard cover and a physical shield stop the arrow. A friendly directly struck can still take arrow damage but never chills. Ordinary arrows, core damage/impulses and the normal roster are unchanged. Recycled actor slots never inherit the frost state.
- The released frost arrow gets a narrow icy wake. Faceted ice grows around the boots, climbs the shins, then reaches the body at full freeze. It breaks into fragments on thaw; reduced motion keeps the phase silhouette without flying shards. The aura uses one instanced draw only while a Frost arrow is flying.
- The prototype has three separate spatial cues: first/second hit, full freeze, and thaw fracture. They are edits of licensed recordings of actual ice, not synthesized audio. See [Frost source and license credits](../audio/FROST-SOURCES.json). The bank is not fetched by the ordinary playtest.

## Verification and release

- Focused physics tests use actual arrow sweeps, a physical Knight shield, hard cover, friendly collisions, and a live walking controller. They check two levels of slowing, capped freeze, one actual thaw injury, a recovery window, and clean rig reuse.
- Eight deterministic 20-second mixed 3v3 runs pair the classic with Frost on Grid and Timber, two scenery seeds each. Fixed roster and placements, six standard AI controllers; the archer kit is the only matchup change. Frost naturally froze and thawed an enemy once in each Timber run (7 arrows, 7 total arrow hits, 5 chill events in each); the Grid opponents stopped all eight Frost shots on metal, wood or stone in both runs. These are fixture results, not a balance sign-off. The regular kit never emitted Frost cues; no run needed solver repair.
- The in-engine capture script places actual catalog units in Timber and steps to a real fully drawn, visibly nocked arrow. The focused fit audit also checks both ready/draw eye sightlines, compact horn dimensions, unchanged grip, and the regular Bowman hood.
- Wider matchups and human listening are separate from automated verification. The game has not been published or promoted. The next protected playtest target is a genuinely integrated v0.9.280, not this isolated build or an alpha.
