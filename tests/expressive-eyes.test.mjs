import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import {personality,beginDeathFace,faceExpression,deathEyePose} from '../src/personality.ts';
import {WobblerEyes,WobblerEyeWhiteBatch,WobblerPupilBatch,lidGeometry} from '../src/wobbler-eyes.ts';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
await RAPIER.init();
test('eyelids cover a full-size eyeball without scaling the globe',()=>{
 const eyes=new WobblerEyes(),f={style:personality(42),age:0,x:0,y:0};
 eyes.update(f,new THREE.Color(0xe6a28d));
 const scales=eyes.eyes.map(e=>e.root.scale.clone());
 beginDeathFace(f);f.death.target=[0,0];f.death.age=1;
 eyes.update(f,new THREE.Color(0xe6a28d));
 eyes.root.visible=true;eyes.root.updateMatrixWorld(true);
 for(let i=0;i<2;i++){
  const e=eyes.eyes[i];assert.deepEqual(e.root.scale,scales[i]);assert.ok(e.upper.visible&&e.lower.visible);
  for(const y of [-.04,0,.04]){
   const p=e.root.localToWorld(new THREE.Vector3(0,y,.3));
   const ray=new THREE.Raycaster(p,new THREE.Vector3(0,0,-1));
   const hit=ray.intersectObjects([e.upper,e.lower,e.globe,e.pupil])[0];
   assert.ok(hit&&[e.upper,e.lower].includes(hit.object),'closed lid must occlude the globe and pupil');
  }
 }
 assert.equal(lidGeometry(.4)[0],lidGeometry(.4)[0]);
});
test('eye whites batch only visible in-frustum eyes and retain exact transforms when crowded slots change',()=>{
 const batch=new WobblerEyeWhiteBatch(6),a=new WobblerEyes(),b=new WobblerEyes(),c=new WobblerEyes();
 const camera=new THREE.PerspectiveCamera(42,1,.05,30);camera.position.z=3;camera.updateMatrixWorld(true);
 for(const w of [a,b,c]){batch.register(w);w.root.visible=true;}
 a.root.position.set(-.35,0,0);b.root.position.set(.35,0,0);c.root.position.set(25,0,0);
 a.root.rotateZ(.36);b.root.scale.setScalar(.78);
 for(const w of [a,b,c])w.root.updateMatrixWorld(true);
 const matrices=ws=>ws.flatMap(w=>w.eyes.map(e=>e.globe.matrixWorld.elements.map(Math.fround)));
 const captured=()=>Array.from({length:batch.mesh.count},(_,i)=>{const m=new THREE.Matrix4();batch.mesh.getMatrixAt(i,m);return m.elements;});
 batch.sync(camera);assert.equal(batch.mesh.count,4);
 assert.deepEqual(captured(),matrices([a,b]));const v0=batch.mesh.instanceMatrix.version;
 batch.sync(camera);assert.equal(batch.mesh.instanceMatrix.version,v0);
 a.root.visible=false;batch.sync(camera);assert.equal(batch.mesh.count,2);assert.deepEqual(captured(),matrices([b]));
 assert.ok(batch.mesh.instanceMatrix.version>v0);
 for(const w of [a,b,c])for(const e of w.eyes){assert.equal(e.globe.visible,false);assert.equal(e.pupil.visible,true);}
 b.root.visible=false;batch.sync(camera);assert.equal(batch.mesh.visible,false);assert.equal(batch.mesh.count,0);
});
test('batched pupils retain true normals under the nonuniform eyeball scale and moving gaze',()=>{
 const batch=new WobblerPupilBatch(4),a=new WobblerEyes();
 const camera=new THREE.PerspectiveCamera(42,1,.05,30);camera.position.z=3;camera.updateMatrixWorld(true);
 a.root.visible=true;a.root.rotateY(.31);batch.register(a);
 const face={style:personality(18),age:4,x:.87,y:-.74},skin=new THREE.Color(0xe6a28d);
 a.update(face,skin);a.root.updateMatrixWorld(true);batch.sync(camera);
 for(const eye of a.eyes)assert.equal(eye.pupil.visible,false);
 const expected=a.eyes.map(e=>({m:e.pupil.matrixWorld.elements.map(Math.fround),n:new THREE.Matrix3().getNormalMatrix(e.pupil.matrixWorld).elements.map(Math.fround)}));
 const submitted=batch.root.children.flatMap(m=>Array.from({length:m.count},(_,i)=>{
  const matrix=new THREE.Matrix4();m.getMatrixAt(i,matrix);
  const normal=['X','Y','Z'].flatMap(letter=>{const attr=m.geometry.getAttribute('pupilNormal'+letter);return [attr.getX(i),attr.getY(i),attr.getZ(i)];});
  return {m:matrix.elements,n:normal};
 }));
 assert.deepEqual(submitted,expected);
 const versions=batch.root.children.map(m=>m.instanceMatrix.version);
 batch.sync(camera);assert.deepEqual(batch.root.children.map(m=>m.instanceMatrix.version),versions);
 a.root.visible=false;batch.sync(camera);assert.ok(batch.root.children.every(m=>!m.visible&&m.count===0));
 const program={uniforms:{},vertexShader:'#include <defaultnormal_vertex>'};
 batch.root.children[0].material.onBeforeCompile(program);
 assert.ok(program.vertexShader.includes('mat3( pupilNormalX, pupilNormalY, pupilNormalZ ) * transformedNormal'));
});
test('death poses are seeded, predominantly closed or slightly open, and gaze stops',()=>{
 let closed=0,slight=0,half=0,open=0;
 for(let i=0;i<1000;i++){
  const p=personality(Math.imul(i,2654435761)),d=deathEyePose(p),a=(d[0]+d[1])/2;
  assert.deepEqual(d,deathEyePose(p));if(a===0)closed++;else if(a<.33)slight++;else if(a<.70)half++;else open++;
 }
 console.log('DEATH_EYES',JSON.stringify({closed,slight,half,open}));
 assert.ok(closed+slight>780);assert.ok(half>50&&open>5&&open<70);
 const f={style:personality(77),age:3,x:.5,y:.1},before=faceExpression(f);
 beginDeathFace(f);assert.deepEqual(faceExpression(f),before);f.death.age=1;
 const final=faceExpression(f);f.age+=10;f.x=-.8;f.y=-.7;
 assert.deepEqual(faceExpression(f),final);assert.deepEqual(final.open,deathEyePose(f.style));
});
test('heavy stone produces real impact effects on both maps and can cause lethal damage',()=>{
 for(const arena of ['grid','timber']){
  const l=new RagdollLab();try{
   l.reset('standing',42,true,arena);const rock=l.spawnProp('block',v(0,4,1));assert.ok(Math.abs(rock.body.mass()-250)<.001);
   let slams=0;for(let i=0;i<180;i++){l.step();l.resolveDestruction();slams+=l.destruction.drainEffects().filter(e=>e.kind==='slam').length;}
   assert.ok(slams>0,arena+' stone slam');
  }finally{l.dispose();}
 }
 const l=new RagdollLab();try{
  l.reset('standing',42,true);l.addDummyAt(v(0,0,0));l.setGravity(0);const m=new BoxingMatch(l,true),p=l.get('torso').body.translation();
  const rock=l.spawnProp('block',v(p.x,p.y,p.z-2.5));rock.body.setLinvel(v(0,0,8),true);
  for(let i=0;i<45;i++){m.manualStep();m.capturePhysics();l.step();m.afterStep();}
  console.log('STONE_IMPACT',m.health[0]);assert.equal(m.health[0],0);
  assert.ok(l.faces.get(0).death);
 }finally{l.dispose();}
});

test('one pupil draw can change an individual aperture without altering poses or other aperture values',()=>{
 const batch=new WobblerPupilBatch(4),a=new WobblerEyes(),b=new WobblerEyes(),camera=new THREE.PerspectiveCamera(42,1,.05,30);
 camera.position.z=3;camera.updateMatrixWorld(true);
 a.root.visible=b.root.visible=true;b.root.position.x=.38;batch.register(a);batch.register(b);
 const face={style:personality(18),age:4,x:.0,y:.0},other={style:personality(77),age:4,x:.0,y:.0},skin=new THREE.Color(0xe6a28d);
 a.update(face,skin);b.update(other,skin);a.root.updateMatrixWorld(true);b.root.updateMatrixWorld(true);batch.sync(camera);
 const [m]=batch.root.children,attr=m.geometry.getAttribute('pupilAperture');
 assert.equal(batch.root.children.length,1);assert.equal(m.count,4);
 const original=Array.from(attr.array.slice(0,4)),matrixVersion=m.instanceMatrix.version,apertureVersion=attr.version;
 assert.deepEqual(original,[...a.eyes,...b.eyes].map(e=>Math.fround(e.pupil.geometry.parameters.thetaLength)));
 assert.ok(new Set(original).size>1);
 face.style={...face.style,pupils:[.7,face.style.pupils[1]]};a.update(face,skin);a.root.updateMatrixWorld(true);batch.sync(camera);
 assert.equal(m.instanceMatrix.version,matrixVersion);assert.ok(attr.version>apertureVersion);
 assert.equal(attr.getX(0),Math.fround(.445*.7));assert.deepEqual(Array.from(attr.array.slice(1,4)),original.slice(1));
 const program={uniforms:{},vertexShader:'#include <beginnormal_vertex>\n#include <begin_vertex>'};
 m.material.onBeforeCompile(program);
 const image=program.uniforms.pupilPatchTable.value.image,src=a.eyes[0].pupil.geometry;
 const shapeRow=Math.round(src.parameters.thetaLength*20/.445)*2;
 assert.equal(image.width,src.getAttribute('position').count);
 for(const [offset,key] of ['position','normal'].entries()){
  const verts=src.getAttribute(key);
  for(let i=0;i<verts.count;i++){
   const j=((shapeRow+offset)*image.width+i)*4;
   assert.deepEqual(Array.from(image.data.slice(j,j+3)),[verts.getX(i),verts.getY(i),verts.getZ(i)]);
  }
 }
});
