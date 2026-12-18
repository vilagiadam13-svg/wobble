#!/usr/bin/env python3
"""Assemble the licensed Ram attack takes: python scripts/build-ram-audio.py PATH_TO_RAM_FOLEY."""
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import wave

root = Path(sys.argv[1])
manifest = json.loads((root / 'ram-manifest.json').read_text())
rate = 48000
samples = bytearray(round(.075 * rate) * 2)
index = {}
sources = {}
# Recovery takes are deliberately excluded: physical contacts can be disabled
# independently of AI, so an unscored charge is not necessarily a clean miss.
for clip in manifest['clips']:
    if clip['cue'] not in ('launch', 'hit'):
        continue
    path = root / clip['file']
    assert hashlib.sha256(path.read_bytes()).hexdigest() == clip['sha256']
    assert all(layer['source']['license'].replace(' ', '-') == 'CC0-1.0' and
        layer['source']['licenseUrl'] == 'https://creativecommons.org/publicdomain/zero/1.0/' for layer in clip['layers'])
    raw = subprocess.check_output(['ffmpeg', '-v', 'error', '-i', str(path),
        '-ar', str(rate), '-ac', '1', '-f', 's16le', '-'])
    duration = len(raw) / (2 * rate)
    assert abs(duration - clip['durationSeconds']) < .002
    index.setdefault('ram-' + clip['cue'], []).append(dict(id=path.stem, bank='ram',
        start=len(samples)/(2*rate), duration=duration))
    sources[path.stem] = clip
    samples.extend(raw)
    samples.extend(bytes(round(.150 * rate) * 2))
with tempfile.TemporaryDirectory() as temp:
    pcm = str(Path(temp) / 'ram.wav')
    with wave.open(pcm, 'wb') as out:
        out.setparams((1, 2, rate, 0, 'NONE', 'not compressed'))
        out.writeframes(samples)
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', pcm, '-codec:a', 'libmp3lame',
        '-b:a', '112k', 'audio/ram.mp3'], check=True)
Path('src/recorded-ram-index.ts').write_text('// Recorded Ram cues. See audio/RAM-SOURCES.json.\nexport const RAM_RECORDINGS=' + json.dumps(index,separators=(',',':')) + ' as const;\n')
Path('audio/RAM-SOURCES.json').write_text(json.dumps(sources,indent=2)+'\n')
