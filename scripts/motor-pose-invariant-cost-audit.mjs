import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import RAPIER from '@dimforge/rapier3d-compat';
await RAPIER.init();
const roots=process.argv.slice(2);
assert.equal(roots.length,2,'provide baseline and candidate worktree roots');
async function profile(root,arena,seed,crowd){
 const src=path=>pathToFileURL(resolve(root,'src',path)).href;
 const [{RagdollLab,v},{ActiveRagdollController},{BoxingMatch}]=await Promise.all([import(src('ragdoll.ts')),import(src('active-ragdoll.ts')),import(src('boxing.ts'))]);
 const lab=new RagdollLab();
 try{
  lab.reset('standing',seed,true,arena);
  const controllers=[];
  for(let i=0;i<(crowd?16:1);i++){
   const j=i>>1,red=i%2===0,x=crowd?(red?-7:7):0,z=crowd?(j-3.5)*1.8+(red?-.32:.32):-6;
   const slot=lab.addDummyAt(v(x,lab.groundHeight(x,z),z),crowd?(red?Math.PI/2:-Math.PI/2):0,seed+i*17,red?'red':'blue');
   assert.equal(slot,i);controllers.push(new ActiveRagdollController(lab,slot));
  }
  const match=new BoxingMatch(lab,true);
  if(crowd)for(const i of [0,1,6,7,12,13]){match.equipFootmanWeapons(i,i>=12);}
  let inPose=false,poseCalls=0,walkingPoses=0,sines=0,equipmentReads=0,axisReconfigurations=0;
  let bat=null,glove=null;
  const sin=Math.sin;Math.sin=function(x){if(inPose)sines++;return sin(x);};
  for(const map of [lab.weapons,lab.fists,lab.footmanWeapons]){
   const get=map.get;map.get=function(i){if(inPose)equipmentReads++;return get.call(this,i);};
  }
  const raw=controllers[0].motors[0].raw,configure=raw.jointConfigureMotorModel;
  raw.jointConfigureMotorModel=function(...args){if(inPose)axisReconfigurations++;return configure.apply(this,args);};
  for(const c of controllers){
   const pose=c.pose.bind(c);
   c.pose=(...args)=>{poseCalls++;walkingPoses+=Number(c.walking);inPose=true;try{return pose(...args);}finally{inPose=false;}};
  }
  try{
  const records=createHash('sha256');
  for(let tick=0;tick<600;tick++){
   if(crowd&&tick===120){bat=match.equipThunder(8);glove=match.equipFist(9);assert.ok(bat?.joint&&glove?.joint);}
   if(crowd&&tick===200){bat.drop();glove.drop();assert.equal(bat.joint,null);assert.equal(glove.joint,null);}
   if(crowd){match.preparePickups(null);match.prepareRoam(true,null);}
   for(const c of controllers)c.step(crowd?{enabled:match.alive(c.unit),recoveryEnabled:true,strength:match.power(c.unit),idle:true,combatTarget:match.pickupTarget(c.unit)??match.target(c.unit,true),goal:match.goal(c.unit),pickup:match.pickupReach(c.unit),brawlPose:match.stance(c.unit),defensiveLean:match.lean(c.unit)}:{idle:true,goal:v(0,0,2)});
   if(crowd){match.beforeStep(controllers,1,null);match.capturePhysics(true);}
   lab.step();if(crowd)match.afterStep(controllers);
   lab.resolveDestruction();lab.destruction.drainEffects();
   records.update(JSON.stringify([lab.parts.map(p=>[p.current,p.body.linvel(),p.body.angvel()]),controllers.map(c=>[c.state,c.footGroundMask,c.swingIndex,c.gait]),match.health,match.hits,match.knightParries]));
  }
  return {arena,seed,crowd,poseCalls,walkingPoses,sines,equipmentReads,axisReconfigurations,physicsHash:records.digest('hex'),hits:match.hits,repairs:lab.integrityRepairs};
  }finally{Math.sin=sin;raw.jointConfigureMotorModel=configure;}
 }finally{lab.dispose();}
}
for(const [arena,seed,crowd] of [['grid',42,false],['timber',42,false],['timber',167,false],['timber',42,true],['timber',167,true]]){
 const [before,after]=[await profile(roots[0],arena,seed,crowd),await profile(roots[1],arena,seed,crowd)];
 assert.equal(before.physicsHash,after.physicsHash,JSON.stringify({before,after}));
 assert.equal(before.poseCalls,after.poseCalls);assert.equal(before.walkingPoses,after.walkingPoses);assert.equal(before.repairs,after.repairs);
 assert.equal(after.axisReconfigurations,before.axisReconfigurations);
 if(crowd)assert.ok(after.axisReconfigurations>0,'equip and drop triggered actual wrist reconfiguration');
 assert.ok(after.sines<before.sines*.4);
 assert.equal(after.equipmentReads,after.poseCalls*3);
 assert.ok(after.equipmentReads<before.equipmentReads*.2);
 console.log('MOTOR_POSE_INVARIANTS_OK',JSON.stringify({before,after}));
}
