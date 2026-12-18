import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {RagdollLab,v,sub,inv,rotate} from '../src/ragdoll.ts';
import {beginDeathFace} from '../src/personality.ts';
import {FIXED_DT} from '../src/clock.ts';
await RAPIER.init();

function legacy(l,faces){
 const heads=new Map();
 for(const [i,rig] of l.units.entries()){
  if(l.limpUnits.has(i))continue;
  const h=rig.get('head');if(h)heads.set(i,h.body.translation());
 }
 for(const [i,f] of faces){
  if(l.limpUnits.has(i)){beginDeathFace(f);f.death.age=Math.min(f.style.deathDuration,f.death.age+FIXED_DT);continue;}
  f.age+=FIXED_DT;const h=l.get('head',i),p=heads.get(i)??h.body.translation();let best=64,nearest=null;
  for(const [j,g] of heads){if(i===j)continue;const d=sub(g,p),n=d.x*d.x+d.y*d.y+d.z*d.z;if(n<best){best=n;nearest=g;}}
  let x=0,y=0;
  if(nearest){const d=rotate(sub(nearest,p),inv(h.body.rotation())),n=Math.max(.35,Math.hypot(d.x,d.z));x=Math.max(-.92,Math.min(.92,d.x/n));y=Math.max(-.8,Math.min(.8,d.y/n));}
  f.x+=(x-f.x)*.11;f.y+=(y-f.y)*.11;
 }
}
test('face poses match raw post-solver reads, including death and same-slot replacement',()=>{
 const l=new RagdollLab();try{
  let frames=0,movingEyes=0;
  for(const arena of ['grid','timber']){
   l.reset('standing',42,true,arena);
   const place=(x,z,yaw,seed)=>l.addDummyAt(v(x,l.groundHeight(x,z),z),yaw,seed,'red');
   assert.equal(place(0,-6,0,42),0);assert.equal(place(1.7,-6,-.9,17),1);assert.equal(place(-1.7,-6,.9,93),2);
   const controllers=l.units.map((_,i)=>new ActiveRagdollController(l,i));
   const proto=Object.getPrototypeOf(l.get('head').body),translation=proto.translation,rotation=proto.rotation;
   let scope=false,wasm=0;
   proto.translation=function(){if(scope)wasm++;return translation.call(this);};
   proto.rotation=function(){if(scope)wasm++;return rotation.call(this);};
   const actual=l.updateFaces.bind(l);
   l.updateFaces=()=>{
    const expected=structuredClone(l.faces);legacy(l,expected);
    scope=true;try{actual();}finally{scope=false;}
    assert.deepEqual(l.faces,expected);frames++;
    if([...l.faces.values()].some(f=>Math.abs(f.x)>.04))movingEyes++;
   };
   try{
    for(let i=0;i<100;i++){
     if(i===18)controllers[2].goLimp();
     if(i===55){assert.ok(l.removeDummy(2));assert.equal(place(-3,-8,.1,11),2);controllers[2]=new ActiveRagdollController(l,2);}
     if(i===72){
      const f=l.get('left foot',1),p=f.body.translation(),before=l.integrityRepairs;
      f.body.setTranslation(v(p.x+2,p.y+.9,p.z),true);l.repairSeparatedRigs();assert.equal(l.integrityRepairs,before+1);
     }
     for(const c of controllers)c.step({goal:v(c.unit-1,0,-1),idle:true});
     l.step();
    }
    assert.equal(wasm,0);
   }finally{proto.translation=translation;proto.rotation=rotation;l.updateFaces=actual;}
  }
  assert.equal(frames,200);assert.ok(movingEyes>160);
 }finally{l.dispose();}
});

test('shared eye distances retain first-slot ties, the eight metre cutoff, and reset reuse',()=>{
 const l=new RagdollLab();try{
  l.reset('standing',42,true,'grid');
  for(let i=0;i<3;i++)assert.equal(l.addDummyAt(v(i*3,0,0),0,42+i,'red'),i);
  const own=l.get('head',0),f=l.faces.get(0);
  own.current={p:v(0,1,0),q:{x:0,y:0,z:0,w:1}};
  l.get('head',1).current={p:v(-1,1,1),q:own.current.q};
  l.get('head',2).current={p:v(1,1,1),q:own.current.q};
  l.updateFaces();assert.ok(f.x<0,'equal-distance left slot is used first');
  l.makeLimp(1);f.x=0;f.y=0;l.updateFaces();assert.ok(f.x>0,'defeated slot is ignored');
  l.get('head',2).current={p:v(8,1,0),q:own.current.q};
  f.x=0;f.y=0;l.updateFaces();assert.equal(f.x,0,'exactly eight metres is outside reach');
  l.reset('standing',42,true,'grid');
  assert.equal(l.faceHeads.length,0);assert.ok(l.facePoints.every(x=>x===null));
 }finally{l.dispose();}
});
