import * as THREE from 'three';
import {faceExpression,type Face} from './personality.ts';
const white=new THREE.MeshStandardMaterial({color:0xfff5dc,roughness:.8});
const dark=new THREE.MeshStandardMaterial({color:0x343b3c,roughness:.75});
const globe=new THREE.SphereGeometry(1,24,16);
const STEPS=32;
// Shared curved shell segments. The aperture changes, not the eyeball shape.
// The pupil is a spherical surface patch, so it cannot poke through a lid.
const lids=new Map<number,[THREE.BufferGeometry,THREE.BufferGeometry]>();
export function lidGeometry(open:number){
 const index=Math.max(0,Math.min(STEPS,Math.round(open*STEPS)));
 let pair=lids.get(index);if(pair)return pair;
 const t=index/STEPS,upper=Math.acos(-.15+1.15*t),lower=Math.acos(-.15-.85*t);
 pair=[new THREE.SphereGeometry(1.075,24,12,0,Math.PI*2,0,upper),new THREE.SphereGeometry(1.075,24,12,0,Math.PI*2,lower,Math.PI-lower)];
 lids.set(index,pair);return pair;
}
const pupils=new Map<number,THREE.BufferGeometry>();
function pupilGeometry(size:number){
 const index=Math.round(size*20);let g=pupils.get(index);if(!g){g=new THREE.SphereGeometry(1.025,20,8,0,Math.PI*2,0,.445*index/20);g.rotateX(Math.PI/2);pupils.set(index,g);}return g;
}
type Eye={root:THREE.Group;globe:THREE.Mesh;pupil:THREE.Mesh;upper:THREE.Mesh;lower:THREE.Mesh};
export class WobblerEyes{
 readonly root=new THREE.Group();
 readonly eyes:Eye[]=[];
 private upperMaterial=new THREE.MeshStandardMaterial({roughness:.72});
 private lowerMaterial=new THREE.MeshStandardMaterial({roughness:.72});
 private gaze=new THREE.Vector3();private forward=new THREE.Vector3(0,0,1);
 constructor(){
  for(const x of [-.098,.098]){
   const root=new THREE.Group();root.position.set(x,.045,.222);
   const eye=new THREE.Group();eye.scale.set(.078,.093,.041);root.add(eye);
   const eyeball=new THREE.Mesh(globe,white),pupil=new THREE.Mesh(pupilGeometry(1),dark);
   const [u,l]=lidGeometry(1),upper=new THREE.Mesh(u,this.upperMaterial),lower=new THREE.Mesh(l,this.lowerMaterial);
   upper.visible=lower.visible=false;eye.add(eyeball,pupil,upper,lower);this.root.add(root);
   this.eyes.push({root,globe:eyeball,pupil,upper,lower});
  }this.root.visible=false;
 }
 update(face:Face,skin:THREE.Color){
  this.upperMaterial.color.copy(skin);this.lowerMaterial.color.copy(skin).multiplyScalar(.95);
  const expression=faceExpression(face),look=expression.look;
  this.gaze.set(look.x*.43,look.y*.34,1).normalize();
  for(let k=0;k<2;k++){
   const e=this.eyes[k],size=face.style.eyes[k],open=expression.open[k];
   e.root.scale.setScalar(size);
   e.pupil.geometry=pupilGeometry(face.style.pupils[k]);e.pupil.quaternion.setFromUnitVectors(this.forward,this.gaze);
   const [upper,lower]=lidGeometry(open);e.upper.geometry=upper;e.lower.geometry=lower;
   e.upper.visible=e.lower.visible=open<.985;
  }
 }
}
