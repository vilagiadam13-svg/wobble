import * as THREE from 'three';
import {markActiveInstances} from './active-instance-upload.ts';
import type {FleshHit} from './flesh-impact.ts';
import type {BloodLevel} from './sandbox-config.ts';

export const BLOOD_AIR_CAP=48;
const cuts=[0x9e252b,0x78191f,0xaf3035,0x6e1921];
const muted=[0x81232b,0x711f28,0x8d2830,0x69232a];
const style={
 blade:{light:5,heavy:8,lowLight:3,lowHeavy:5,size:1.16,speed:1.05,spread:.75,stretch:1.84,life:1.00,tint:cuts},
 arrow:{light:3,heavy:5,lowLight:2,lowHeavy:3,size:.99,speed:.96,spread:.35,stretch:1.61,life:.84,tint:cuts},
 blunt:{light:2,heavy:4,lowLight:1,lowHeavy:2,size:.76,speed:.63,spread:.64,stretch:1.20,life:.73,tint:muted},
 slam:{light:5,heavy:9,lowLight:3,lowHeavy:6,size:1.22,speed:1.18,spread:1.15,stretch:1.24,life:1.22,tint:cuts},
} as const;
function score(h:FleshHit){return h.damage+(h.kind==='blade'?8:h.kind==='arrow'?3:h.kind==='slam'?5:0);}
export function impactAccent(h:Pick<FleshHit,'kind'|'damage'>,level:BloodLevel,reducedMotion=false){
 const profile=style[h.kind],heavy=h.damage>=20;
 const count=level==='off'?0:reducedMotion?h.kind==='blunt'?1:2:level==='standard'?(heavy?profile.heavy:profile.light):(heavy?profile.lowHeavy:profile.lowLight);
 return {profile,count};
}
const clamp=(x:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,x));
type Particle={life:number;age:number;size:number;seed:number;stretch:number;p:THREE.Vector3;velocity:THREE.Vector3;color:THREE.Color};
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
 private readonly line=new THREE.Vector3();
 private readonly ranked:FleshHit[]=[];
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
  m.setColorAt(0,new THREE.Color(cuts[0]));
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
  // Busy exchanges should not spend the visual budget on small hits
  // before the one clearly decisive cut. Stable sort preserves contact
  // order on ties; a reusable scratch list has no per-frame array churn.
  const sorted=this.ranked;sorted.length=0;
  for(const entry of hits)if(entry.flesh)sorted.push(entry.flesh);
  if(sorted.length>1)sorted.sort((a,b)=>score(b)-score(a));
  for(const h of sorted){
   if(budget<=0)break;
   const last=this.recent.get(h.part);if(last!==undefined&&tick>=last&&tick-last<7)continue;
   this.recent.set(h.part,tick);
   const accent=impactAccent(h,detail,reducedMotion),count=Math.min(budget,accent.count);
   budget-=count;this.emit(h,count,accent.profile,reducedMotion);changed=true;
  }
  sorted.length=0;
  if(changed)this.upload();
 }
 private emit(h:FleshHit,n:number,profile:(typeof style)[keyof typeof style],reducedMotion:boolean){
  const direction=h.surfaceNormal??h.outward;
  this.normal.set(direction.x,direction.y,direction.z).normalize();
  this.tangent.crossVectors(this.normal,Math.abs(this.normal.y)<.8?this.up:this.right).normalize();
  this.bitangent.crossVectors(this.normal,this.tangent);
  const power=clamp(h.damage/27,.18,1);
  for(let i=0;i<n;i++){
   let p=this.slots[this.cursor];if(!p){p={life:0,age:1,size:0,seed:0,stretch:1,p:new THREE.Vector3(),velocity:new THREE.Vector3(),color:new THREE.Color()};this.slots[this.cursor]=p;}
   this.cursor=(this.cursor+1)%BLOOD_AIR_CAP;if(p.age>=p.life)this.live++;
   const angle=this.rand()*Math.PI*2,side=(.14+this.rand()*.52)*profile.spread,rate=(reducedMotion?.54:1)*profile.speed*(.64+power*.78+this.rand()*.55);
   p.age=0;p.life=((reducedMotion?.15:.23)+this.rand()*.11)*profile.life;p.seed=this.rand()*5;
   p.size=(.026+this.rand()*.017)*(1+.18*power)*profile.size;
   p.stretch=reducedMotion?1.12:profile.stretch;
   p.p.set(h.point.x,h.point.y,h.point.z).addScaledVector(this.normal,.028+this.rand()*.025);
   p.velocity.copy(this.normal).multiplyScalar(h.kind==='slam'?.33:1).addScaledVector(this.tangent,Math.cos(angle)*side).addScaledVector(this.bitangent,Math.sin(angle)*side).multiplyScalar(rate);
   p.velocity.y+=reducedMotion?.07:.23;
   p.color.setHex(profile.tint[Math.floor(this.rand()*profile.tint.length)]);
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
   tmp.position.copy(p.p);
   this.line.copy(p.velocity);
   if(this.line.lengthSq()>1e-5)tmp.quaternion.setFromUnitVectors(this.up,this.line.normalize());
   else tmp.quaternion.identity();
   tmp.rotateY(p.seed);
   tmp.scale.set(scale,scale*p.stretch,scale*.91);tmp.updateMatrix();
   m.setMatrixAt(count,tmp.matrix);m.setColorAt(count,p.color);count++;
  }
  m.count=count;m.visible=count>0;
  if(count){markActiveInstances(m.instanceMatrix,count);markActiveInstances(m.instanceColor!,count);}
 }
}
