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
 const [{RagdollLab,v},{ActiveRagdollController},{BoxingMatch},{ObjectAudio}]=await Promise.all([import(src('ragdoll.ts')),import(src('active-ragdoll.ts')),import(src('boxing.ts')),import(src('object-audio.ts'))]);
 const l=new RagdollLab();
 try{
  l.reset('standing',42,true,arena);
  const controllers=[];
  for(let i=0;i<16;i++){
   const j=i>>1,red=i%2===0,x=red?-5:5,z=(j-3.5)*1.9+(red?-.32:.32);
   const id=l.addDummyAt(v(x,l.groundHeight(x,z),z),red?Math.PI/2:-Math.PI/2,42+i*17,red?'red':'blue');
   assert.equal(id,i);controllers.push(new ActiveRagdollController(l,id));
  }
  const m=new BoxingMatch(l,true),a=new ObjectAudio();a.reset(l);
  for(const i of [0,1])m.bows.equip(i);
  for(const i of [2,3])m.equipFootmanWeapons(i);
  for(const i of [4,5])m.equipThunder(i);
  for(const i of [6,7])m.equipFist(i);
  if(arena==='timber')assert.ok(l.destruction.releaseLogs(l));
  for(let i=0;i<6;i++){
   const x=(i-2.5)*1.42,z=i%2?0:1.55,kind=['crate','barrel','block'][i%3];
   const p=l.spawnProp(kind,v(x,l.groundHeight(x,z)+1.4+(i%2)*.7,z),i*.25);
   if(p)p.body.setLinvel(v(i%2?-1:1,-2.1,1.05),true);
  }
  const rigid=Object.getPrototypeOf(l.parts[0].body),com=rigid.worldCom,velocity=rigid.linvel;
  let centers=0,velocities=0,scope=false;
  rigid.worldCom=function(...args){if(scope)centers++;return com.apply(this,args);};
  rigid.linvel=function(...args){if(scope)velocities++;return velocity.apply(this,args);};
  const trace=createHash('sha256'),cues={};
  try{
   for(let j=0;j<420;j++){
    m.preparePickups(null);m.prepareRoam(true,null);
    for(const c of controllers)c.step({enabled:m.alive(c.unit),recoveryEnabled:true,strength:m.power(c.unit),idle:true,combatTarget:m.target(c.unit,true),goal:m.goal(c.unit),brawlPose:m.stance(c.unit),defensiveLean:m.lean(c.unit)});
    m.beforeStep(controllers,1,null);m.capturePhysics(true);
    scope=true;try{
     if(j%140<112)a.capture(l,()=>true);else a.beginWaterVisualOnly(l,()=>true);
     for(const t of m.powder.toys)a.captureWaterOnly(l,t.body,[t.collider],()=>true);
    }finally{scope=false;}
    l.step();m.afterStep(controllers);l.resolveDestruction(undefined,true);
    const events=[];
    a.collect(l,e=>events.push(e));
    for(const e of events)cues[e.cue]=(cues[e.cue]??0)+1;
    trace.update(JSON.stringify([events,m.health,m.hits,l.parts.map(p=>p.current),l.destruction.drainEffects(),l.destruction.drainPropAudio()]));
   }
  }finally{rigid.worldCom=com;rigid.linvel=velocity;}
  return {arena,centers,velocities,cues,hits:m.hits,repairs:l.integrityRepairs,trace:trace.digest('hex')};
 }finally{l.dispose();}
}
for(const arena of ['grid','timber']){
 const before=await profile(roots[0],arena),after=await profile(roots[1],arena);
 console.log('OBJECT_AUDIO_MOTION_AUDIT',JSON.stringify({before,after}));
 assert.deepEqual(after.cues,before.cues);assert.equal(after.trace,before.trace);
 assert.ok(before.velocities>100&&after.velocities<before.velocities);
 if(arena==='timber')assert.ok(after.centers<before.centers*.85);
}
