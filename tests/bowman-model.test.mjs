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

test('sculpted V2 hood has depth, true open face, sleeve-clear shoulder mantle and body-local detail',()=>{
 const model=createBowman('blue');try{
  const head=model.mounts.get('head'),torso=model.mounts.get('torso');
  const hood=model.root.getObjectByName('hood-crown'),lip=model.root.getObjectByName('hood-thick-lip'),mantle=model.root.getObjectByName('shoulder-mantle');
  const bounds=o=>{o.geometry.computeBoundingBox();return o.geometry.boundingBox;};
  const b=bounds(hood),m=bounds(mantle);
  assert.ok(b.max.y>.39&&b.min.z<-.30&&b.max.z>.39&&b.max.x>.32,'actual volume beyond nominal .25m head radius');
  assert.ok(m.max.x>.27&&m.max.x<=.289&&m.min.x>=-.289&&m.max.z>.27&&m.min.z<-.27,'deep fore/aft cowl leaves the sleeve pivots clear');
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

test('wrist-only comparison exactly preserves pre-refinement V2 arm, head and bow geometry',()=>{
 const model=createBowman('blue','original');try{
  const vec=a=>new THREE.Vector3(...a),down=vec([0,-1,0]);
  for(const pose of ['ready','draw','ready']){
   const draw=pose==='draw';model.setPose(pose);
   const targets={left:draw?[-1,1.64,.27]:[-.55,1.12,.28],right:draw?[-.075,1.64,.27]:[.40,1.09,.22]};
   for(const side of ['left','right']){
    // Frozen V2 arm fitting formula and inputs, before the wrist revision.
    const sign=side==='left'?-1:1,shoulder=vec([sign*.39,1.8,0]),hand=vec(targets[side]),dir=hand.clone().sub(shoulder),d=dir.length(),a=.45,b=.47;dir.normalize();
    const bend=vec(draw?(side==='left'?[0,-1,-.15]:[1,.65,-.55]):[sign,0,0]);bend.addScaledVector(dir,-bend.dot(dir)).normalize();
    const along=(a*a-b*b+d*d)/(2*d),height=Math.sqrt(a*a-along*along),elbow=shoulder.clone().addScaledVector(dir,along).addScaledVector(bend,height);
    const upper=elbow.clone().sub(shoulder).normalize(),lower=hand.clone().sub(elbow).normalize();
    const u=model.mounts.get(side+' upper arm'),f=model.mounts.get(side+' forearm'),h=model.mounts.get(side+' hand');
    assert.ok(near(u.position,shoulder.clone().addScaledVector(upper,.225)));
    assert.ok(near(f.position,elbow.clone().addScaledVector(lower,.1875)));
    assert.ok(near(h.position,hand));assert.ok(down.clone().applyQuaternion(u.quaternion).dot(upper)>.999999);
    assert.ok(down.clone().applyQuaternion(f.quaternion).dot(lower)>.999999);
    assert.ok(down.clone().applyQuaternion(h.quaternion).dot(lower)>.999999,'only wrist orientation corrected');
   }
   assert.equal(model.mounts.get('head').rotation.y,draw?-.72:0);
   const oldAim=draw?vec(targets.left).sub(vec(targets.right)).normalize():vec([-.25,0,1]).normalize();
   const oldBowQ=new THREE.Quaternion().setFromUnitVectors(vec([0,0,1]),oldAim);
   assert.ok(Math.abs(oldBowQ.dot(model.weapon.getWorldQuaternion(new THREE.Quaternion())))>.999999);
   for(let i=0;i<2;i++){
    const string=model.root.getObjectByName('bow-string-'+i),half=string.geometry.parameters.height/2;
    const a=string.localToWorld(vec([0,-half,0])),b=string.localToWorld(vec([0,half,0]));
    assert.ok(near(a,vec(BOW_TIPS[i]).applyQuaternion(oldBowQ).add(vec(targets.left))));
    assert.ok(near(b,draw?vec(targets.right):vec([0,0,-.19]).applyQuaternion(oldBowQ).add(vec(targets.left))));
   }
   console.log('BOWMAN_WRIST_ONLY',JSON.stringify({pose,targets,alignment:model.stats().wristAlignment,bowUp:model.stats().bowUp}));
  }
 }finally{model.dispose();}
});

test('natural draw uses a common elbow flexion axis, a nearly straight bow arm and untwisted wrists',()=>{
 for(const team of ['blue','red']){
  const model=createBowman(team,'natural');try{
   for(const pose of ['ready','draw','ready']){
    model.setPose(pose);const s=model.stats();assert.ok(s.finite&&s.gripError<1e-7);
    for(const side of ['left','right']){
     const u=model.mounts.get(side+' upper arm'),f=model.mounts.get(side+' forearm'),h=model.mounts.get(side+' hand');
     const relative=u.quaternion.clone().invert().multiply(f.quaternion);
     assert.ok(Math.abs(relative.y)<1e-6&&Math.abs(relative.z)<1e-6,'elbow flexes only around local X, not independently twisted');
     assert.ok(s.fit[side].hingeAlignment>.999999);
     assert.ok(Math.abs(f.quaternion.dot(h.quaternion))>.999999,'neutral wrist preserves forearm frame');
     assert.ok(Math.abs(s.fit[side].upper-.45)<1e-7&&Math.abs(s.fit[side].lower-.47)<1e-7);
    }
    if(pose==='draw'){
     assert.ok(s.fit.left.bendDegrees>5&&s.fit.left.bendDegrees<20,'bow elbow only gently flexed');
     assert.ok(s.fit.right.bendDegrees>85&&s.fit.right.bendDegrees<120,'drawing elbow flexes naturally');
     assert.ok(Math.abs(s.fit.right.elbow[1]-model.mounts.get('right hand').position.y)<.12,'draw elbow not pointed upward');
     assert.ok(s.bowUp>.999999);assert.ok(s.hasArrow);
     for(let i=0;i<2;i++){
      const string=model.root.getObjectByName('bow-string-'+i),half=string.geometry.parameters.height/2;
      assert.ok(near(string.localToWorld(new THREE.Vector3(0,half,0)),world(model.mounts.get('right hand'))));
     }
    }
    console.log('BOWMAN_ANATOMICAL_ELBOW',JSON.stringify({team,pose,fit:s.fit,wrist:s.wristAlignment,bowUp:s.bowUp}));
   }
  }finally{model.dispose();}
 }
});

test('reference draw places horizontal arrow beside lower face and keeps drawing elbow rearward',()=>{
 const model=createBowman('blue','natural');try{
  model.setPose('draw');const s=model.stats(),left=world(model.mounts.get('left hand')),right=world(model.mounts.get('right hand')),head=world(model.mounts.get('head'));
  assert.ok(Math.abs(left.y-right.y)<1e-7&&Math.abs(left.z-right.z)<1e-7,'horizontal arrow through both palms');
  assert.ok(head.y-right.y>.08&&head.y-right.y<.17,'nock at lower face, not collar');
  assert.ok(s.fit.right.elbow[0]-right.x>.42,'drawing elbow extends away from nock');
  assert.ok(Math.abs(s.fit.right.elbow[1]-right.y)<.06,'drawing elbow near hand height');
  assert.ok(s.fit.left.elbow[1]<left.y&&s.fit.left.bendDegrees<20,'slight downward elbow on extended bow arm');
  assert.ok(s.bowUp>.999999);
  console.log('BOWMAN_REFERENCE_ANCHOR',JSON.stringify({left:left.toArray(),right:right.toArray(),head:head.toArray(),fit:s.fit}));
 }finally{model.dispose();}
});
