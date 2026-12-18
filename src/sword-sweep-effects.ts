import * as THREE from 'three';
import type {Pose} from './ragdoll.ts';

const CAPACITY=20,VERTICES=CAPACITY*6,AGE=.077;
const ROOT=.58,TIP=.955,MIN=.060,MAX=.43;
type Strip={age:number;a:THREE.Vector3;b:THREE.Vector3;c:THREE.Vector3;d:THREE.Vector3};
const newStrip=():Strip=>({age:AGE,a:new THREE.Vector3(),b:new THREE.Vector3(),c:new THREE.Vector3(),d:new THREE.Vector3()});
const finite=(p:Pose)=>Number.isFinite(p.p.x)&&Number.isFinite(p.p.y)&&Number.isFinite(p.p.z)&&
 Number.isFinite(p.q.x)&&Number.isFinite(p.q.y)&&Number.isFinite(p.q.z)&&Number.isFinite(p.q.w);

// A small outline of the outer blade's last solved sweep. No guessed
// trajectory or damage volumes: the endpoints are real poses on both
// sides of a single fixed tick. An edge hit is not needed to see the swing.
export class SwordSweepEffects{
 readonly mesh:THREE.Mesh;
 private readonly slots=Array.from({length:CAPACITY},newStrip);
 private readonly pos=new THREE.BufferAttribute(new Float32Array(VERTICES*3),3).setUsage(THREE.DynamicDrawUsage);
 private readonly color=new THREE.BufferAttribute(new Float32Array(VERTICES*4),4).setUsage(THREE.DynamicDrawUsage);
 private readonly sample=newStrip();
 private readonly x=new THREE.Vector3();private readonly y=new THREE.Vector3();
 constructor(){
  const g=new THREE.BufferGeometry();g.setAttribute('position',this.pos);g.setAttribute('color',this.color);
  const m=new THREE.MeshBasicMaterial({side:THREE.DoubleSide,forceSinglePass:true,vertexColors:true,transparent:true,depthWrite:false,toneMapped:false});
  this.mesh=new THREE.Mesh(g,m);this.mesh.name='solved-sword-sweeps';this.mesh.frustumCulled=false;this.mesh.renderOrder=9;this.hide();
 }
 get activeCount(){return this.slots.reduce((n,s)=>n+Number(s.age<AGE),0);}
 emit(previous:Pose,current:Pose){
  if(!finite(previous)||!finite(current))return false;
  const {a,b,c,d}=this.sample;
  a.set(0,ROOT,0).applyQuaternion(previous.q).add(previous.p);
  b.set(0,TIP,0).applyQuaternion(previous.q).add(previous.p);
  c.set(0,ROOT,0).applyQuaternion(current.q).add(current.p);
  d.set(0,TIP,0).applyQuaternion(current.q).add(current.p);
  const travel=b.distanceToSquared(d);
  // Reject rest, improbable pose changes and an almost straight end-on
  // thrust: those would make degenerate or misleading broad ribbons.
  if(travel<MIN*MIN||travel>MAX*MAX||a.distanceToSquared(c)>MAX*MAX||
     this.x.subVectors(b,a).cross(this.y.subVectors(d,b)).lengthSq()<.004**2)return false;
  const slot=this.slots.find(s=>s.age>=AGE)??this.slots.reduce((a,b)=>a.age>b.age?a:b);
  slot.age=0;slot.a.copy(a);slot.b.copy(b);slot.c.copy(c);slot.d.copy(d);return true;
 }
 private hide(){this.mesh.visible=false;this.mesh.geometry.setDrawRange(0,0);}
 clear(){for(const s of this.slots)s.age=AGE;this.hide();}
 sync(dt:number){
  if(!this.activeCount)return;
  let index=0;
  const write=(p:THREE.Vector3,alpha:number)=>{this.pos.setXYZ(index,p.x,p.y,p.z);this.color.setXYZW(index++,1,.89,.71,alpha);};
  for(const s of this.slots){
   if(s.age>=AGE)continue;
   s.age+=Number.isFinite(dt)?Math.max(0,dt):0;if(s.age>=AGE)continue;
   const f=(1-s.age/AGE)**1.4;
   write(s.a,f*.03);write(s.b,f*.11);write(s.d,f*.49);
   write(s.a,f*.03);write(s.d,f*.49);write(s.c,f*.17);
  }
  if(!index){this.hide();return;}
  this.mesh.visible=true;this.mesh.geometry.setDrawRange(0,index);
  for(const attr of [this.pos,this.color]){attr.clearUpdateRanges();attr.addUpdateRange(0,index*attr.itemSize);attr.needsUpdate=true;}
 }
}
