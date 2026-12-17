import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RagdollLab,v} from '../../src/ragdoll.ts';
import {ActiveRagdollController} from '../../src/active-ragdoll.ts';
import {FIXED_DT} from '../../src/clock.ts';
import {createKnight,RIG} from './knight-geometry.mjs';

async function boot(){
await RAPIER.init();
const host=document.querySelector('#viewport'),scene=new THREE.Scene();
scene.background=new THREE.Color(0xdce5de);
const renderer=new THREE.WebGLRenderer({antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;host.append(renderer.domElement);
scene.add(new THREE.HemisphereLight(0xfff8eb,0x82968e,2.1));
for(const [color,intensity,p] of [[0xffefd7,3,[-3,5,4]],[0xd0e6ff,1.6,[4,3,-3]]]){const light=new THREE.DirectionalLight(color,intensity);light.position.set(...p);scene.add(light);}
const ground=new THREE.Mesh(new THREE.PlaneGeometry(24,24),new THREE.MeshStandardMaterial({color:0xc9d5cb,roughness:1}));ground.rotation.x=-Math.PI/2;ground.position.y=-.012;scene.add(ground);
const grid=new THREE.GridHelper(24,24,0x8c9f94,0xb7c5b9);grid.position.y=.001;scene.add(grid);
const camera=new THREE.PerspectiveCamera(36,1,.05,60);camera.position.set(4,3,6);
const controls=new OrbitControls(camera,renderer.domElement);controls.target.set(0,1.15,0);controls.enablePan=false;controls.minDistance=2;controls.maxDistance=14;controls.update();
const lab=new RagdollLab(),root=new THREE.Group(),mounts=new Map(),meshes=new Map();
scene.add(root);
const data=createKnight('blue'),nominal=new Map(RIG.map(([name,,,size])=>[name,size]));
const swordBind=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),-1.35).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),.62)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),1));
const shieldBind=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,-1,0),new THREE.Vector3(.84,-.15,.52).normalize()).invert().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),-.08));
for(const [name] of RIG){const g=new THREE.Group();g.name='mount:'+name;mounts.set(name,g);root.add(g);}
for(const piece of data.pieces){
 const positions=[],colors=[];piece.faces.forEach((face,i)=>{const c=new THREE.Color(piece.colors[i]);for(const idx of face){positions.push(...piece.vertices[idx]);colors.push(c.r,c.g,c.b);}});
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.computeVertexNormals();
 const metal=piece.kind==='armor'||piece.kind==='weapon',m=new THREE.Mesh(g,new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:metal?.67:.86,metalness:metal?.13:0,flatShading:true}));
 m.name=piece.id;mounts.get(piece.part).add(m);meshes.set(piece.id,m);
 if(piece.id==='footman-sword')m.quaternion.copy(swordBind);if(piece.id==='heraldic-shield')m.quaternion.copy(shieldBind);
}
let actor,reference,controlLab=null,goal=null,armed=true,armored=true,paused=false,manual=false,previous=null,acc=0,mode='idle',lastCenter=new THREE.Vector3(),follow=true;
function reset(pose='standing'){
 lab.reset(pose,42,false,'grid');
 actor=new ActiveRagdollController(lab,0);if(controlLab){controlLab.reset(pose,42,false,'grid');reference=new ActiveRagdollController(controlLab,0);}goal=null;mode=pose==='side'?'recover':'idle';acc=0;previous=null;
 sync(false);lastCenter.copy(mounts.get('pelvis').position);camera.position.set(lastCenter.x+4,3,lastCenter.z+6);controls.target.set(lastCenter.x,1.15,lastCenter.z);controls.update();
}
function sync(track=true){
 for(const [name,g] of mounts){
  const part=lab.get(name,0),p=part.body.translation(),q=part.body.rotation(),s=part.def.size,n=nominal.get(name);
  g.position.set(p.x,p.y,p.z);g.quaternion.set(q.x,q.y,q.z,q.w);g.scale.set(s.x/n[0],s.y/n[1],s.z/n[2]);
 }
 for(const p of data.pieces)meshes.get(p.id).visible=p.kind==='body'||(p.kind==='weapon'?armed:armored);
 root.updateMatrixWorld(true);
 const c=mounts.get('pelvis').position;
 if(track&&follow){const delta=new THREE.Vector3(c.x-lastCenter.x,0,c.z-lastCenter.z);camera.position.add(delta);controls.target.add(delta);}
 lastCenter.copy(c);
}
function command(action){
 if(action==='stand'){reset();return;}
 if(action==='recover'){reset('side');return;}
 if(action==='walk'||action==='turn'){
  const p=lab.get('pelvis',0).body.translation();goal=action==='walk'?v(p.x,0,Math.min(8,p.z+5)):v(Math.min(8,p.x+4),0,p.z-2);mode=action;
 }else if(action==='fall'){
  // Fixture disturbance is applied identically to both actual rigs. No
  // armor bodies, collision changes or animated teleport are introduced.
  for(const world of [lab,controlLab].filter(Boolean))for(const part of world.units[0].values()){const vel=part.body.linvel();part.body.setLinvel(v(vel.x+3.1,vel.y,vel.z+.65),true);}
  goal=null;mode='fall';
 }else if(action==='idle'){goal=null;mode='idle';}
}
function step(n=1){for(let i=0;i<n;i++){actor.step({goal,idle:true});lab.step();if(controlLab){reference.step({goal,idle:true});controlLab.step();}}sync();}
function state(){
 let positionError=0,rotationError=0,attachmentError=0,finite=true,bodies=0,colliders=0,refBodies=0,refColliders=0;
 for(const [name,g] of mounts){
  const p=lab.get(name,0).body.translation(),q=lab.get(name,0).body.rotation(),a=controlLab?.get(name,0).body.translation()??p,b=controlLab?.get(name,0).body.rotation()??q;
  positionError=Math.max(positionError,Math.hypot(p.x-a.x,p.y-a.y,p.z-a.z));rotationError=Math.max(rotationError,1-Math.min(1,Math.abs(q.x*b.x+q.y*b.y+q.z*b.z+q.w*b.w)));
  attachmentError=Math.max(attachmentError,g.position.distanceTo(new THREE.Vector3(p.x,p.y,p.z)),g.quaternion.angleTo(new THREE.Quaternion(q.x,q.y,q.z,q.w).normalize()));
  finite=finite&&g.matrixWorld.elements.every(Number.isFinite);
 }
 lab.world.forEachRigidBody(()=>bodies++);lab.world.forEachCollider(()=>colliders++);controlLab?.world.forEachRigidBody(()=>refBodies++);controlLab?.world.forEachCollider(()=>refColliders++);
 const pelvis=lab.get('pelvis',0).body.translation(),visible=data.pieces.filter(p=>meshes.get(p.id).visible);
 return {tick:lab.simulationTick,mode,state:actor.state,pelvis:{...pelvis},finite,positionError,rotationError,attachmentError,bodies,colliders,refBodies,refColliders,joints:lab.joints.length,refJoints:controlLab?.joints.length??null,repairs:lab.integrityRepairs,refRepairs:controlLab?.integrityRepairs??null,referenceActive:!!controlLab,triangles:visible.reduce((n,p)=>n+p.faces.length,0),drawMeshes:visible.length,armorPieces:visible.filter(p=>p.kind==='armor').length,swordBindError:meshes.get('footman-sword').quaternion.angleTo(swordBind),shieldBindError:meshes.get('heraldic-shield').quaternion.angleTo(shieldBind)};
}
function size(){const w=host.clientWidth,h=host.clientHeight;renderer.setSize(Math.max(1,w),Math.max(1,h),false);camera.aspect=w/Math.max(1,h);camera.updateProjectionMatrix();}
new ResizeObserver(size).observe(host);
for(const id of ['stand','walk','turn','fall','recover','idle'])document.getElementById(id).onclick=()=>command(id);
document.getElementById('pause').onclick=e=>{paused=!paused;e.currentTarget.textContent=paused?'Resume':'Pause';};
document.getElementById('armor').onchange=e=>{armored=e.target.checked;sync(false);};document.getElementById('weapons').onchange=e=>{armed=e.target.checked;sync(false);};
document.getElementById('follow').onchange=e=>{follow=e.target.checked;};
function render(){controls.update();renderer.render(scene,camera);const p=lab.get('pelvis',0).body.translation();document.getElementById('status').textContent=actor.label+' · tick '+lab.simulationTick+' · height '+p.y.toFixed(2)+' m';}
function frame(now){if(previous===null)previous=now;const elapsed=Math.min(.067,(now-previous)/1000);previous=now;
 if(!manual&&!paused){acc+=elapsed;let n=0;while(acc>=FIXED_DT&&n<8){acc-=FIXED_DT;n++;}if(n)step(n);}render();requestAnimationFrame(frame);
}
reset();size();render();window.__knightMotion={state,command,manual(on){manual=on;acc=0;if(on&&!controlLab){controlLab=new RagdollLab();reset();}else if(!on&&controlLab){controlLab.dispose();controlLab=null;reference=null;}},step(n){step(n);render();},cameraView(name){const c=mounts.get('pelvis').position;camera.position.set(c.x+(name==='side'?6:4),3,c.z+(name==='side'?0:6));controls.target.set(c.x,1.15,c.z);controls.update();render();}};requestAnimationFrame(frame);

}
boot().catch(error=>{document.getElementById('status').textContent='Physics initialization failed: '+error.message;console.error(error);});
