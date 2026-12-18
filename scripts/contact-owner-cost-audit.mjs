import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import RAPIER from '@dimforge/rapier3d-compat';
await RAPIER.init();
const roots=process.argv.slice(2);
assert.equal(roots.length,2,'provide baseline and candidate worktree roots');
async function profile(root,arena){
 const src=path=>pathToFileURL(resolve(root,'src',path)).href;
 const [{RagdollLab,v},{ActiveRagdollController},{BoxingMatch},{WorldAudio}]=await Promise.all([import(src('ragdoll.ts')),import(src('active-ragdoll.ts')),import(src('boxing.ts')),import(src('world-audio.ts'))]);
 const lab=new RagdollLab();
 try{
  lab.reset('standing',42,true,arena);
  const cs=[];
  for(let i=0;i<16;i++){
   const j=i>>1,red=i%2===0,x=red?-5:5,z=(j-3.5)*1.9+(red?-.32:.32);
   const k=lab.addDummyAt(v(x,lab.groundHeight(x,z),z),red?Math.PI/2:-Math.PI/2,42+i*17,red?'red':'blue');
   assert.equal(k,i);cs.push(new ActiveRagdollController(lab,k));
  }
  const m=new BoxingMatch(lab,true),audio=new WorldAudio();audio.reset(lab);
  for(const i of [0,1,6,7,12,13])m.bows.equip(i);
  for(const i of [2,3])m.equipFootmanWeapons(i);
  for(const i of [8,9]){m.fighters[i].hp=0;lab.makeLimp(i);}
  const box=lab.spawnProp('crate',v(0,lab.groundHeight(0,5)+.72,5));
  lab.spawnProp('barrel',v(0,lab.groundHeight(0,-5)+.75,-5));
  let scope='',checks={foot:0,bow:0,terrain:0},probes=0,kinds={},shots={};
  for(const a of [lab.parts,lab.props]){
   a.find=function(pred){return Array.prototype.find.call(this,(...args)=>{if(scope)checks[scope]++;return pred(...args);});};
  }
  const g=lab.groundHeight.bind(lab);lab.groundHeight=(...args)=>{if(scope==='foot')checks.terrain++;return g(...args);};
  const realStep=m.bows.step.bind(m.bows),realAdvance=m.bows.advance.bind(m.bows);
  m.bows.step=(...args)=>{scope='bow';try{return realStep(...args);}finally{scope='';}};
  m.bows.advance=(...args)=>{scope='bow';try{return realAdvance(...args);}finally{scope='';}};
  const h=createHash('sha256');
  for(let tick=0;tick<450;tick++){
   m.preparePickups(null);m.prepareRoam(true,null);
   for(const c of cs)c.step({enabled:m.alive(c.unit),recoveryEnabled:true,strength:m.power(c.unit),idle:true,combatTarget:m.target(c.unit,true),goal:m.goal(c.unit),brawlPose:m.stance(c.unit),defensiveLean:m.lean(c.unit)});
   m.beforeStep(cs,1,null);m.capturePhysics(true);
   lab.step();m.afterStep(cs);
   if(tick===1){const p=box.body.translation();m.bows.launch(-1,v(p.x,p.y,p.z-3),v(0,0,1));}
   if(tick%6===0){
    scope='foot';
    const events=[];
    for(const c of cs)if(m.alive(c.unit))for(const hand of ['left foot','right foot']){
     const e=audio.foot(lab,lab.get(hand,c.unit));events.push(e);kinds[e.kind]=(kinds[e.kind]??0)+1;probes++;
    }
    scope='';h.update(JSON.stringify(events));
   }
   const hits=m.bows.takeEvents();
   for(const e of hits)shots[e.cue]=(shots[e.cue]??0)+1;
   h.update(JSON.stringify([hits,m.health,m.hits,lab.parts.map(p=>p.current),m.bows.arrows.map(a=>[a.id,a.owner,a.point,a.direction,a.velocity,a.age,a.wet,a.stuck,a.anchor?.handle,a.local,a.localDir])]));
   lab.resolveDestruction();lab.destruction.drainEffects();
  }
  return {arena,checks,probes,kinds,shots,hits:m.hits,repairs:lab.integrityRepairs,hash:h.digest('hex')};
 }finally{lab.dispose();}
}
for(const arena of ['grid','timber']){
 const before=await profile(roots[0],arena),after=await profile(roots[1],arena);
 console.log('CONTACT_LOOKUP_AUDIT',JSON.stringify({before,after}));
 assert.equal(after.hash,before.hash);
 assert.equal(after.checks.foot,0);assert.equal(after.checks.bow,0);
 assert.ok(before.checks.foot>100&&before.checks.bow>100);
 assert.ok(after.checks.terrain<=before.checks.terrain);
}
