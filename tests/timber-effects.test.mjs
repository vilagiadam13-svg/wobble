import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v,add,rotate} from '../src/ragdoll.ts';
import {terrainHeight} from '../src/timber-terrain.ts';
import {LOG_TRAP,logCentres} from '../src/arena-layout.ts';
import {timberSlamStrength} from '../src/arena-destruction.ts';
import {TimberEffects,DUST_CAP,DIRT_CAP} from '../src/timber-effects.ts';
await RAPIER.init();
test('raised log stack is close to ramp crest and real ground contacts generate slam and rolling effects',()=>{
 const l=new RagdollLab();try{
 l.reset('standing',42,true,'timber');
 const centres=logCentres();
 assert.ok(centres[0].y>3.4);assert.ok(LOG_TRAP.stackOffset<-1.5);
 const events=[],blastContacts=[];
 // Independent post-solver manifold observation before destruction can
 // retire the hit prop. Ground-only slam/roll still obey the old contract.
 const step=()=>{
  l.step();const contacts=[];
  const logs=l.props.filter(p=>p.def.name==='Log'&&(typeof l.destruction.isImpactLog!=='function'||l.destruction.isImpactLog(p)));
  for(const p of logs)l.world.contactPairsWith(p.collider,other=>{
   l.world.contactPair(p.collider,other,(m,flip)=>{
    for(let i=0;i<m.numContacts();i++){
     const impulse=m.contactImpulse(i),local=flip?m.localContactPoint1(i):m.localContactPoint2(i);
     if(impulse<20||!local)continue;
     contacts.push({point:add(other.translation(),rotate(local,other.rotation())),impulse,source:p.body.handle,target:other.handle,ground:other.handle===l.ground?.handle||other.handle===l.terrain?.handle});
    }
   });
  });
  l.resolveDestruction();const emitted=l.destruction.drainEffects();events.push(...emitted);
  for(const e of emitted.filter(e=>e.kind==='blast')){
   const distance=c=>Math.hypot(c.point.x-e.point.x,c.point.y-e.point.y,c.point.z-e.point.z);
   const closest=contacts.sort((a,b)=>distance(a)-distance(b))[0];
   assert.ok(closest&&distance(closest)<.002,'blast must coincide with actual heavy contact on registered source in this solver step');
   blastContacts.push({tick:l.simulationTick,impulse:closest.impulse,ground:closest.ground,error:distance(closest),point:e.point});
  }
 };
 for(let i=0;i<120;i++)step();assert.equal(events.length,0);
 assert.ok(l.destruction.releaseLogs(l));
 let maxSpeed=0;
 for(let i=0;i<360;i++){step();for(const p of l.props.filter(p=>p.def.name==='Log')){const v=p.body.linvel();maxSpeed=Math.max(maxSpeed,Math.hypot(v.x,v.z));}}
 const slams=events.filter(e=>e.kind==='slam'),rolls=events.filter(e=>e.kind==='roll');
 console.log('TIMBER_FX',JSON.stringify({height:centres[0].y,maxSpeed,slams:slams.length,rolls:rolls.length,maxStrength:Math.max(0,...slams.map(e=>e.strength))}));
 assert.ok(slams.length>0);assert.ok(rolls.length>0);assert.ok(maxSpeed>3.5);
 assert.ok([...slams,...rolls].every(e=>Math.abs(e.point.y-terrainHeight(e.point.x,e.point.z))<.12),'ordinary ground effects remain terrain-bound');
 assert.ok(events.every(e=>Object.values(e.point).every(Number.isFinite)&&Object.values(e.velocity).every(Number.isFinite)&&e.strength>=0&&e.strength<=1));
 assert.ok(blastContacts.length>0,'actual natural release still generates a blast');
 console.log('TIMBER_BLAST_CONTACTS',JSON.stringify(blastContacts));
 }finally{l.dispose();}
});
test('ground effects reject resting contacts and scale with collision work',()=>{
 assert.equal(timberSlamStrength(300,.1),0);
 assert.equal(timberSlamStrength(10,4),0);
 assert.ok(timberSlamStrength(200,4)>timberSlamStrength(100,2));
 assert.equal(timberSlamStrength(3000,10),1);
});
test('visual debris is 3D, bounded, decays, and camera shake is capped',()=>{
 const fx=new TimberEffects(),camera=new THREE.Vector3(2,3,4),offset=new THREE.Vector3();
 for(let i=0;i<20;i++)fx.emit({kind:'slam',point:v(0,0,0),strength:1,velocity:v(0,0,5)},camera);
 fx.update(.016);assert.equal(fx.group.children.length,2);
 assert.ok(fx.dust.count>0&&fx.dust.count<=DUST_CAP&&fx.dirt.count>0&&fx.dirt.count<=DIRT_CAP);
 assert.ok(fx.shakeOffset(offset).length()<=.09);
 for(let i=0;i<90;i++)fx.update(1/60);
 assert.equal(fx.activeCount,0);assert.equal(fx.dust.count+fx.dirt.count,0);assert.ok(fx.shakeOffset(offset).length()<.001);
 fx.clear();assert.equal(fx.shakeOffset(offset).length(),0);
 fx.emit({kind:'roll',point:v(0,0,0),strength:.5,velocity:v(0,0,4)},camera);fx.update(.016);assert.equal(fx.shakeOffset(offset).length(),0);
});

test('arrow material chips stay on the struck face, reuse the pool, and never shake the camera',()=>{
 const fx=new TimberEffects(),camera=new THREE.Vector3(2,3,4),offset=new THREE.Vector3(),mat=new THREE.Matrix4(),color=new THREE.Color();
 const event={cue:'wood',point:v(0,-.3,1),normal:v(0,0,-1),id:10};
 fx.arrowContact(event,camera);fx.update(1/60);
 assert.equal(fx.dirt.count,2);assert.equal(fx.dust.count,0);assert.equal(fx.group.children.length,2);
 for(let i=0;i<fx.dirt.count;i++){fx.dirt.getMatrixAt(i,mat);assert.ok(mat.elements[14]<.965&&mat.elements[13]<0,'chips start outward from the exact contact face, not at a flat y=0');}
 fx.dirt.getColorAt(0,color);const wood=color.clone();
 fx.clear();fx.arrowContact({...event,cue:'metal'},camera);fx.update(1/60);
 assert.equal(fx.dirt.count,3);fx.dirt.getColorAt(0,color);assert.notEqual(wood.getHex(),color.getHex());
 fx.clear();fx.arrowContact({...event,cue:'stone'},camera);fx.update(1/60);
 assert.equal(fx.dirt.count,2);fx.dirt.getColorAt(0,color);assert.notEqual(wood.getHex(),color.getHex());
 for(let i=0;i<300;i++)fx.arrowContact({...event,id:i},camera);
 fx.update(.02);assert.equal(fx.dirt.count,DIRT_CAP);assert.equal(fx.shakeOffset(offset).length(),0);
 fx.update(.35);assert.equal(fx.dirt.count,0);
 fx.arrowContact(event,new THREE.Vector3(0,0,66.1));fx.update(.016);assert.equal(fx.dirt.count,0);
});

test('dust and chips never submit or upload an empty particle batch',()=>{
 const fx=new TimberEffects(),cam=new THREE.Vector3(2,3,4),batches=[fx.dust,fx.dirt];
 const versions=()=>batches.map(m=>m.instanceMatrix.version);
 const before=versions();for(let i=0;i<15;i++)fx.update(1/60);
 assert.deepEqual(versions(),before);
 assert.ok(batches.every(m=>!m.visible&&m.count===0));
 fx.emit({kind:'slam',point:v(0,0,0),strength:.85,velocity:v(0,-6,0)},cam);fx.update(1/60);
 for(const m of batches){
  assert.ok(m.visible&&m.count>0);
  assert.deepEqual(m.instanceMatrix.updateRanges,[{start:0,count:m.count*16}]);
  assert.deepEqual(m.instanceColor.updateRanges,[{start:0,count:m.count*3}]);
 }
 for(let i=0;i<75;i++)fx.update(1/60);
 assert.ok(batches.every(m=>!m.visible&&m.count===0));
 const expired=versions();fx.update(1/60);assert.deepEqual(versions(),expired);
 fx.emit({kind:'slam',point:v(0,0,0),strength:.3,velocity:v(0,-3,0)},cam);fx.update(1/60);
 assert.ok(batches.every(m=>m.visible));
 fx.clear();assert.ok(batches.every(m=>!m.visible&&m.count===0));
});
