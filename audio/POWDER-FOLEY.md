# Powder Juggler one-shots

The six dedicated cues replace wood/arrow/rope fallbacks. 25 recorded edits, 104 kB total: five rubber-and-fabric bounces and four each for costume preparation, hand/lob, a soft dropped toy, a short latex warning and a little party-balloon pop. Intended material: close rubber, worn leather and dry air, no gunshot, firework, blast or generated oscillator. The pop is deliberately smaller and rounder than Thunder; the warning is a quiet one-shot, not a beeping loop. Existing positional attenuation, master ceiling and crowd voice budgets still apply.

All original takes are CC0. `POWDER-SOURCES.json` identifies the original page and exact edited file, trim, filters, offset and fades of every layer. The five new inputs are the public high-quality previews of:
- [Rubber ball bouncing, SomeoneCool15](https://freesound.org/people/SomeoneCool15/sounds/423778/), `rubber.mp3`
- [Bouncing Ball Recordings, yfjesse](https://freesound.org/people/yfjesse/sounds/734241/), `rubber2.mp3`
- [Soft Balloon Pop, qubodup](https://freesound.org/people/qubodup/sounds/182856/), `balloon.mp3`
- [Balloon pop, Huminaatio](https://freesound.org/people/Huminaatio/sounds/266981/), `balloon2.mp3`
- [HiRes Balloon Scratching Sounds, RokZRooM](https://freesound.org/people/RokZRooM/sounds/417433/), `squeak.mp3`

Run `scripts/build-powder-foley.py` from the repository root with the five preview files plus the existing CC0 impacts and contact-details one-shot directories. Dependencies (FFmpeg, NumPy, SciPy) are build-only; the committed MP3 and bank index suffice for the game. Decoded one-shot peaks range from −17.58 to −12.50 dBFS before the game mix. Chromium's actual playable catalog battle scheduled the prepare, lob, bounce, warning and pop from the dedicated decoded bank and still resolved the gameplay impact. The interrupted hand-drop path is covered by the physics tests.

## Current warning and blast

The former squeak and layered Powder remix are not used in play. The individual recordings are [EXPLODE_FIRECRACKER.wav](https://freesound.org/people/keng-wai-chane-chick-te/sounds/462363/) by keng-wai-chane-chick-te (CC0), backup [Firecracker Explosion](https://freesound.org/people/unfa/sounds/609588/) by unfa (CC0), and the trimmed flame-only portion of [match strike 04.wav](https://freesound.org/people/tim.kahn/sounds/193297/) by tim.kahn ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). The last was trimmed, faded, level-adjusted and filtered; no changes were made to its speed. The clips have not been mixed together or synthesized. See [asset manifest](POWDER-CLEAN-SOURCES.json).
