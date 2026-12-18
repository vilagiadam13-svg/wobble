import * as THREE from 'three';
import {markActiveInstances} from './active-instance-upload.ts';
import type {FleshHit} from './flesh-impact.ts';
import type {BloodLevel} from './sandbox-config.ts';

export const BLOOD_AIR_CAP=48;
const colors=[0x9e252b,0x78191f,0xbb3539,0x6e1921];
const clamp=(x:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,x));
type Particle={life:number;age:number;size:number;seed:number;p:THREE.Vector3;velocity:THREE.Vector3;color:THREE.Color};
type CombatFrame=readonly {flesh?:FleshHit}[];

// Visual only: one bounded, lazy batch. No rigid bodies, decals, shadows,
// emitters attached to actors, or further consequences for combat.
export class BloodImpactFX{
 readonly mesh:THREE.InstancedMesh;
 private readonly slots:Particle[]=[];
 private readonly object=new THREE.Object3D();
 private readonly normal=new THREE.Vector3();
 private readonly tangent=new THREE.Vector3();
 private readonly bitangent=new THREE.Vector3();
 private readonly up=new THREE.Vector3(0,1,0);
 private readonly right=new THREE.Vector3(1,0,0);
 private recent=new WeakMap<FleshHit['part'],number>();
 private cursor=0;private live=0;private previousTick=-1;private seed=245711;
 get active(){return this.live;}
 constructor(){
  const geometry=new THREE.IcosahedronGeometry(1,0);
  const material=new THREE.MeshBasicMaterial({color:0xffffff});
  const m=new THREE.InstancedMesh(geometry,material,BLOOD_AIR_CAP);
  m.name='blood-contact-particles';m.count=0;m.visible=false;
  m.frustumCulled=false;m.castShadow=false;m.receiveShadow=false;
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  m.setColorAt(0,new THREE.Color(colors[0]));
  m.instanceColor!.setUsage(THREE.DynamicDrawUsage);this.mesh=m;
 }
 private rand(){this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0;return this.seed/4294967296;}
 clear(){
  this.seed=245711;this.previousTick=-1;this.cursor=0;this.live=0;this.recent=new WeakMap();
  for(const p of this.slots)p.age=p.life;
  this.mesh.count=0;this.mesh.visible=false;
 }
 emitFrame(tick:number,hits:CombatFrame,detail:BloodLevel,reducedMotion=false){
  if(detail==='off'||tick===this.previousTick)return;
  this.previousTick=tick;
  let budget=reducedMotion?8:detail==='standard'?21:12,changed=false;
  for(const entry of hits){
   const h=entry.flesh;if(!h||budget<=0)continue;
   const last=this.recent.get(h.part);if(last!==undefined&&tick>=last&&tick-last<7)continue;
   this.recent.set(h.part,tick);
   const count=Math.min(budget,reducedMotion?2:detail==='standard'?(h.damage>=20?8:5):(h.damage>=20?5:3));
   budget-=count;this.emit(h,count,reducedMotion);changed=true;
  }
  if(changed)this.upload();
 }
 private emit(h:FleshHit,n:number,reducedMotion:boolean){
  this.normal.set(h.outward.x,h.outward.y,h.outward.z).normalize();
  this.tangent.crossVectors(this.normal,Math.abs(this.normal.y)<.8?this.up:this.right).normalize();
  this.bitangent.crossVectors(this.normal,this.tangent);
  const power=clamp(h.damage/27,.18,1);
  for(let i=0;i<n;i++){
   let p=this.slots[this.cursor];if(!p){p={life:0,age:1,size:0,seed:0,p:new THREE.Vector3(),velocity:new THREE.Vector3(),color:new THREE.Color()};this.slots[this.cursor]=p;}
   this.cursor=(this.cursor+1)%BLOOD_AIR_CAP;if(p.age>=p.life)this.live++;
   const angle=this.rand()*Math.PI*2,side=.14+this.rand()*.52,rate=(reducedMotion?.63:1)*(.64+power*.78+this.rand()*.55);
   p.age=0;p.life=(reducedMotion?.17:.23)+this.rand()*.11;p.seed=this.rand()*5;
   p.size=(.027+this.rand()*.018)*(1+.18*power);
   p.p.set(h.point.x,h.point.y,h.point.z).addScaledVector(this.normal,.028+this.rand()*.025);
   p.velocity.copy(this.normal).addScaledVector(this.tangent,Math.cos(angle)*side).addScaledVector(this.bitangent,Math.sin(angle)*side).multiplyScalar(rate);
   p.velocity.y+=reducedMotion?.07:.23;
   p.color.setHex(colors[Math.floor(this.rand()*colors.length)]);
  }
 }
 advance(dt:number){
  if(!this.live||!Number.isFinite(dt)||dt<=0)return;const d=Math.min(dt,.05);
  for(const p of this.slots){
   if(p.age>=p.life)continue;
   p.age+=d;if(p.age>=p.life){this.live--;continue;}
   p.velocity.y-=d*4.4;p.p.addScaledVector(p.velocity,d);
  }
  this.upload();
 }
 private upload(){
  const m=this.mesh,tmp=this.object;let count=0;
  for(const p of this.slots){
   if(p.age>=p.life)continue;
   const life=p.age/p.life,scale=p.size*Math.min(1,(1-life)*3.2);
   tmp.position.copy(p.p);tmp.rotation.set(p.seed+p.age*4,p.seed*.2,p.seed-p.age*5);
   tmp.scale.set(scale,scale*1.52,scale*.91);tmp.updateMatrix();
   m.setMatrixAt(count,tmp.matrix);m.setColorAt(count,p.color);count++;
  }
  m.count=count;m.visible=count>0;
  if(count){markActiveInstances(m.instanceMatrix,count);markActiveInstances(m.instanceColor!,count);}
 }
}
