import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createBowman,BOW_TIPS} from '../prototypes/equipment/bowman-geometry.mjs';
import {RIG} from '../prototypes/equipment/knight-geometry.mjs';
const world=(o)=>o.getWorldPosition(new THREE.Vector3());
const near=(a,b)=>a.distanceTo(b)<1e-6;
test('Bowman nominal rig, finite geometry, bow fit and draw-string palm attachment',()=>{
 for(const team of ['blue','red']){
  const model=createBowman(team);try{
   assert.equal(model.mounts.size,RIG.length);
   for(const pose of ['ready','draw','ready','draw']){
    model.setPose(pose);const s=model.stats();assert.ok(s.finite&&s.eyeVisible);assert.ok(s.meshes<110&&s.triangles<18000);
    assert.ok(s.gripError<1e-7);assert.equal(s.hasArrow,pose==='draw');
    for(const f of Object.values(s.fit)){assert.ok(Math.abs(f.upper-.45)<1e-7);assert.ok(Math.abs(f.lower-.47)<1e-7);}
    for(let i=0;i<2;i++){
     const string=model.root.getObjectByName('bow-string-'+i),half=string.geometry.parameters.height/2;
     const a=string.localToWorld(new THREE.Vector3(0,-half,0)),b=string.localToWorld(new THREE.Vector3(0,half,0));
     assert.ok(near(a,model.weapon.localToWorld(new THREE.Vector3(...BOW_TIPS[i]))));
     const notch=pose==='draw'?world(model.mounts.get('right hand')):model.weapon.localToWorld(new THREE.Vector3(0,0,-.19));
     assert.ok(near(b,notch),'string ends at actual drawing palm or rest notch');
    }
    const ids=['hood-crown','hood-back-and-cheeks','leather-jerkin','left-leather-bracer','right-leather-bracer','back-quiver','bow-wood-limbs','wobbler-eyes'];
    for(const id of ids)assert.ok(model.root.getObjectByName(id),id);
    assert.ok(!model.root.getObjectByName('breastplate'));
    console.log('BOWMAN_MODEL',JSON.stringify(s));
   }
  }finally{model.dispose();}
 }
});

test('sculpted V2 hood has depth, true open face, wider shoulder mantle and body-local detail',()=>{
 const model=createBowman('blue');try{
  const head=model.mounts.get('head'),torso=model.mounts.get('torso');
  const hood=model.root.getObjectByName('hood-crown'),lip=model.root.getObjectByName('hood-thick-lip'),mantle=model.root.getObjectByName('shoulder-mantle');
  const bounds=o=>{o.geometry.computeBoundingBox();return o.geometry.boundingBox;};
  const b=bounds(hood),m=bounds(mantle);
  assert.ok(b.max.y>.39&&b.min.z<-.30&&b.max.z>.39&&b.max.x>.32,'actual volume beyond nominal .25m head radius');
  assert.ok(m.max.x>.43&&m.min.x<-.43&&m.max.z>.27&&m.min.z<-.27,'wraparound shoulder cape beyond bare .285m torso half width');
  assert.equal(hood.parent,head);assert.equal(lip.parent,head);assert.equal(mantle.parent,torso);
  assert.ok(lip.geometry.getAttribute('position').count>100,'thick aperture is geometry, not painted outline');
  const occluders=head.children.filter(o=>o.isMesh&&o.name.startsWith('hood-'));
  for(const pose of ['ready','draw']){
   model.setPose(pose);
   for(const x of [-.098,.098])for(const angle of [-.43,0,.43]){
    const target=new THREE.Vector3(x,.045,.268),start=target.clone().add(new THREE.Vector3(Math.sin(angle),0,Math.cos(angle)).multiplyScalar(2));
    head.localToWorld(start);head.localToWorld(target);
    const ray=new THREE.Raycaster(start,target.clone().sub(start).normalize(),0,start.distanceTo(target)-.001);
    assert.equal(ray.intersectObjects(occluders,false).length,0,'eyes stay visible through actual hood opening in '+pose+' at angle '+angle);
   }
  }
  for(const id of ['hood-opening-binding','hood-crown-seam','hoodie-front-bib','mantle-bound-hem','mantle-clasp-1','left-boot-shoe','right-boot-shoe','belt-buckle','quiver-strap-clasp','bow-arm-guard-ridge'])assert.ok(model.root.getObjectByName(id),id);
  assert.ok(model.stats().triangles<10000,'bounded low-poly model budget');
  console.log('BOWMAN_V2_HOOD',JSON.stringify({hood:b.getSize(new THREE.Vector3()).toArray(),mantle:m.getSize(new THREE.Vector3()).toArray(),meshes:model.stats().meshes,triangles:model.stats().triangles,eyeRays:12}));
 }finally{model.dispose();}
});

test('Bowman V2 grip refinement aligns hands with forearms and keeps bow upright in the draw pose',()=>{
 for(const team of ['blue','red']){
  const model=createBowman(team);try{
   for(const pose of ['ready','draw','ready']){
    model.setPose(pose);const s=model.stats();
    for(const side of ['left','right']){
     assert.ok(s.wristAlignment[side]>.99999,'hand longitudinal axis follows forearm, '+side);
     assert.equal(model.root.getObjectByName(side+'-grip-thumb').parent,model.mounts.get(side+' hand'));
    }
    assert.ok(s.gripError<1e-7);
    if(pose==='draw'){assert.ok(s.bowUp>.99999,'upright bow despite hand orientation');assert.ok(s.cheekDistance<.16,'draw palm near cheek, not chest');}
    else assert.ok(s.bowUp>.8&&s.bowUp<.99,'relaxed carried bow tilt');
    console.log('BOWMAN_GRIP_FIT',JSON.stringify({team,pose,wristAlignment:s.wristAlignment,bowUp:s.bowUp,cheekDistance:s.cheekDistance}));
   }
  }finally{model.dispose();}
 }
});
