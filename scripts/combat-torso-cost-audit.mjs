import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import RAPIER from '@dimforge/rapier3d-compat';

await RAPIER.init();
const roots=process.argv.slice(2);
assert.equal(roots.length,2,'provide baseline and candidate worktree roots');
async function profile(root,arena,seed,loose){
 const src=name=>pathToFileURL(resolve(root,'src',name)).href;
 const [{RagdollLab,v},{ActiveRagdollController},{BoxingMatch}]=await Promise.all([
  import(src('ragdoll.ts')),import(src('active-ragdoll.ts')),import(src('boxing.ts'))
 ]);
 const l=new RagdollLab();
 try{
  l.reset('standing',seed,true,arena);
  const controllers=[];
  for(let i=0;i<16;i++){
   const j=i>>1,red=i%2===0,x=red?-5.1:5.1,z=(j-3.5)*1.75+(red?-.32:.32);
   const id=l.addDummyAt(v(x,l.groundHeight(x,z),z),red?Math.PI/2:-Math.PI/2,seed+i*17,red?'red':'blue');
   assert.equal(id,i);controllers.push(new ActiveRagdollController(l,id));
  }
  for(const [x,z] of [[-1.6,-2.6],[.6,1.8],[.9,5],[-3.4,3.8]]){
   assert.ok(l.spawnProp('block',v(x,l.groundHeight(x,z)+.45,z)));
  }
  const m=new BoxingMatch(l,true);
  for(const i of [0,1])m.bows.equip(i);
  for(const i of [2,3])m.equipFootmanWeapons(i);
  for(const i of [4,5])m.equipThunder(i);
  if(loose){
   for(const [kind,x,z] of [['thunder',-2,-4],['fist',2,-4],['thunder',-2,4],['fist',2,4]]){
    assert.ok(m.spawnLoose(kind,v(x,l.groundHeight(x,z)+.48,z),.4));
   }
  }
  const trace=createHash('sha256'),undo=[];
  let scoped=false,torsoReads=0,targetCalls=0;
  for(const rig of l.units){
   const b=rig.get('torso').body,original=b.translation.bind(b);
   b.translation=(...args)=>{if(scoped)torsoReads++;return original(...args);};undo.push(()=>{b.translation=original;});
  }
  const get=m.target.bind(m);m.target=(...args)=>{targetCalls++;scoped=true;try{return get(...args);}finally{scoped=false;}};
  try{
  for(let j=0;j<420;j++){
   const ai=()=>{
    m.preparePickups(null);m.prepareRoam(true,null);
    for(const c of controllers)c.step({enabled:m.alive(c.unit),recoveryEnabled:true,strength:m.power(c.unit),idle:true,combatTarget:m.pickupTarget(c.unit)??m.target(c.unit,true),goal:m.goal(c.unit),pickup:m.pickupReach(c.unit),brawlPose:m.stance(c.unit),defensiveLean:m.lean(c.unit)});
    m.beforeStep(controllers,1,null);
   };
   if(m.withOpponentPosePhase)m.withOpponentPosePhase(ai);else ai();
   m.capturePhysics(true);
   l.step();m.afterStep(controllers);l.resolveDestruction(undefined,true);
   trace.update(JSON.stringify([[...m.pickupClaims].map(([i,w])=>[i,w.owner]),m.pickups,m.health,m.hits,l.parts.map(p=>[p.current,p.body.linvel(),p.body.angvel()]),l.destruction.drainEffects(),l.destruction.drainPropAudio()]));
  }
  return {arena,seed,loose,torsoReads,targetCalls,pickups:m.pickups,hits:m.hits,repairs:l.integrityRepairs,trace:trace.digest('hex')};
  }finally{for(const restore of undo)restore();}
 }finally{l.dispose();}
}
for(const [arena,seed,loose] of [['grid',42,false],['timber',42,false],['grid',314,true],['timber',7,true]]){
 const before=await profile(roots[0],arena,seed,loose),after=await profile(roots[1],arena,seed,loose);
 console.log('COMBAT_TORSO_AUDIT',JSON.stringify({before,after}));
 assert.equal(after.trace,before.trace);assert.equal(after.targetCalls,before.targetCalls);
 assert.ok(before.hits>0&&before.torsoReads>1000);
 assert.ok(after.repairs===0&&before.repairs===0);
 assert.ok(after.torsoReads<before.torsoReads*.7);
}
