import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import RAPIER from '@dimforge/rapier3d-compat';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {RagdollLab,v} from '../src/ragdoll.ts';
await RAPIER.init();
const lab=new RagdollLab();
try{
 lab.reset('standing',42,true,'timber');
 const match=new BoxingMatch(lab,true),controllers=[];
 let probing=0,calls=0,supportQueries=0,grounded=0,gazeProbe=0,gazeReads=0,gazeCalls=0;
 const spot=(x,z)=>v(x,lab.groundHeight(x,z),z);
 const ground=lab.supportHeight.bind(lab);
 lab.supportHeight=(...args)=>{if(probing)supportQueries++;return ground(...args);};
 for(let i=0;i<8;i++){
  const z=-10+i%4*1.65,x=i<4?-4.1:4.1,id=lab.addDummyAt(spot(x,z),i<4?Math.PI/2:-Math.PI/2,42+i*71,i<4?'red':'blue');
  const c=new ActiveRagdollController(lab,id),contact=c.contact.bind(c);
  c.contact=(p)=>{calls++;probing++;try{const yes=contact(p);if(yes)grounded++;return yes;}finally{probing--;}};
  const gaze=c.updateGaze.bind(c);
  c.updateGaze=(...args)=>{gazeProbe++;gazeCalls++;try{return gaze(...args);}finally{gazeProbe--;}};
  controllers[id]=c;match.addFighter(id);
 }
 for(let i=0;i<8;i++){
  const id=lab.addDummyAt(spot((i%2?.95:-.95),-11+i*.84),0,99+i*13);
  lab.makeLimp(id);
 }
 for(let i=0;i<lab.units.length;i++){const head=lab.get('head',i).body,translation=head.translation.bind(head);head.translation=()=>{if(gazeProbe)gazeReads++;return translation();};}
 for(let i=0;i<85;i++){for(const c of controllers)c.step({idle:false});lab.step();lab.resolveDestruction();}
 const trace=createHash('sha256');
 for(let i=0;i<480;i++){
  match.preparePickups(null);
  for(const c of controllers){const k=c.unit;c.step({enabled:match.alive(k),idle:false,strength:match.power(k),combatTarget:match.pickupTarget(k)??match.target(k),pickup:match.pickupReach(k),brawlPose:match.stance(k),goal:match.goal(k)});}
  match.beforeStep(controllers,1,null);match.capturePhysics(true);lab.step();match.afterStep(controllers);
  lab.resolveDestruction();lab.destruction.drainEffects();
  trace.update(JSON.stringify([match.health,controllers.map(c=>[c.footGroundMask,lab.get('pelvis',c.unit).body.translation()])]));
 }
 assert.ok(calls>1000&&grounded>1000&&match.hits>0);
 console.log('CORPSE_SUPPORT_AUDIT',JSON.stringify({supportQueries,calls,grounded,gazeCalls,gazeReads,hits:match.hits,trace:trace.digest('hex')}));
}finally{lab.dispose();}
