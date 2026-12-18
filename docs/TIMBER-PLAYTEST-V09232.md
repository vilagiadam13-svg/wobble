# Timber Fort playtest v0.9.232

This is a larger integrated prototype playtest, not the alpha release.

## What changes from the previous hosted build

- **Powder Juggler:** an ember travels down a visibly shortening cord. The compact blast moves real ragdolls, shoves props and fractures nearby exposed wood, without crossing fixed cover. A direct, credited field recording replaces the layered attack; the warning is a real quiet flame recording. Red and blue Juggler workwear now has sculpted fabric and boots while retaining the eyes and mustache.
- **Bowman:** the ordinary arrow nocks on the real centerline. The draw wrist fits the string without going through the torso in the verified poses. The mantle leaves room at the sleeve, and a dropped bow is easier to grab by its real handle. Ordinary arrows have no colored travel trail.
- **Knight and damage feedback:** clean heavy cuts on unarmored opponents turn the upper body away from the contact rather than merely sliding the whole pose. Scored health and total linear impulse do not change. Exposed blade and arrow hits have different visual accents. Blunt reactions are restrained; steel and shield catches don't receive flesh effects.
- **Timber and performance:** both bridge approaches have fitted planks, edge hardware and wrapped posts, with the original physics preserved. The 50% Performance mode draws simpler round body and joint silhouettes, with original picking shapes and normal graphics intact. Walk-in battle cries are gone; idle chatter and the actual fight sounds remain.

## Regression proof

Fixed actual playtest fixtures verified starting a fight, solver scoring, mouse and touch placement, camera framing, persisted graphics and Blood Off, trap release, and reset. Prior exact leaves of this candidate verified the improved ranged pose with clipping tests, handoff and re-shoot after returning a bow, sound fallback after denied asset requests, Powder props/knockback, real parry contact, and walking over both bridge surfaces without taking damage. Whole-battle health and rigid-body fingerprints matched with blood enabled and disabled.

In a controlled 16-fighter Timber camera comparison, Performance submitted approximately 26–28% fewer triangles across shadow choices without changing draw counts or simulation fingerprints. Balanced kept identical mesh totals. These are geometry measurements in the hosted browser, not a frame-rate promise for a physical phone or laptop.

Open alpha gates include real-device frame pacing, further Timber detail, a full uncoached playtest, and listening verification of the remaining older audio. See [the Timber alpha verification log](TIMBER-ALPHA-VERIFICATION.md) and [major checkpoint scope](TIMBER-PLAYTEST-CHECKPOINT.md).
