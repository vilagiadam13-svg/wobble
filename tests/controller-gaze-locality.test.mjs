import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {RagdollLab,inv,rotate,sub,v} from '../src/ragdoll.ts';
await RAPIER.init();
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function oracle(lab,c,goal){
 const own=lab.get('head',c.unit).body.translation(),torso=lab.get('torso',c.unit).body,p=torso.translation(),q=torso.rotation();
 let nearest=null,best=36;for(const rig of lab.units){
  const other=rig.get('head');if(!other||other.unit===c.unit)continue;
  const d=sub(other.body.translation(),p),n=d.x*d.x+d.y*d.y+d.z*d.z;
  if(n<best){best=n;nearest=other;}
 }
 const time=c.age+c.unit*1.73;
 let yaw=.43*Math.sin(time*.49)+.12*Math.sin(time*.19+1.1),pitch=.065*Math.sin(time*.71);
 if((c.walking||c.boxing)&&goal){
  const d=rotate(v(goal.x-own.x,0,goal.z-own.z),inv(q));
  yaw=clamp(Math.atan2(d.x,d.z),-.94,.94);pitch=clamp(-Math.atan2(d.y,Math.hypot(d.x,d.z))+.045,-.38,.38);
 }else if(nearest){
  const d=rotate(sub(nearest.body.translation(),own),inv(q));
  yaw=clamp(Math.atan2(d.x,d.z),-.82,.82)*(.85+.15*Math.sin(time*.31));
  pitch=clamp(-Math.atan2(d.y,Math.hypot(d.x,d.z)),-.24,.24);
 }
 const follow=(c.walking||c.boxing)?.14:.055;
 return [c.gaze+(yaw-c.gaze)*follow,c.gazePitch+(pitch-c.gazePitch)*follow];
}
test('directed gaze skips all other heads; idle gaze matches the actual nearest-head rule',()=>{
 const lab=new RagdollLab();
 try{
  lab.reset('standing',42,true,'grid');
  const unit=lab.addDummyAt(v(0,0,0),0,42);
  for(const [x,z] of [[-2,1],[2,1],[4,2],[-4,2]])lab.addDummyAt(v(x,0,z),0,42);
  lab.makeLimp(1);const c=new ActiveRagdollController(lab,unit);c.age=2.1;
  let reads=0;
  for(let i=1;i<5;i++){const body=lab.get('head',i).body,translation=body.translation.bind(body);
   body.translation=()=>{reads++;return translation();};}
  for(const [walking,boxing,goal,expectedReads] of [[true,false,v(4,2,-3),0],[false,true,v(-4,1,2),0],[false,false,null,4],[false,false,null,4]]){
   c.walking=walking;c.boxing=boxing;const expected=oracle(lab,c,goal);reads=0;
   c.updateGaze(goal);assert.deepEqual([c.gaze,c.gazePitch],expected);assert.equal(reads,expectedReads);
   lab.step();
  }
 }finally{lab.dispose();}
});
