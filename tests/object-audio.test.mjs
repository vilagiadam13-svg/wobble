import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {TIMBER} from '../src/arena-layout.ts';
import {ObjectAudio,modelAudioProfiles,mapMaterial} from '../src/object-audio.ts';
import {recordings} from '../src/recorded-audio.ts';
import {acousticDistance,actionListener,creekLevel,DEFAULT_AMBIENCE,environmentDucking,localWater,windLevel} from '../src/sound-mix.ts';
await RAPIER.init();

test('every dynamic prop and detached equipment profile has its own varied recorded contact cues',()=>{
 const required=new Set(['blast','cratebreak','barrelbreak','gate','wheel','rope','foliage','pickup','drop','grip','release','springfire']);
 for(const m of Object.values(modelAudioProfiles)){required.add(m.hit);if(m.roll)required.add(m.roll);if(m.slide)required.add(m.slide);}
 for(const key of required){
  const clips=recordings[key];assert.ok(clips&&clips.length>=4,key);
  const slices=new Set(clips.map(t=>t.bank+'@'+t.start+'+'+t.duration));
  assert.equal(slices.size,clips.length,key+' cannot point to repeated copies of one slice');
 }
 assert.ok(recordings.blast.every(t=>t.bank==='contact-props'), 'log blast cannot be a disguised rock sample');
 assert.ok(recordings.logroll.every(t=>t.bank==='contact-props'));
 assert.equal(mapMaterial({tag:'main-gate',walkable:false}),'wood');
 assert.equal(mapMaterial({tag:'waterfall-shelf',walkable:false}),'stone');
 assert.equal(mapMaterial({tag:'waterwheel',walkable:false}),'wood');
});

function tick(lab,foley,steps,options={}) {
 const result=[];
 for(let i=0;i<steps;i++){
  foley.capture(lab,()=>true);
  lab.step();
  if(options.destruction){lab.resolveDestruction(null,true);options.effects.push(...lab.destruction.drainEffects());}
  foley.collect(lab,event=>result.push(event));
 }
 return result;
}

test('physical strikes on the Timber gate and exposed wheel rim emit their own wood cues',()=>{
 const lab=new RagdollLab(),sound=new ObjectAudio();
 try{
  lab.reset('standing',42,true,'timber');sound.reset(lab);
  for(const [tag,cue,offset,velocity] of [
   ['main-gate','gate',v(0,.30,1.1),v(0,0,-6)],
   ['waterwheel','wheel',v(.30,1.6,0),v(0,-6,0)],
  ]){
   const {p}=TIMBER.blocks.find(block=>block.tag===tag);
   const stone=lab.spawnCustomProp('Test Stone','box',v(.16,.16,.16),8,0x82919b,v(p.x+offset.x,p.y+offset.y,p.z+offset.z),{x:0,y:0,z:0,w:1});
   assert.ok(stone);
   stone.body.setGravityScale(0,true);
   const handle=stone.body.handle;
   assert.ok(!tick(lab,sound,5).some(e=>e.object===handle),'no cue without impact');
   stone.body.setLinvel(velocity,true);
   const events=tick(lab,sound,22).filter(e=>e.object===handle);
   assert.equal(events.filter(e=>e.cue===cue&&e.surface==='wood').length,1,JSON.stringify(events));
   assert.ok(recordings[cue].filter(t=>t.bank==='timber-contacts').length>=2);
   lab.removeProp(stone);
  }
 }finally{lab.dispose();}
});

test('real rock, crate, barrel, barrel staves, and wood fragments strike even without HP processing',()=>{
 const lab=new RagdollLab();
 try{
  lab.reset('standing',42,true,'grid'); const sound=new ObjectAudio();
  const rock=lab.spawnProp('block',v(-8,2,0)),box=lab.spawnProp('crate',v(-4,1.3,0)),barrel=lab.spawnProp('barrel',v(0,1.5,0));
  const chip=lab.spawnCustomProp('Wood fragment','box',v(.38,.28,.32),2,0x6d4621,v(4,1.8,0),{x:0,y:0,z:0,w:1});
  const stave=lab.spawnCustomProp('Barrel fragment','box',v(.40,.28,.4),2.6,0x6d4621,v(7,1.8,0),{x:0,y:0,z:0,w:1});
  assert.ok(rock&&box&&barrel&&chip&&stave);
  for(const p of [rock,box,barrel,chip,stave])p.body.setLinvel(v(0,-2.5,0),true);
  const result=tick(lab,sound,100);
  const cues=new Set(result.map(e=>e.cue));
  for(const cue of ['rock','crate','barrel','woodchip','barrelstave'])assert.ok(cues.has(cue),JSON.stringify(result));
  assert.equal(tick(lab,sound,90).length,0,'resting props are quiet, not a 60 Hz collision loop');
 }finally{lab.dispose();}
});

test('loose bat, spring, sword and shield collide as distinct equipment, without hitting a fighter',()=>{
 const lab=new RagdollLab();
 try{
  lab.reset('standing',42,true,'grid');const sound=new ObjectAudio();
  const u=lab.addDummyAt(v(9,0,9),0,42),match=new BoxingMatch(lab,true),f=match.equipFootmanWeapons(u);
  assert.ok(f);
  sound.capture(lab,()=>true); // deliberately establish previous equipped state
  f.sword.drop(); f.shield.drop();
  f.sword.body.setTranslation(v(-7,1.8,0),true);f.shield.body.setTranslation(v(-3,1.8,0),true);
  const bat=match.spawnLoose('thunder',v(2,1.8,0)),spring=match.spawnLoose('fist',v(6,1.8,0));
  assert.ok(bat&&spring);for(const w of [f.sword,f.shield,bat,spring])w.body.setLinvel(v(0,-3,0),true);
  const result=tick(lab,sound,110),cues=new Set(result.map(e=>e.cue));
  for(const cue of ['drop','sworddrop','shielddrop','batdrop','fistdrop'])assert.ok(cues.has(cue),JSON.stringify(result));
  assert.equal(match.hits,0);
 }finally{lab.dispose();}
});

test('a moving real log rolls and hits; only the marked impact log gets the blast effect',()=>{
 const lab=new RagdollLab();
 try{
  lab.reset('standing',42,true,'timber');const sound=new ObjectAudio(),logs=lab.props.filter(p=>p.def.name==='Log');
  assert.equal(logs.length,5);const ordinary=logs[0],impact=logs.find(p=>lab.destruction.isImpactLog(p));
  assert.ok(impact&&lab.destruction.releaseLogs(lab));
  for(const p of logs){p.body.setLinvel(v(0,0,0),true);p.body.setAngvel(v(0,0,0),true);}
  // Keep the marked log out of the way, and actual test contacts in a
  // clear part of the Timber yard. No direct sound event injection.
  impact.body.setTranslation(v(-12,10,-8),true);impact.body.setGravityScale(0,true);
  ordinary.body.setTranslation(v(3,lab.groundHeight(3,-2)+1.2,-2),true);ordinary.body.setLinvel(v(0,-2,0),true);
  const effects=[],options={destruction:true,effects};
  const dropped=tick(lab,sound,58,options);
  assert.ok(dropped.some(e=>e.cue==='log'),JSON.stringify(dropped));
  assert.ok(!effects.some(e=>e.kind==='blast'),'ordinary logs do not explode');
  ordinary.body.setLinvel(v(0,0,3.8),true);ordinary.body.setAngvel(v(7.7,0,0),true);
  const rolled=tick(lab,sound,52,options);
  assert.ok(rolled.some(e=>e.cue==='logroll'||e.cue==='logslide'),JSON.stringify(rolled));
  impact.body.setTranslation(v(5,lab.groundHeight(5,1.5)+3,1.5),true);
  impact.body.setGravityScale(1,true);impact.body.setLinvel(v(0,-16,0),true);
  tick(lab,sound,90,options);
  assert.ok(effects.some(e=>e.kind==='blast'));
 }finally{lab.dispose();}
});

test('default Timber view brings attacks into hearing range, but suppresses wind and far water',()=>{
 const eye=v(-1.05,28.33,57.96),target=v(.02,-.40,3.72),action=v(0,1.4,1.0);
 const d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
 const {point,zoomGain}=actionListener(eye,target);
 const current=acousticDistance(d(point,action),'voice').gain*zoomGain;
 assert.ok(current>.25,'overview fight cannot be inaudible: '+current);
 assert.equal(acousticDistance(d(eye,action),'voice').gain,0,'legacy camera-only model cut this event');
 const close=actionListener(v(0,2,4),action);assert.equal(close.zoomGain,1);
 assert.ok(acousticDistance(d(close.point,action),'voice').gain>current);
 assert.ok(windLevel(DEFAULT_AMBIENCE)<.15);
 const near=localWater(0,1.2),mid=localWater(6,1.2),far=localWater(13,1.2);
 assert.ok(creekLevel(DEFAULT_AMBIENCE,near.gain)>.49);
 assert.ok(creekLevel(DEFAULT_AMBIENCE,mid.gain)<.21);
 assert.equal(creekLevel(DEFAULT_AMBIENCE,far.gain),0);
 assert.ok(creekLevel(DEFAULT_AMBIENCE,localWater(2,4).gain)>.30);
 assert.ok(localWater(2,24).gain<.03&&near.lowpass>far.lowpass);
 assert.ok(environmentDucking(true)<.75*environmentDucking(false));
});

test('actual creek entry splashes once; dry impacts, bridges and settled props do not',()=>{
 const lab=new RagdollLab();
 try{
  lab.reset('standing',42,true,'timber');const sound=new ObjectAudio();
  // Clear a test lane; keep both map crossings and the full terrain.
  const wet=lab.spawnProp('block',v(-4,1.42,15.7));
  const dry=lab.spawnProp('block',v(-4,1.42,5));
  const bridge=lab.spawnProp('block',v(-10,1.42,15));
  assert.ok(wet&&dry&&bridge);
  for(const p of [wet,dry,bridge])p.body.setLinvel(v(0,-2.5,0),true);
  const hits=tick(lab,sound,100).filter(e=>e.cue==='footstep-water');
  assert.equal(hits.filter(e=>e.object===wet.body.handle).length,1,JSON.stringify(hits));
  assert.ok(hits.every(e=>e.object!==dry.body.handle&&e.object!==bridge.body.handle),JSON.stringify(hits));
  assert.ok(tick(lab,sound,60).every(e=>e.cue!=='footstep-water'));
 }finally{lab.dispose();}
});

test('actual loose bow and toy creek entry is quiet after one splash, with no duplicate impact',()=>{
 const lab=new RagdollLab(),sound=new ObjectAudio();
 try{
  lab.reset('standing',42,true,'timber');
  const match=new BoxingMatch(lab,true),unit=lab.addDummyAt(v(-3,0,9),0,42);
  assert.ok(match.bows.equip(unit));
  const bow=match.bows.drop(unit).part;
  bow.body.setTranslation(v(-4,1.42,15.7),true);
  bow.body.setLinvel(v(0,-2.5,0),true);
  const toy=match.powder.launch(unit,v(-3,1.42,15.7),v(0,-2.5,0));
  const bridge=match.powder.launch(-1,v(-10,1.42,15),v(0,-2.5,0));
  assert.ok(toy&&bridge);
  const handleB=bow.body.handle,handleT=toy.body.handle,handleBridge=bridge.body.handle,foley=[];
  for(let i=0;i<80;i++){
   sound.capture(lab,()=>true);
   for(const {body,collider} of match.powder.toys)sound.captureWaterOnly(lab,body,[collider],()=>true);
   sound.captureWaterOnly(lab,bow.body,bow.colliders,()=>true);
   lab.step();match.powder.advance(()=>{});match.bows.drops.step();
   sound.collect(lab,e=>foley.push(e));
  }
  for(const handle of [handleB,handleT])assert.deepEqual(foley.filter(e=>e.object===handle).map(e=>e.cue),['footstep-water']);
  assert.ok(foley.every(e=>e.object!==handleBridge));
 }finally{lab.dispose();}
});

test('the held Spring Fist clicks once at real retraction; idle, detached, and muted cycles stay quiet',()=>{
 const lab=new RagdollLab(),sound=new ObjectAudio();
 try{
  lab.reset('standing',42,true,'grid');
  const unit=lab.addDummyAt(v(0,0,0),0,42),match=new BoxingMatch(lab,true),w=match.equipFist(unit);
  assert.ok(w);
  const own=(n)=>tick(lab,sound,n).filter(e=>e.object===w.body.handle).map(e=>e.cue).filter(x=>x.startsWith('spring'));
  assert.deepEqual(own(20),[]);
  assert.ok(w.fire(w.axis));
  assert.deepEqual(own(30),['springfire']);assert.equal(w.ready,false);
  assert.deepEqual(own(100),['spring-ready']);assert.equal(w.ready,true);
  assert.deepEqual(own(12),[]);
  assert.ok(w.fire(w.axis));
  assert.deepEqual(own(8),['springfire']);
  for(let i=0;i<110;i++)lab.step();
  assert.ok(w.ready);assert.deepEqual(own(10),[]);
  assert.ok(w.fire(w.axis));assert.deepEqual(own(8),['springfire']);
  w.drop();assert.deepEqual(own(100),[]);
 }finally{lab.dispose();}
});

test('a same-frame intentional handoff waits for a fixed physical mount and plays pickup once',()=>{
 const lab=new RagdollLab(),sound=new ObjectAudio();
 try{
  lab.reset('standing',42,false,'grid');sound.reset(lab);
  const match=new BoxingMatch(lab,true),at=lab.get('right hand').body.translation();
  const spring=match.spawnLoose('fist',at);
  assert.ok(spring&&!spring.joint);
  sound.acceptedLooseHandoff(spring.body,lab.simulationTick);
  let emitted=[];sound.collect(lab,e=>emitted.push(e));
  assert.equal(emitted.some(e=>e.cue==='pickup'),false,'intent alone never sends an audible event');
  assert.ok(match.commitPickup(0,spring,true)&&spring.joint);
  const pickup=tick(lab,sound,5).filter(e=>e.object===spring.body.handle&&e.cue==='pickup');
  assert.equal(pickup.length,1);
  assert.deepEqual(tick(lab,sound,3).filter(e=>e.cue==='pickup'),[]);
 }finally{lab.dispose();}
});

test('equipment mount and detach while muted do not replay when sound resumes',()=>{
 const lab=new RagdollLab(),sound=new ObjectAudio();
 try{
  lab.reset('standing',42,false,'grid');
  const match=new BoxingMatch(lab,true),w=match.equipFist(0);
  assert.ok(w?.joint);
  const own=(ticks=1)=>tick(lab,sound,ticks).filter(e=>e.object===w.body.handle&&['pickup','drop'].includes(e.cue)).map(e=>e.cue);
  assert.deepEqual(own(),[]);
  w.drop();
  for(let i=0;i<6;i++)lab.step();
  assert.deepEqual(own(),[],'missed audio samples are not a queue of old mount transitions');
  assert.ok(w.attach(0));
  assert.deepEqual(own(),['pickup'],'newly audible physical mount still gets its cue');
  sound.suspendEquipmentFoley();
  w.drop();
  assert.deepEqual(own(),[],'explicit mute/unmute within a single simulation tick is also silent');
  assert.ok(w.attach(0));assert.deepEqual(own(),['pickup']);
  w.drop();assert.deepEqual(own(),['drop'],'newly audible detach still gets its cue');
 }finally{lab.dispose();}
});
