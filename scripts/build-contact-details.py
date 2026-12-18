#!/usr/bin/env python3
"""Add reviewed, recorded prop/interaction variants without rebuilding base banks.
Run with parent directory containing wobble-props-pack, wobble-detail-pack,
and wobble-impacts-pack. No new or synthesized sound enters these reels.
"""
from pathlib import Path
import array,collections,hashlib,json,math,subprocess,sys
root=Path(__file__).resolve().parents[1]
src=Path(sys.argv[1])
rate=44100
lic='https://creativecommons.org/publicdomain/zero/1.0/'
def read(p):return json.loads(p.read_text())
def pcm(p):return array.array('f',subprocess.check_output(['ffmpeg','-v','error','-i',str(p),'-ar',str(rate),'-ac','1','-f','f32le','-']))
def verified(path,digest):
 if hashlib.sha256(path.read_bytes()).hexdigest()!=digest:raise ValueError(path)
def provenance(url,author,trim=None):
 assert url.startswith('https://freesound.org/'),url
 return {'source':url,'by':author,'license':lic,'sourceTrimSeconds':trim}
p=src/'wobble-impacts-pack'
b=read(p/'manifest.json')
parts=collections.defaultdict(list)
for row in b['assets']:
 s=b['sources'][str(row['sourceId'])]
 assert s['licenseUrl']==lic
 q=p/row['file'];verified(q,row['sha256'])
 parts[row['cue']].append((q,[provenance(s['url'],s['creator'],row['trimSeconds'])]))
sounds=[]
p=src/'wobble-props-pack';m=read(p/'manifest.json')
for row in m['assets']:
 q=p/row['file'];verified(q,row['sha256'])
 layers=[]
 for layer in row['layers']:
  ss=m['sources'][str(layer['sourceId'])]
  assert ss['licenseUrl']==lic
  layers.append(provenance(ss['url'],ss['creator'],layer['trimSeconds']))
 clip=(q,layers)
 sounds.append((row['cue'],clip))
 parts[row['cue']].append(clip)
p=src/'wobble-detail-pack';m=read(p/'detail-manifest.json')
for row in m['clips']:
 if row['loop']:continue # The wheel is a fixed, contact-only landmark.
 assert row['licenseUrl']==lic
 q=p/row['file'];verified(q,row['sha256'])
 clip=(q,[provenance(row['sourceUrl'],row['author'],[row['startSeconds'],row['endSeconds']])])
 sounds.append((row['cue'],clip))
 parts[row['cue']].append(clip)

def layer(primary,secondary,delay,mix,window):
 x=pcm(primary); y=pcm(secondary)
 # Trims and small alignment offsets from real distinct recordings,
 # power-balanced so the named object always dominates its own cue.
 a=max(max(map(abs,x)),.001);b=max(max(map(abs,y)),.001)
 delay=round(delay*rate);n=min(round(window*rate),max(len(x),delay+len(y)))
 out=array.array('f',[0])*n
 for i in range(n):
  edge=min(1,i/(.005*rate),(n-i-1)/(.035*rate))
  out[i]=((x[i]/a if i<len(x) else 0)+(y[i-delay]*mix/b if delay<=i<delay+len(y) else 0))*edge
 return out
recipes={
 'rockroll':('rockslide','rock',.050,.24,.68),
 'logslide':('logroll','crateslide',.022,.32,.80),
 'woodchip':('cratebreak','crateslide',.027,.27,.25),
 'barrelstave':('barrelbreak','barrel',.030,.39,.33),
 'sworddrop':('steel','gear-detail',.018,.27,.43),
 'shielddrop':('shield','gear-detail',.029,.30,.43),
 'batdrop':('plate','body',.018,.31,.40),
 'fistdrop':('body','spring',.023,.47,.42),
 'armordrop':('plate','gear-detail',.037,.51,.42),
 'bodycontact':('fall','body',.017,.47,.39),
 'metalscrape':('gear-detail','steel',.035,.16,.32),
 'pickup':('gear-detail','gear',.025,.23,.30),
 'drop':('gear','plate',.021,.18,.31),
 'grip':('gear-detail','foliage',.015,.15,.25),
 'release':('rope','gear-detail',.017,.16,.29),
 'springfire':('spring','whoosh',.025,.22,.38),
}
for cue,(a,b,delay,mix,window) in recipes.items():
 # Use several distinct primary and secondary recordings. Subtly alter
 # timings within this object family; no pitch synth or padded aliases.
 for i in range(5):
  x,xc=parts[a][(i*7+len(cue))%len(parts[a])]
  y,yc=parts[b][(i*3+len(cue)*2)%len(parts[b])]
  sounds.append((cue,(layer(x,y,delay+i*.003,mix+(i%3)*.035,window),xc+yc)))

old=(root/'src'/'recorded-audio-index.ts').read_text().split('export const RECORDINGS=',1)[1].split(' as const;',1)[0]
base=json.loads(old)
counts=collections.Counter({k:len(v) for k,v in base.items()})
index=collections.defaultdict(list)
credits={}
for bank,modes in [('contact-props',set(['rock','rockroll','rockslide','log','logroll','logslide','cratebreak','crateslide','barrel','barrelroll','barrelbreak','blast','woodchip','barrelstave'])),('contact-details',None)]:
 reel=array.array('f')
 for cue,(part,refs) in sounds:
  first=cue in {'rock','rockroll','rockslide','log','logroll','logslide','cratebreak','crateslide','barrel','barrelroll','barrelbreak','blast','woodchip','barrelstave'}
  if first!=(bank=='contact-props'):continue
  x=pcm(part) if isinstance(part,Path) else part
  assert .035*rate<len(x)<9*rate,(cue,len(x))
  peak=max(map(abs,x));rms=math.sqrt(sum(s*s for s in x)/len(x))
  target=.078 if cue not in ('wheel','foliage','grip','release','gear-detail') else .050
  gain=min(2.3,.57/peak,target/rms)
  reel.extend(array.array('f',[0])*round(.070*rate))
  start=len(reel)
  reel.extend(s*gain for s in x)
  reel.extend(array.array('f',[0])*round(.135*rate))
  counts[cue]+=1;key=f'{cue}-{counts[cue]:02d}'
  index[cue].append(dict(id=key,bank=bank,start=round(start/rate,6),duration=round(len(x)/rate,6)))
  credits[key]=refs
 dest=root/'audio'/f'{bank}.mp3'
 subprocess.run(['ffmpeg','-y','-v','error','-f','f32le','-ar',str(rate),'-ac','1','-i','-','-codec:a','libmp3lame','-b:a','112k',str(dest)],input=reel.tobytes(),check=True)
 decoded=pcm(dest)
 assert abs(len(decoded)-len(reel))<rate*.035
 assert max(map(abs,decoded))<.84
 print(bank,dest.stat().st_size,round(len(reel)/rate,2))
(root/'src'/'recorded-contact-index.ts').write_text('// Generated from verified recorded CC0 detail packs. Offsets are seconds.\nexport const CONTACT_RECORDINGS='+json.dumps(index,sort_keys=True,ensure_ascii=False,separators=(',',':'))+' as const;\n')
(root/'audio'/'CONTACT-SOURCES.json').write_text(json.dumps(credits,ensure_ascii=False,indent=2,sort_keys=True)+'\n')
print(sum(len(v) for v in index.values()),'new source takes',dict((k,len(v)) for k,v in sorted(index.items())))
