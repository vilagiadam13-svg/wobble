import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,statSync} from 'node:fs';
import {BUS_RULES,CONTACT_TONES,MAX_OUTPUT,MAX_TRANSIENTS,TakeBag,acousticDistance,limiterCurve,voiceAdmission} from '../src/sound-mix.ts';
import {RecordedAudio,recordings} from '../src/recorded-audio.ts';
import {terrainStep} from '../src/world-audio.ts';
import {creekCenter} from '../src/timber-terrain.ts';
import {pathDistance} from '../src/reference-paths.ts';

test('banks contain independent recorded variants with CC0 provenance and disjoint time bounds',()=>{
 const sources=JSON.parse(readFileSync(new URL('../audio/SOURCES.json',import.meta.url)));
 const more=JSON.parse(readFileSync(new URL('../audio/CONTACT-SOURCES.json',import.meta.url)));
 const thunder=JSON.parse(readFileSync(new URL('../audio/THUNDER-SOURCES.json',import.meta.url)));
 const arrowWater=JSON.parse(readFileSync(new URL('../audio/ARROW-WATER-SOURCES.json',import.meta.url)));
 const guard=JSON.parse(readFileSync(new URL('../audio/RECORDED-GUARD-SOURCES.json',import.meta.url)));
 const springReady=JSON.parse(readFileSync(new URL('../audio/SPRING-READY-SOURCES.json',import.meta.url)));
 const looseBow=JSON.parse(readFileSync(new URL('../audio/LOOSE-BOW-SOURCES.json',import.meta.url)));
 const all=Object.values(recordings).flat();
 assert.ok(all.length>=425);
 assert.equal(new Set(all.map(t=>t.id)).size,all.length);
 for(const cue of ['grass','dirt','stone','gravel','wood','water'])assert.ok(recordings['footstep-'+cue].length>=9);
 for(const cue of ['steel','shield','plate','body','fall','break','gear','crate','barrel','rock','whoosh'])assert.ok(recordings[cue]?.length>=5,cue);
 assert.equal(recordings['thunder-ready'].length,5);assert.equal(recordings['thunder-strike'].length,5);
 assert.equal(recordings.wind,undefined);assert.equal(recordings.bird,undefined);assert.deepEqual(recordings.stream.map(t=>t.id),['stream-01']);
 for(const name of ['stream','steps','impacts','contact-props','contact-details','thunder','loose-bow','spring-ready','knight-shove','knight-parry','shield-foley','arrow-water']){
  const bank=all.filter(t=>t.bank===name).sort((a,b)=>a.start-b.start);
  const file=guard.banks[name]?'.wav':'.mp3';
  assert.ok(statSync(new URL('../audio/'+name+file,import.meta.url)).size>5000);
  let edge=0;
  for(const t of bank){
   assert.ok(t.start>=edge+.059,t.id+' must not read any neighboring take');
   assert.ok(t.duration>.035,t.id);edge=t.start+t.duration;
   const now=guard.banks[name]?.takes.find(x=>x.id===t.id);
   const layers=now?.layers.map(layer=>{const s=guard.sources.find(x=>x.id===layer.id);return {...s,source:s.page};})??thunder[t.id]??more[t.id]??looseBow.layers[t.id]?.flatMap(layer=>layer.credits)??springReady.layers[t.id]?.flatMap(layer=>layer.credits)??arrowWater.layers[t.id]?.flatMap(layer=>layer.credits)??[sources[t.id]];assert.ok(layers.length>0,t.id);
   for(const base of layers){assert.equal(base.license,'https://creativecommons.org/publicdomain/zero/1.0/');assert.match(base.source,/^https:\/\/freesound\.org\//);}

  }
 }
});

test('Timber wind is a dedicated recorded loop with independent provenance',()=>{
 const source=JSON.parse(readFileSync(new URL('../audio/TIMBER-WIND-CLEAN-SOURCE.json',import.meta.url)));
 const [take]=recordings['timber-wind-clean'];
 assert.equal(take.id,source.id);assert.equal(take.start,source.loopStartSeconds);
 assert.equal(take.duration,source.loopEndSeconds);assert.equal(source.license,'CC0 1.0');
 assert.match(source.source,/^https:\/\/freesound\.org\//);
 assert.ok(statSync(new URL('../audio/'+source.file,import.meta.url)).size>50000);
});

test('softer contacted materials damp the attack without boosting the close prop bus',()=>{
 const sequence=['stone','wood','earth','scrub'].map(x=>CONTACT_TONES[x]);
 for(let i=1;i<sequence.length;i++){
  assert.ok(sequence[i].gain<sequence[i-1].gain);
  assert.ok(sequence[i].lowpass<sequence[i-1].lowpass);
 }
 assert.equal(CONTACT_TONES.stone.gain,1);
 assert.ok(acousticDistance(30,'prop').lowpass<CONTACT_TONES.wood.lowpass,'distance still wins over material on a far deck');
});

test('important audio enables independently of optional banks and retries a missing kit once',async()=>{
 const audio=new RecordedAudio(),calls=new Map();
 audio.load=async(_ctx,name)=>{const count=1+(calls.get(name)??0);calls.set(name,count);return name!=='knight-shove'||count>1;};
 assert.equal(await audio.prime({}),true);
 await audio.warming;
 assert.equal(calls.get('voices'),undefined);assert.equal(calls.get('voice-foley'),1);assert.equal(calls.get('knight-shove'),2);
 const essential=new RecordedAudio();essential.load=async(_ctx,name)=>name!=='steps';
 assert.equal(await essential.prime({}),false);
});

test('farther hits and footsteps get quieter, duller, and eventually silent',()=>{
 for(const cue of Object.keys(BUS_RULES)){
  const next=acousticDistance(1,cue),near=acousticDistance(8,cue),far=acousticDistance(25,cue);
  assert.ok(next.gain>=.99&&near.gain<next.gain&&far.gain<near.gain,cue);
  assert.ok(next.lowpass>near.lowpass&&near.lowpass>far.lowpass,cue);
  assert.equal(acousticDistance(120,cue).gain,0);
 }
 assert.ok(acousticDistance(12,'foley').gain<acousticDistance(12,'steel').gain,'footsteps must not compete with distant hits');
});

test('crowd priority trades a weak voice only for a stronger mix and master has a ceiling',()=>{
 const voices=Array.from({length:4},()=>({bus:'voice',score:.4}));
 assert.equal(voiceAdmission(voices,'voice',.42),-2,'another weak shout cannot bypass the 4 voice budget');
 assert.equal(voiceAdmission(voices,'voice',.55),0);
 const stack=Array.from({length:MAX_TRANSIENTS},()=>({bus:'foley',score:.2}));
 assert.equal(voiceAdmission(stack,'steel',.6),0);
 assert.equal(voiceAdmission(stack,'ambience',.1),-2);
 const curve=limiterCurve();
 assert.ok(curve.every(Number.isFinite));
 assert.ok(Math.max(...curve)<=MAX_OUTPUT);
 assert.ok(Math.abs(curve[Math.floor(curve.length*.55)]-.10)<.003,'quiet events are not distorted');
});
test('shuffle bags use every recorded take with no back-to-back repeats',()=>{
 const b=new TakeBag(8),takes=['a','b','c','d','e'],first=takes.map(()=>b.pick(takes)),next=takes.map(()=>b.pick(takes));
 assert.equal(new Set(first).size,takes.length);assert.equal(new Set(next).size,takes.length);
 assert.notEqual(first.at(-1),next[0]);
});
test('terrain wear and actual support separate grass, gravel, dirt, water, wood and stone',()=>{
 const z=creekCenter(2.5),p={x:2.5,y:0,z};
 assert.equal(terrainStep('timber',p,-.6),'water');
 assert.equal(terrainStep('timber',p,.08,'wood'),'wood','bridge above the creek must not splash');
 assert.equal(terrainStep('timber',p,2,'stone'),'stone');
 assert.equal(terrainStep('grid',p,0),'stone');
 const found=new Set();
 for(let x=-15;x<=15;x+=.5)for(let y=-13;y<-1;y+=.5){
  const pos={x,y:0,z:y},k=terrainStep('timber',pos,0);
  found.add(k);if(k==='dirt')assert.ok(pathDistance(x,y)<1.17);
 }
 assert.deepEqual([...found].sort(),['dirt','grass','gravel']);
});

test('actual bridge support keeps a footstep wooden above real creek terrain',async()=>{
 const {default:RAPIER}=await import('@dimforge/rapier3d-compat');await RAPIER.init();
 const {RagdollLab,v}=await import('../src/ragdoll.ts');
 const {ActiveRagdollController}=await import('../src/active-ragdoll.ts');
 const {WorldAudio}=await import('../src/world-audio.ts');
 const lab=new RagdollLab();
 try{
  lab.reset('standing',42,true,'timber');
  const bridge=lab.addDummyAt(v(2.5,.08,15),0,42);
  const x=-2.5,z=creekCenter(x),bed=lab.groundHeight(x,z);
  assert.ok(bed<-.4);
  const creek=lab.addDummyAt(v(x,bed,z),0,42);
  const cs=[new ActiveRagdollController(lab,bridge),new ActiveRagdollController(lab,creek)];
  const sound=new WorldAudio();sound.reset(lab);
  const samples=[[],[]];
  for(let i=0;i<200;i++){
   for(const c of cs)c.step({idle:false});lab.step();
   if(i<110||i%4)continue;
   for(const [j,c] of cs.entries())if(c.footGroundMask&1)samples[j].push(sound.foot(lab,lab.get('left foot',c.unit)).kind);
  }
  assert.ok(samples[0].length>=10 && samples[0].every(s=>s==='wood'),JSON.stringify(samples));
  assert.ok(samples[1].length>=10 && samples[1].every(s=>s==='water'),JSON.stringify(samples));
  assert.equal(lab.integrityRepairs,0);
 }finally{lab.dispose();}
});

test('soft wooden contacts make a knock without breaking, and hard hits use dedicated shatter cues',async()=>{
 const {default:RAPIER}=await import('@dimforge/rapier3d-compat');await RAPIER.init();
 const {RagdollLab,v}=await import('../src/ragdoll.ts');
 for(const name of ['crate','barrel']){
  const lab=new RagdollLab();
  try{
   lab.reset('standing',42,true,'grid');
   const sounds=new Set();
   function step(count){for(let i=0;i<count;i++){lab.step();lab.resolveDestruction(null,true);for(const h of lab.destruction.drainPropAudio())sounds.add(h.kind);}}
   const gentle=lab.spawnProp(name,v(-3,.77,0));assert.ok(gentle);step(65);
   assert.ok(sounds.has(name),name+' contacts must be audible below fracture threshold');
   assert.ok(lab.props.includes(gentle)&&!sounds.has(name+'break'),'a quiet knock must not weaken structural damage gates');
   const thrown=lab.spawnProp(name,v(3,3,0));assert.ok(thrown);thrown.body.setLinvel(v(0,-17,0),true);step(100);
   assert.ok(sounds.has(name+'break'),JSON.stringify([...sounds]));
  }finally{lab.dispose();}
 }
});

test('all mapped guard takes decode from protected recorded PCM with conservative room for the mix',()=>{
 const guard=JSON.parse(readFileSync(new URL('../audio/RECORDED-GUARD-SOURCES.json',import.meta.url)));
 const all=Object.values(recordings).flat(),audio=new RecordedAudio();
 const seen=new Set(),owned=new Set(guard.sources.map(s=>s.id));
 assert.deepEqual([...owned].sort((a,b)=>a-b),[182112,321481,406272,406275]);
 for(const [name,bank] of Object.entries(guard.banks)){
  const bytes=readFileSync(new URL('../audio/'+name+'.wav',import.meta.url));
  assert.equal(bytes.length,bank.bytes);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),bank.sha256);
  assert.equal(bytes.readUInt16LE(20),1);
  assert.equal(bytes.readUInt16LE(22),1);
  assert.equal(bytes.readUInt32LE(24),48000);
  assert.equal(bytes.readUInt16LE(34),16);
  const frames=(bytes.length-44)/2;
  for(const t of bank.takes){
   assert.ok(!seen.has(t.id));seen.add(t.id);
   assert.ok(t.layers.length>0&&t.layers.every(l=>owned.has(l.id)));
   assert.deepEqual(all.filter(k=>k.id===t.id),[{id:t.id,bank:name,start:t.start,duration:t.duration}]);
   let energy=0,peak=0,first=Math.round(t.start*48000);
   const length=Math.round(t.duration*48000);
   assert.ok(first>=2400&&first+length+2400<=frames);
   for(let f=first;f<first+length;f++){
    const sample=Math.abs(bytes.readInt16LE(44+f*2)/32768);
    peak=Math.max(peak,sample);energy+=sample**2;
   }
   assert.ok(peak>.45&&peak<=.72&&Math.sqrt(energy/length)>.025,t.id);
   for(let i=1;i<=2000;i++)assert.equal(bytes.readInt16LE(44+(first-i)*2),0);
   if(name==='shield-foley'){
    const fallback=all.find(x=>x.id===t.fallback);
    assert.ok(fallback&&fallback.bank!=='shield-foley');
    const buffer={duration:600};audio.decoded.set(fallback.bank,buffer);
    assert.equal(audio.take(t.id).take.id,t.fallback,'use an unaffected recording when guard bank is missing');
   }
  }
 }
 assert.equal(seen.size,27);
 assert.ok(seen.has('shield-01')&&seen.has('steel-01')&&seen.has('arrow-metal-03')&&seen.has('ram-hit-04'));
});

test('only the source-verified male palette can play idle, effort, or hurt vocals',()=>{
 const ledger=JSON.parse(readFileSync(new URL('../audio/VERIFIED-VOICE-SOURCES.json',import.meta.url)));
 const pcm=readFileSync(new URL('../audio/voice-foley.wav',import.meta.url));
 assert.equal(createHash('sha256').update(pcm).digest('hex'),ledger.sha256);
 assert.equal(pcm.length,ledger.bytes);
 assert.equal(pcm.readUInt32LE(24),48000);assert.equal(pcm.readUInt16LE(22),1);
 const all=Object.values(recordings).flat(),voiceMap=new Map(all.map(t=>[t.id,t]));
 const wanted=['effort-01','effort-03','effort-05','effort-06','hurt-06','hurt-13','hurt-14','hurt-15','idle-01','idle-02'];
 assert.deepEqual(all.filter(t=>t.bank==='voice-foley').map(t=>t.id).sort(),wanted);
 const source=new Map(ledger.sources.map(s=>[s.id,s]));
 const audio=new RecordedAudio();audio.decoded.set('voices',{duration:500,sampleRate:48000});
 assert.deepEqual([...source.keys()].sort(),[524558,547199,547200,547201,547202]);
 assert.ok(!all.some(t=>t.bank==='voices'));
 for(const [cue,count] of [['idle',2],['effort',4],['hurt',4]])assert.ok(recordings[cue].length===count&&recordings[cue].every(t=>t.bank==='voice-foley'&&t.performer==='grounded'));
 let end=0;
 for(const t of ledger.takes){
  assert.equal(voiceMap.get(t.id).performer,'grounded');
  assert.match(source.get(t.source).capture,/Adult male/i);
  assert.equal(source.get(t.source).license,'https://creativecommons.org/publicdomain/zero/1.0/');
  assert.ok(t.start>=end+.09);end=t.start+t.duration;
  assert.ok(t.peak>.25&&t.peak<.65&&t.rms>.04&&t.rms<=.095,t.id);
  assert.equal(audio.take(t.id),null,'unavailable bank cannot replay retired bytes');
  for(let f=1;f<=4000;f++)assert.equal(pcm.readInt16LE(44+2*(Math.round(t.start*48000)-f)),0);
 }
 audio.decoded.set('voice-foley',{duration:(pcm.length-44)/96000,sampleRate:48000});
 for(const id of wanted)assert.equal(audio.take(id)?.take.bank,'voice-foley');
 for(const id of ['idle-11','effort-19','effort-20','hurt-21','cry-01'])assert.equal(audio.take(id),null);
 assert.equal(recordings.cry,undefined,'sighting cries are not a playable cue');
});
