#!/usr/bin/env python3
"""Build the two Thunder cues from the existing CC0 source-take renders.

Run from the repo root: python scripts/build-thunder-audio.py PATH_TO_IMPACTS_PACK
Build-time only: ffmpeg and NumPy; runtime uses the committed bank.
"""
import subprocess as s, json, wave, sys, tempfile
import numpy as np
from pathlib import Path
src=Path(sys.argv[1])
rate=44100
meta=json.loads(Path('audio/SOURCES.json').read_text())
def dry(k, filters):
 return np.frombuffer(s.check_output(['ffmpeg','-v','error','-i',str(src/(k+'.mp3')),'-af',filters,'-ar',str(rate),'-ac','1','-f','f32le','-']),dtype='<f4').copy()
def norm(a, d):
 return a*(10**(d/20)/max(np.abs(a).max(),1e-6))
def trim(a,trigger=.055,head=.003):
 i=np.argmax(np.abs(a)>=np.abs(a).max()*trigger)
 return a[max(0,i-round(head*rate)):]
def fade(x,head=.003,tail=.025):
 n=round(head*rate);m=round(tail*rate)
 x[:n]*=np.linspace(0,1,n);x[-m:]*=np.linspace(1,0,m)
 return x
bank=[np.zeros(round(.075*rate))]; index={}; provenance={}
for tone in ['thunder-strike','thunder-ready']:
 index[tone]=[]
 for i,(el,body) in enumerate(zip(['electric-01','electric-02','electric-03','electric-04','electric-05'],['body-02','body-03','body-07','body-04','body-06']),1):
  ident=f'{tone}-{i:02}';layers=[el]
  if tone.endswith('strike'):
   spark=fade(trim(dry(el,'highpass=f=450,lowpass=f=7100,equalizer=f=4300:t=q:w=1.2:g=-3')),tail=.073)
   punch=trim(dry(body,'highpass=f=75,lowpass=f=470,equalizer=f=170:t=q:w=.95:g=3'))[:round(.117*rate)]
   punch=fade(punch,tail=.034)
   x=np.zeros(len(spark)+round(.011*rate))
   x[:len(punch)]+=norm(punch,-14)
   lead=round(.011*rate);x[lead:lead+len(spark)]+=norm(spark,-9)
   x=norm(x,-8.7);layers+=[body]
  else:
   x=dry(el,'highpass=f=680,lowpass=f=3400')
   x=x[-round(.145*rate):][::-1].copy()
   x=norm(fade(x,head=.06,tail=.033),-19)
  index[tone].append(dict(id=ident,bank='thunder',start=round(sum(len(a) for a in bank)/rate,8),duration=round(len(x)/rate,8)))
  provenance[ident]=[meta[k] for k in layers]
  bank.extend([x,np.zeros(round(.19*rate))])
with tempfile.TemporaryDirectory() as temp:
 pcm=str(Path(temp)/'thunder.wav')
 with wave.open(pcm,'wb') as w:
  w.setnchannels(1);w.setsampwidth(2);w.setframerate(rate)
  w.writeframes((np.concatenate(bank)*32767).astype('<i2').tobytes())
 s.run(['ffmpeg','-y','-v','error','-i',pcm,'-codec:a','libmp3lame','-b:a','112k','audio/thunder.mp3'],check=True)
Path('src/recorded-thunder-index.ts').write_text('// Recorded discharge and recovery one-shots. See audio/THUNDER-SOURCES.json.\nexport const THUNDER_RECORDINGS='+json.dumps(index,separators=(',',':'))+' as const;\n')
Path('audio/THUNDER-SOURCES.json').write_text(json.dumps(provenance,indent=2)+'\n')
