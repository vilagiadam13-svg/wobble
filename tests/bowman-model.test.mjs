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
