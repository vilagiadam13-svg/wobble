import {POWDER_RECORDINGS} from '../src/recorded-powder-index.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {readFileSync,statSync} from 'node:fs';
import {PowderJugglerCombat,TOY_CAP,POWDER_FOLEY} from '../src/powder-juggler.ts';
import {recordings} from '../src/recorded-audio.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {footmanArmor} from '../src/footman-armor.ts';
await RAPIER.init();
function fixture(){const lab=new RagdollLab();lab.reset('standing',42,true,'grid');return [lab,new PowderJugglerCombat(lab)];}
function steps(lab,powder,n){
 const hits=[],events=[];let min=Infinity,peak=0,bounced=false,falling=false;
 for(let i=0;i<n;i++){
  lab.step();powder.advance((...args)=>hits.push(args));
  events.push(...powder.takeEvents());
  for(const toy of powder.toys){const p=toy.body.translation(),vel=toy.body.linvel();min=Math.min(p.y,min);peak=Math.max(peak,p.y);if(vel.y<-.4)falling=true;if(falling&&vel.y>.32)bounced=true;}
 }
 return {hits,events,min,peak,bounced};
}
test('real game toy follows an arc, bounces and gives one late warning and one timed burst',()=>{
 const [lab,powder]=fixture();const t=powder.launch(0,v(-2,1.9,0),v(4.5,2.4,0));assert.ok(t?.body.isDynamic());
 assert.equal(powder.launch(0,v(0,1,1),v(0,0,0)),null,'only one active charge per owner');
 const r=steps(lab,powder,106),cues=r.events.map(e=>e.cue);
 assert.ok(r.min<.3&&r.peak>2.12&&r.bounced);
 assert.ok(cues.includes('bounce'));assert.equal(cues.filter(c=>c==='warning').length,1);assert.equal(cues.filter(c=>c==='pop').length,1);assert.ok(cues.indexOf('warning')<cues.indexOf('pop'));
 assert.equal(t.body.isValid(),false);assert.equal(powder.toys.length,0);
 lab.dispose();
});
test('real held-windup interrupt creates one local drop and consumes a reload',()=>{
 const [lab,powder]=fixture();let i=lab.addDummyAt(v(0,0,0),0,99,'red');powder.equip(i);
 const s=powder.units.get(i);s.wind=.62;
 assert.equal(powder.interrupt(i),true);assert.equal(powder.interrupt(i),false);
 assert.equal(s.drops,1);assert.equal(s.wind,0);assert.ok(s.cooldown>=4);
 const events=steps(lab,powder,58).events;assert.equal(events.filter(e=>e.cue==='pop').length,1);
 lab.dispose();
});
function payout({wall=false,armor=false}={}){
 const [lab,powder]=fixture();const i=lab.addDummyAt(v(.45,0,0),0,99,'red');const j=lab.addDummyAt(v(1.38,0,0),0,77,'red');
 if(wall)lab.world.createCollider(RAPIER.ColliderDesc.cuboid(.04,1.4,2).setTranslation(.24,1.2,0));
 if(armor)footmanArmor(lab).equip(i);
 lab.world.propagateModifiedBodyPositionsToColliders();lab.step();
 const q=powder.launch(i,v(0,.177,0),v(0,0,0));q.fuse=1;
 const {hits,events}=steps(lab,powder,2);assert.equal(events.filter(e=>e.cue==='pop').length,1);lab.dispose();
 return {near:hits.find(h=>h[0]===i),far:hits.find(h=>h[0]===j)};
}
test('self and an ally react once, falloff and real cover apply, armor cuts damage',()=>{
 const {near,far}=payout();assert.ok(near&&far);assert.ok(near[3]>far[3]&&near[3]>60&&near[3]<78&&far[3]>35&&near[4]>far[4]);
 const blocked=payout({wall:true});assert.equal(blocked.near,undefined);assert.equal(blocked.far,undefined);
 const protected_=payout({armor:true});assert.ok(protected_.near[3]<near[3]*.80);
});
test('global cap, removal and reset never accumulate solver toy bodies',()=>{
 const [lab,powder]=fixture();const bodies=[];for(let i=0;i<32;i++){const t=powder.launch(i,v(-6+i%6*2,4,Math.floor(i/6)*3-6),v(0,0,0));if(t)bodies.push(t.body);}
 assert.equal(bodies.length,TOY_CAP);steps(lab,powder,90);assert.equal(powder.toys.length,0);assert.ok(bodies.every(b=>!b.isValid()));
 lab.reset('standing',40,true,'grid');assert.equal(new PowderJugglerCombat(lab).toys.length,0);
 lab.dispose();
});
test('grounded sandbox AI releases one visible lob and finishes a bounded production score',()=>{
 const [lab]=fixture();const ids=[lab.addDummyAt(v(0,0,-2.55),0,700,'red'),lab.addDummyAt(v(0,0,2.55),Math.PI,1697,'blue')];
 const controllers=ids.map(i=>new ActiveRagdollController(lab,i)),m=new BoxingMatch(lab,true),sounds=new Set();m.powder.equip(0);m.powder.equip(1);
 for(let t=0;t<840;t++){
  for(const c of controllers){const k=c.unit;c.step({enabled:m.alive(k),recoveryEnabled:true,strength:m.power(k),idle:false,combatTarget:m.target(k),brawlPose:m.stance(k),goal:m.goal(k)});}
  m.beforeStep(controllers);m.capturePhysics(true);lab.step();m.afterStep(controllers);lab.resolveDestruction();
  for(const e of m.powder.takeEvents())sounds.add(e.cue);
  if(m.powderHits>0)break;
 }
 assert.ok(sounds.has('prepare')&&sounds.has('lob')&&sounds.has('warning')&&sounds.has('pop'));
 assert.ok(m.powderHits>0&&m.health.some(h=>h<100&&h>=57));assert.equal(lab.integrityRepairs,0);
 lab.dispose();
});

test('all six toy sounds resolve to distinct recorded cue families without the log blast',()=>{
 const keys=Object.values(POWDER_FOLEY);assert.equal(new Set(keys).size,6);assert.ok(keys.every(cue=>cue.startsWith('powder-')));
 const origin=JSON.parse(readFileSync(new URL('../audio/POWDER-SOURCES.json',import.meta.url)));
 const takes=keys.flatMap(cue=>{assert.ok(recordings[cue].length>=1,cue);return POWDER_RECORDINGS[cue];});
 assert.ok(statSync(new URL('../audio/powder.mp3',import.meta.url)).size<170000);
 assert.equal(takes.length,25);
 let end=0;
 for(const t of takes.sort((a,b)=>a.start-b.start)){
  assert.equal(t.bank,'powder');assert.ok(t.start>=end+.07);end=t.start+t.duration;
  assert.ok(origin[t.id]?.length);
  for(const item of origin[t.id]){
   assert.equal(item.license,'https://creativecommons.org/publicdomain/zero/1.0/');
   assert.match(item.source,/^https:\/\/freesound\.org\//);
   assert.ok(item.edit.trimSeconds[1]>item.edit.trimSeconds[0]);
  }
 }
});

test('playable shell actually supplies the Powder catalog button and same-origin workshop link',()=>{
 const html=readFileSync(new URL('../ragdoll.html',import.meta.url),'utf8');
 assert.equal([...html.matchAll(/id="add-powder"/g)].length,1);
 assert.match(html,/id="powder-preview" href="\/prototypes\/equipment\/powder-juggler.html"/);
});
test('a solid wall and a teammate in the landing zone both suppress the initial AI wind-up',()=>{
 for(const prevent of ['wall','ally']){
  const [lab,powder]=fixture();
  const i=lab.addDummyAt(v(0,0,-2.5),0,99,'red'),j=lab.addDummyAt(v(0,0,2.5),Math.PI,77,'blue');
  if(prevent==='wall')lab.world.createCollider(RAPIER.ColliderDesc.cuboid(2,1.8,.05).setTranslation(0,1.8,0));
  else lab.addDummyAt(v(.8,0,2.45),0,22,'red');
  lab.step();powder.equip(i);powder.units.get(i).cooldown=0;
  for(let n=0;n<100;n++)powder.step(i,j,true,1);
  assert.equal(powder.units.get(i).wind,0,prevent);assert.equal(powder.toys.length,0);assert.equal(powder.takeEvents().length,0);
  lab.dispose();
 }
});

test('reload skips hand and cover queries, but a ready toy still checks the real route',()=>{
 const [lab,powder]=fixture();
 try{
  const owner=lab.addDummyAt(v(0,0,-2.5),0,99,'red'),target=lab.addDummyAt(v(0,0,2.5),Math.PI,77,'blue');
  lab.step();assert.ok(powder.equip(owner));
  let poses=0,rays=0;
  const hand=powder.handPoint.bind(powder),ray=lab.world.castRay.bind(lab.world);
  powder.handPoint=(...args)=>{poses++;return hand(...args);};
  lab.world.castRay=(...args)=>{rays++;return ray(...args);};
  const state=powder.units.get(owner);state.cooldown=4.65;
  for(let i=0;i<200;i++)powder.step(owner,target,true,1);
  assert.equal(poses,0);assert.equal(rays,0);assert.equal(state.wind,0);
  state.cooldown=0;powder.step(owner,target,true,1);
  assert.equal(poses,1);assert.equal(rays,1);assert.ok(state.wind>0);
 }finally{lab.dispose();}
});

test('a replacement Juggler in a recycled fighter slot gets a fresh kit',()=>{
 const [lab,powder]=fixture();
 try{
  const owner=lab.addDummyAt(v(0,0,0),0,99,'red');
  assert.ok(powder.equip(owner));
  const previous=powder.units.get(owner);previous.shots=8;
  lab.removeDummy(owner);
  const newcomer=lab.addDummyAt(v(3,0,0),0,77,'blue');
  assert.equal(newcomer,owner);assert.ok(powder.equip(newcomer));
  const next=powder.units.get(newcomer);
  assert.notEqual(next.rig,previous.rig);assert.equal(next.shots,0);
  assert.equal(powder.equip(newcomer),false);
 }finally{lab.dispose();}
});

test('one solved Powder burst gives a nearby rig a real radial and upward shove, without reaching through cover',()=>{
 for(const wall of [false,true]){
  const lab=new RagdollLab();
  try{
   lab.reset('standing',42,true,'grid');lab.setGravity(0);
   const i=lab.addDummyAt(v(.43,0,0),0,99,'blue');
   const m=new BoxingMatch(lab,true),p=lab.get('pelvis',i).body,t=lab.get('torso',i).body;
   if(wall)lab.world.createCollider(RAPIER.ColliderDesc.cuboid(.04,1.4,2).setTranslation(.22,1.2,0));
   lab.world.propagateModifiedBodyPositionsToColliders();lab.step();
   const b=m.powder.launch(-1,v(0,.27,0),v(0,0,0));b.fuse=1;
   let before=p.linvel();const upperBefore=t.linvel();
   m.capturePhysics(true);m.afterStep();
   const after=p.linvel();
   assert.equal(b.body.isValid(),false);
   assert.equal(m.powder.takeEvents().filter(e=>e.cue==='pop').length,1);
   assert.equal(m.powderHits,wall?0:1);
   if(wall)assert.deepEqual(after,before);
   else{
    const upper=t.linvel();
    assert.ok(after.x-before.x>2.9&&after.y-before.y>2.6,JSON.stringify({dX:after.x-before.x,dY:after.y-before.y,hp:m.health[i]}));
    assert.ok(upper.x-upperBefore.x-(after.x-before.x)>.65,'upper body visibly tips away');
    assert.ok(m.health[i]>20&&m.health[i]<38);assert.ok(m.fighters[i].stun>.45);
   }
   before=p.linvel();m.capturePhysics(true);m.afterStep();assert.deepEqual(p.linvel(),before);
  }finally{lab.dispose();}
 }
});

test('a compact burst fractures nearby wooden props and moves loose cargo, never through fixed cover',()=>{
 for(const wall of [false,true]){
  const lab=new RagdollLab();
  try{
   lab.reset('standing',42,true,'grid');lab.setGravity(0);
   const crate=lab.spawnProp('crate',v(.59,.43,-.45),.70),barrel=lab.spawnProp('barrel',v(.52,.46,.39),.72),far=lab.spawnProp('block',v(3.1,.42,.02),.70);
   if(wall)lab.world.createCollider(RAPIER.ColliderDesc.cuboid(.04,1.4,2).setTranslation(.23,1.2,0));
   lab.world.propagateModifiedBodyPositionsToColliders();lab.step();
   const powder=new PowderJugglerCombat(lab);
   const shot=powder.launch(-1,v(0,.35,0),v(0,0,0));shot.fuse=1;
   const before=[crate,barrel,far].map(p=>p.body.linvel());
   powder.advance(()=>{});
   const after=[crate,barrel,far].map(p=>p.body.linvel());
   assert.deepEqual(after[2],before[2]);
   if(wall)assert.deepEqual(after,before);
   else assert.ok(after[0].x-before[0].x>1&&after[1].x-before[1].x>1);
   lab.resolveDestruction(null,true);
   assert.equal(lab.destruction.cratesBroken,wall?0:1);
   assert.equal(lab.destruction.barrelsBroken,wall?0:1);
   if(!wall){
    assert.ok(lab.props.some(p=>p.def.name==='Wood fragment'&&p.body.linvel().x>.6));
    assert.ok(lab.props.some(p=>p.def.name==='Barrel fragment'&&p.body.linvel().x>.6));
    assert.deepEqual(lab.destruction.drainPropAudio().map(e=>e.kind).sort(),['barrelbreak','cratebreak']);
   }
  }finally{lab.dispose();}
 }
});

test('a clear ordinary near-hit carries the ragdoll outward, while a wall or the edge prevents it',()=>{
 for(const mode of ['clear','wall','outside']){
  const lab=new RagdollLab();
  try{
   lab.reset('standing',42,true,'grid');
   const i=lab.addDummyAt(v(mode==='outside'?3.45:1.55,0,0),0,99,'blue');
   const fight=new BoxingMatch(lab,true),pelvis=lab.get('pelvis',i).body;
   if(mode==='wall')lab.world.createCollider(RAPIER.ColliderDesc.cuboid(.06,1.4,2).setTranslation(.72,1.2,0));
   lab.world.propagateModifiedBodyPositionsToColliders();
   for(let n=0;n<3;n++)lab.step();
   const jar=fight.powder.launch(-1,v(0,.27,0),v(0,0,0));jar.fuse=1;
   fight.capturePhysics(true);fight.afterStep();
   const start=pelvis.translation(),initialHealth=fight.health[i];
   for(let n=0;n<24;n++){fight.capturePhysics(true);lab.step();fight.afterStep();}
   const outward=pelvis.translation().x-start.x;
   if(mode==='clear'){assert.ok(initialHealth<=63&&initialHealth>38,initialHealth);assert.ok(outward>.9,outward);}
   else{assert.equal(initialHealth,100);assert.ok(Math.abs(outward)<.2,outward);}
   assert.equal(fight.powderHits,mode==='clear'?1:0);
   assert.equal(lab.integrityRepairs,0);
  }finally{lab.dispose();}
 }
});
