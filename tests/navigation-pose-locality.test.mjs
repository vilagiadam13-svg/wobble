import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v,rotate} from '../src/ragdoll.ts';
import {corpseObstacles,lowObstacleHeightAhead,arenaObstacles} from '../src/arena-navigation.ts';
await RAPIER.init();

// Frozen original formulas from v0.9.25, including #95's corridor-first gate.
function originalTop(p){
 const q=p.body.rotation(),s=p.def.size,axis=rotate(v(0,1,0),q);
 if(p.def.form==='ball')return p.body.translation().y+s.x/2;
 if(p.def.form==='capsule')return p.body.translation().y+s.x/2+Math.abs(axis.y)*(s.y-s.x)/2;
 const a=rotate(v(s.x/2,0,0),q),b=rotate(v(0,s.y/2,0),q),c=rotate(v(0,0,s.z/2),q);
 return p.body.translation().y+Math.abs(a.y)+Math.abs(b.y)+Math.abs(c.y);
}
function originalCorpses(l,unit=-1,blockingOnly=false){
 const result=[];
 for(const i of l.limpUnits){if(i===unit||l.sinkingUnits.has(i))continue;const rig=l.units[i];if(!rig)continue;
  for(const p of rig.values()){
   if(!/head|torso|pelvis|thigh|shin/.test(p.def.name))continue;
   const q=p.body.translation(),s=p.def.size,axis=rotate(v(0,1,0),p.body.rotation());
   const floor=l.supportHeight(q.x,q.z,q.y+.12);
   if(q.y-floor>1.3||q.y-floor<-.3)continue;
   if(blockingOnly&&originalTop(p)-floor<=.58)continue;
   const r=p.def.form==='ball'?s.x/2:p.def.form==='capsule'?s.x/2+Math.hypot(axis.x,axis.z)*(s.y-s.x)/2:Math.hypot(s.x,s.z)/2+s.y/2*Math.hypot(axis.x,axis.z);
   result.push({x:q.x,z:q.z,r:r+.28,unit:i});
  }
 }return result;
}
function originalLow(l,unit,start,dir){
 let height=0;
 for(const i of l.limpUnits){if(i===unit||l.sinkingUnits.has(i))continue;for(const p of l.units[i]?.values()??[]){
  const q=p.body.translation(),dx=q.x-start.x,dz=q.z-start.z,along=dx*dir.x+dz*dir.z,side=Math.abs(dx*dir.z-dz*dir.x);
  if(!(along>-.12&&along<.95&&side<.46))continue;
  const floor=l.supportHeight(q.x,q.z,q.y+.12),top=originalTop(p)-floor;
  if(top<.10||top>.58)continue;
  height=Math.max(height,top);
 }}return height;
}
function originalProps(l){
 const result=[];
 for(const p of l.props){
  const pos=p.body.translation(),size=p.def.size,axis=rotate(v(0,1,0),p.body.rotation());
  if(pos.y>2.2+size.y/2||pos.y<-.5)continue;
  const r=p.def.form==='cylinder'?Math.max(size.x/2,Math.abs(axis.y)<.8?size.y/2:0):Math.hypot(size.x,size.z)/2;
  result.push({x:pos.x,z:pos.z,r:r+.40});
 }return result;
}
function readCounts(l,fn){
 const proto=Object.getPrototypeOf(l.parts[0].body),translation=proto.translation,rotation=proto.rotation;
 let positions=0,rotations=0;
 proto.translation=function(){positions++;return translation.call(this);};
 proto.rotation=function(){rotations++;return rotation.call(this);};
 try{return {value:fn(),positions,rotations};}finally{proto.translation=translation;proto.rotation=rotation;}
}
const total=x=>x.positions+x.rotations;
for(const arena of ['grid','timber'])test(arena+' navigation reuses synchronous poses with exact corpse and prop obstacle parity',()=>{
 const l=new RagdollLab();try{
  l.reset('standing',42,true,arena);
  for(const [x,z] of [[-5,-5],[-3,-5],[-1,-5],[1,-5],[3,-5],[5,-5],[-5,1],[5,1]]){
   const id=l.addDummyAt(v(x,l.groundHeight(x,z),z),0,42+l.units.length);assert.notEqual(id,null);l.makeLimp(id);
  }
  assert.ok(l.spawnProp('block',v(0,.39,0)));
  assert.ok(l.spawnProp('crate',v(3,3,3)));
  assert.ok(l.spawnProp('barrel',v(-3,.5,-3)));
  for(let i=0;i<180;i++)l.step();
  const reports=[];let oldTotal=0,newTotal=0,positive=0,blocking=0,probeCount=0;
  for(let frame=0;frame<6;frame++){
   if(frame===1){
    for(const p of l.units[2].values())p.body.applyImpulse(v(p.def.mass*2,p.def.mass*2.1,0),true);
    const barrel=l.props.find(p=>p.def.name==='Barrel');assert.ok(barrel);
    barrel.body.setRotation({x:Math.SQRT1_2,y:0,z:0,w:Math.SQRT1_2},true);
   }
   if(frame===2){
    assert.ok(l.spawnProp('crate',v(2,7,-2)));
    const block=l.props.find(p=>p.def.name==='Heavy block');assert.ok(block);
    block.body.setTranslation(v(3,-1,0),true);
   }
   if(frame===3)l.sinkingUnits.add(7);
   if(frame===4&&l.props.length)l.removeProp(l.props[0]);
   if(frame)for(let i=0;i<6;i++)l.step();
   // Static obstacle prefix unchanged; isolate it without touching solver bodies.
   const props=l.props;let staticPrefix;
   try{l.props=[];staticPrefix=arenaObstacles(l);}finally{l.props=props;}
   const probes=[];
   for(const p of l.parts){if(!['head','pelvis','torso'].includes(p.def.name))continue;
    const q=p.body.translation();for(const dir of [v(1,0,0),v(0,0,1),v(.6,0,.8)]){
     probes.push([-1,v(q.x-dir.x*.4,q.y,q.z-dir.z*.4),dir]);
     probes.push([p.unit,q,dir]);
    }
   }
   const old=readCounts(l,()=>({all:originalCorpses(l),blocked:originalCorpses(l,-1,true),excluded:originalCorpses(l,2,true),props:[...staticPrefix,...originalProps(l)],low:probes.map(args=>originalLow(l,...args))}));
   const next=readCounts(l,()=>({all:corpseObstacles(l),blocked:corpseObstacles(l,-1,true),excluded:corpseObstacles(l,2,true),props:arenaObstacles(l),low:probes.map(args=>lowObstacleHeightAhead(l,...args))}));
   assert.deepEqual(next.value,old.value,'exact circle order, dimensions and low height parity at frame '+frame);
   assert.ok(next.positions<=old.positions&&next.rotations<=old.rotations);
   oldTotal+=total(old);newTotal+=total(next);positive+=old.value.low.filter(h=>h>0).length;blocking+=old.value.blocked.length;probeCount+=probes.length;
   reports.push({frame,probes:probes.length,old:{positions:old.positions,rotations:old.rotations},next:{positions:next.positions,rotations:next.rotations},blocking:old.value.blocked.length,props:old.value.props.length-staticPrefix.length});
  }
  assert.ok(positive>0,'positive low obstacle coverage');
  assert.ok(blocking>0,'actual high blocking corpse coverage');
  assert.ok(newTotal<oldTotal,'strict getter reduction over mixed fixture');
  console.log('NAVIGATION_POSE_LOCALITY',JSON.stringify({arena,oldTotal,newTotal,positive,blocking,probeCount,reports}));
 }finally{l.dispose();}
});
