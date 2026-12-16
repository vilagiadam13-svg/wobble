import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v,rotate} from '../src/ragdoll.ts';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {resolvePlacement} from '../src/sandbox-catalog.ts';
await RAPIER.init();
// Isolated real Rapier ramp with the production terrain controller and
// support interface. No mocked contacts, forces, or controller states.
function ramp(degrees,axis='z'){
 const l=new RagdollLab();l.reset('standing',42,true,'grid');
 l.world.removeCollider(l.ground,true);l.arena='timber';
 const angle=degrees*Math.PI/180,slope=Math.tan(angle);
 const h=(x,z)=>slope*(axis==='z'?z:x);
 const body=l.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0,-.5/Math.cos(angle),0).setRotation(axis==='z'?{x:-Math.sin(angle/2),y:0,z:0,w:Math.cos(angle/2)}:{x:0,y:0,z:Math.sin(angle/2),w:Math.cos(angle/2)}));
 l.ground=l.terrain=l.world.createCollider(RAPIER.ColliderDesc.cuboid(18,.5,18).setFriction(.85),body);
 l.groundHeight=h;l.supportHeight=h;
 return l;
}
function penetration(l,foot){
 const p=foot.body.translation(),q=foot.body.rotation(),s=foot.def.size;let depth=0;
 for(const x of [-s.x/2,s.x/2])for(const z of [-s.z/2,s.z/2]){
  const o=rotate(v(x,-s.y/2,z),q);depth=Math.max(depth,l.groundHeight(p.x+o.x,p.z+o.z)-p.y-o.y);
 }return depth;
}
for(const [degrees,axis,direction,seed,yaw] of [
 [3,'z',1,2654435803,0],[12,'z',1,1013904284,0],[25,'z',1,3668340053,0],
 [35,'z',1,2027808526,0],[25,'z',-1,2654435803,Math.PI],[35,'z',-1,2027808526,Math.PI],
 [25,'x',1,1013904284,0],[35,'x',1,3668340053,0],
]){
 test('actual ramp '+degrees+'° '+axis+' direction '+direction,()=>{
  const l=ramp(degrees,axis);try{
   const start=-3*direction,finish=3*direction;
   const point=v(0,l.groundHeight(0,start),start);
   const id=l.addDummyAt(point,yaw,seed,'red'),c=new ActiveRagdollController(l,id);
   let progress=0,stuck=0,maxStuck=0,balanced=0,steps=0,trace=[],maxCross=0,swings=[0,0];
   for(let i=0;i<1200;i++){
    c.step({goal:v(0,0,finish),idle:true});l.step();steps++;
    const p=l.get('pelvis',id).body.translation();
    progress=Math.max(progress,(p.z-start)*direction);maxCross=Math.max(maxCross,Math.abs(p.x));
    if(c.swingIndex>=0&&c.supportCount>0){const f=l.get((c.swingIndex===0?'left':'right')+' foot',id),q=f.body.translation();if(q.y-l.groundHeight(q.x,q.z)>.19)swings[c.swingIndex]++;}
    if(c.state==='balancing'&&c.tiltDegrees<40)balanced++;
    const depth=Math.max(...['left','right'].map(s=>penetration(l,l.get(s+' foot',id))));
    stuck=depth>.09?stuck+1:0;maxStuck=Math.max(stuck,maxStuck);
    if(i%120===0)trace.push({t:i,p:[p.x,p.y,p.z].map(x=>+x.toFixed(2)),hip:+(p.y-l.groundHeight(p.x,p.z)).toFixed(2),feet:c.supportCount,walk:c.walking,speed:+c.walkSpeed.toFixed(2),swing:c.swingIndex,tilt:+c.tiltDegrees.toFixed(1),state:c.state,depth:+depth.toFixed(2)});
    if(progress>5.1)break;
   }
   console.log('SLOPE_TRAVERSE',JSON.stringify({degrees,axis,direction,seed,progress,balanced,steps,maxStuck,maxCross,swings,state:c.state,trace}));
   assert.ok(progress>4.8,'must cover most of a six metre path within 20 simulated seconds');
   assert.ok(balanced>steps*.60,'must remain upright for most of traversal');
   assert.ok(maxStuck<12,'no persistent shoe penetration');
   assert.ok(maxCross<1.3,'stay near intended path, not slide down the hill');
   assert.ok(swings.every(n=>n>10),'both feet must actually lift during travel');
   assert.equal(c.state,'balancing');
  }finally{l.dispose();}
 });
}
test('real sandbox spawn path, production seed sequence, turning and AI fight on Timber',()=>{
 const l=new RagdollLab();try{
  l.reset('standing',42,true,'timber');
  const ids=[],cs=[];
  for(const [i,x,z,yaw,team] of [[1,-2,-6,Math.PI/2,'red'],[2,2,1,-Math.PI/2,'blue']]){
   const point=v(x,l.groundHeight(x,z),z),base=resolvePlacement(l,'plain',point,yaw);
   const id=l.addDummyAt(base,yaw,(42+Math.imul(i,2654435761))>>>0,team);
   ids.push(id);cs.push(new ActiveRagdollController(l,id));l.spreadSpawn(id);
  }
  const m=new BoxingMatch(l,true),starts=ids.map(id=>l.get('pelvis',id).body.translation());
  let closest=Infinity,travel=[0,0];
  for(let i=0;i<1500;i++){
   m.preparePickups();m.prepareRoam(true);
   for(const c of cs)c.step({enabled:m.alive(c.unit),strength:m.power(c.unit),idle:true,goal:m.goal(c.unit),combatTarget:m.target(c.unit),brawlPose:m.stance(c.unit),defensiveLean:m.lean(c.unit)});
   m.beforeStep(cs);m.capturePhysics(true);l.step();m.afterStep(cs);
   const p=ids.map(id=>l.get('pelvis',id).body.translation());
   closest=Math.min(closest,Math.hypot(p[0].x-p[1].x,p[0].z-p[1].z));
   for(let k=0;k<2;k++)travel[k]=Math.max(travel[k],Math.hypot(p[k].x-starts[k].x,p[k].z-starts[k].z));
   if(closest<2.1&&m.hits>0&&travel.every(d=>d>1))break;
  }
  console.log('SANDBOX_TERRAIN_BATTLE',JSON.stringify({travel,closest,hits:m.hits,physicalHits:m.physicalHits}));
  assert.ok(travel.every(d=>d>1));assert.ok(closest<2.1);assert.ok(m.hits>0||m.physicalHits>0);
 }finally{l.dispose();}
});

test('walk through real flat-to-slope-to-flat transitions without getting stuck',()=>{
 const l=new RagdollLab();try{
  l.reset('standing',42,true,'grid');l.world.removeCollider(l.ground,true);l.arena='timber';
  const rows=[[-10,0],[-3,0],[0,1.5],[3,1.5],[6,0],[10,0]],vertices=[],indices=[];
  for(const [z,y] of rows)vertices.push(-10,y,z,10,y,z);
  for(let i=0;i<rows.length-1;i++){const a=i*2;indices.push(a,a+2,a+1,a+1,a+2,a+3);}
  const b=l.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  l.ground=l.terrain=l.world.createCollider(RAPIER.ColliderDesc.trimesh(new Float32Array(vertices),new Uint32Array(indices),RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES).setFriction(.85),b);
  const height=(x,z)=>z<=-3?0:z<0?(z+3)*.5:z<=3?1.5:z<6?(6-z)*.5:0;
  l.groundHeight=height;l.supportHeight=height;
  const id=l.addDummyAt(v(0,0,-5),0,927),c=new ActiveRagdollController(l,id);
  let progress=0,peak=0,stuck=0,maxStuck=0,balanced=0,steps=0;
  for(let i=0;i<1800;i++){
   c.step({goal:v(0,0,8),idle:true});l.step();steps++;
   const p=l.get('pelvis',id).body.translation();progress=Math.max(progress,p.z+5);peak=Math.max(peak,p.y);
   if(c.state==='balancing'&&c.tiltDegrees<40)balanced++;
   const depth=Math.max(...['left','right'].map(s=>penetration(l,l.get(s+' foot',id))));
   stuck=depth>.09?stuck+1:0;maxStuck=Math.max(stuck,maxStuck);
   if(p.z>7.05)break;
  }
  console.log('SLOPE_TRANSITION',JSON.stringify({progress,peak,maxStuck,balanced,steps,state:c.state}));
  assert.ok(progress>11.8);assert.ok(peak>2.3);assert.ok(maxStuck<12);assert.ok(balanced>steps*.75);
 }finally{l.dispose();}
});
