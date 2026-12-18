#!/usr/bin/env python3
"""Build original toy Foley from CC0 recordings; no synthesis.

From repo root: python scripts/build-powder-foley.py SOURCE_DIR IMPACTS_DIR DETAILS_DIR
SOURCE_DIR holds rubber(.mp3), rubber2, balloon, balloon2 and squeak public previews.
Cue timings and exact per-layer provenance go into audio/POWDER-SOURCES.json.
"""
import json
from pathlib import Path
import subprocess as sp
import sys
import tempfile
import wave
import numpy as np
from scipy.signal import butter, sosfilt

R=44100
orig,impacts,details=map(Path,sys.argv[1:4])
lic='https://creativecommons.org/publicdomain/zero/1.0/'
source={
 'rubber':('SomeoneCool15',423778,8326967),
 'rubber2':('yfjesse',734241,2391840),
 'balloon':('qubodup',182856,71257),
 'balloon2':('Huminaatio',266981,1325505),
 'squeak':('RokZRooM',417433,95937),
}
dry={}
credits={}
for filename in ('SOURCES','CONTACT-SOURCES'):
 credits.update(json.loads(Path('audio',filename+'.json').read_text()))
def frames(sec):return round(sec*R)
def mono(name):
 if name not in dry:
  folder=orig if name in source else details if name.startswith(('gear-detail','rope','foliage')) else impacts
  b=sp.check_output(['ffmpeg','-hide_banner','-v','error','-i',str(folder/(name+'.mp3')),'-ac','1','-ar',str(R),'-f','f32le','-'])
  dry[name]=np.frombuffer(b,dtype='<f4').copy()
 return dry[name]
def layer(name,start,end,freq,peak,offset=0,attack=.003,tail=.030):
 x=mono(name)
 assert frames(end)<=len(x),(name,end,len(x)/R)
 x=x[frames(start):frames(end)]
 band=butter(2,freq,'bandpass',fs=R,output='sos')
 x=sosfilt(band,x)
 a,t=frames(attack),frames(tail)
 x[:a]*=np.linspace(0,1,a);x[-t:]*=np.linspace(1,0,t)
 x*=10**(peak/20)/max(np.abs(x))
 if name in source:
  by,sid,uid=source[name]
  base={'source':f'https://freesound.org/people/{by}/sounds/{sid}/','by':by,'license':lic,'publicPreview':f'https://cdn.freesound.org/previews/{sid//1000}/{sid}_{uid}-hq.mp3'}
  origin=[base]
 else:
  base=credits[name];origin=base if isinstance(base,list) else [base]
 span={'file':name+'.mp3','trimSeconds':[start,end],'bandpassHz':freq,'layerPeakDbfs':peak,'offsetSeconds':offset,'fadeSeconds':[attack,tail]}
 return frames(offset),x,[dict(b,edit=span) for b in origin]

records={};sources={};bank=[np.zeros(frames(.08))];cursor=len(bank[0])
def mix(cue,number,peak,*layers):
 global cursor
 length=max(i+len(x) for i,x,_ in layers);y=np.zeros(length)
 for i,x,_ in layers:y[i:i+len(x)]+=x
 y*=10**(peak/20)/max(np.abs(y))
 key=f'powder-{cue}';ident=f'{key}-{number:02}'
 records.setdefault(key,[]).append(dict(id=ident,bank='powder',start=round(cursor/R,8),duration=round(length/R,8)))
 sources[ident]=[entry for _,_,provenance in layers for entry in provenance]
 pad=np.zeros(frames(.115));bank.extend((y,pad));cursor+=len(y)+len(pad)

bounce=[('rubber',.076,.212),('rubber',.838,.974),('rubber2',.141,.272),('rubber2',.755,.896),('rubber',3.879,4.027)]
drop=[('rubber',1.589,1.738),('rubber2',1.502,1.635),('rubber',4.598,4.753),('rubber2',5.943,6.067)]
warning=[(1.307,1.466),(2.697,2.833),(3.511,3.669),(5.409,5.576)]
fabric=[('gear-detail-08',.080,.258),('gear-detail-09',.010,.163),('rope-05',.021,.192),('gear-detail-08',.350,.556)]
swishes=[('whoosh-01',0,.157),('whoosh-03',0,.182),('whoosh-04',.078,.257),('whoosh-07',0,.184)]
for i,t in enumerate(bounce,1):
 mix('bounce',i,-13.1-i*.20, layer(*t,(130,3400),-13.2),layer(*fabric[(i-1)%4],(250,2200),-25,.009))
for i,(t,f) in enumerate(zip(drop,fabric),1):
 mix('drop',i,-14.5-i*.17,layer(*t,(105,2300),-16,.017),layer(*f,(210,3400),-21,0))
for i,(f,h) in enumerate(zip(fabric,swishes),1):
 mix('prepare',i,-16.3-i*.21,layer(*f,(210,3450),-18,0,attack=.014),layer('squeak',*warning[(i+1)%4],(390,1900),-27,.018,attack=.008))
 mix('lob',i,-13.5-i*.16,layer(*h,(160,5200),-15,.026,attack=.008),layer(*f,(260,4350),-23))
for i,(a,b) in enumerate(warning,1):
 mix('warning',i,-15.0-i*.22,layer('squeak',a,b,(410,2750),-15,0,attack=.009,tail=.034))
for i,(name,a,b,s) in enumerate([
 ('balloon',0,.125,(1.33,1.44)),
 ('balloon2',.035,.162,(2.71,2.83)),
 ('balloon',.003,.094,(3.54,3.66)),
 ('balloon2',.037,.147,(5.44,5.57)),
],1):
 # Tiny latex puff, not a booming report: no sub-bass, no ringing tail;
 # a different quiet scratch gives each sharp pop a soft air-release end.
 mix('pop',i,-11.9-i*.24,
   layer(name,a,b,(225+i*34,3450+i*160),-12,0,attack=.0015,tail=.033),
   layer('squeak',*s,(350,2350),-25,.019,attack=.009,tail=.055))
with tempfile.TemporaryDirectory() as tmp:
 path=Path(tmp,'powder.wav')
 with wave.open(str(path),'wb') as w:
  w.setnchannels(1);w.setsampwidth(2);w.setframerate(R)
  w.writeframes((np.concatenate(bank)*32767).astype('<i2').tobytes())
 sp.run(['ffmpeg','-y','-v','error','-i',str(path),'-codec:a','libmp3lame','-b:a','112k','audio/powder.mp3'],check=True)
Path('src/recorded-powder-index.ts').write_text('// Original CC0 toy Foley; see audio/POWDER-SOURCES.json.\nexport const POWDER_RECORDINGS='+json.dumps(records,separators=(',',':'))+' as const;\n')
Path('audio/POWDER-SOURCES.json').write_text(json.dumps(sources,indent=2)+'\n')
