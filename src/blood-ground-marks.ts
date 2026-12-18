import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import {markActiveInstances} from './active-instance-upload.ts';
import {arenaHalf} from './arena-layout.ts';
import type {FleshHit} from './flesh-impact.ts';
import type {BloodLevel} from './sandbox-config.ts';
import {v,type RagdollLab,type V} from './ragdoll.ts';
import {WATER_Y} from './timber-terrain.ts';

export const GROUND_BLOOD_CAP=64;
const surfaceGap=.014;
const clamp=(x:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,x));
type Surface={point:V;normal:V;fall:number};
const quietGround=(c:RAPIER.Collider)=>{const body=c.parent();return !c.isSensor()&&(!body||body.isFixed());};
type Mark={trail?:true;age:number;wait:number;life:number;xScale:number;zScale:number;turn:number;point:V;normal:V};
type Frame=readonly {flesh?:FleshHit}[];

export function projectBloodMark(lab:RagdollLab,origin:V):Surface|undefined{
 const half=arenaHalf(lab.arena)-.12;
 if(![origin.x,origin.y,origin.z].every(Number.isFinite)||Math.max(Math.abs(origin.x),Math.abs(origin.z))>half)return;
 if(origin.y<lab.groundHeight(origin.x,origin.z)-.015)return;
 // World terrain and permanent geometry only. Don't paint props, gear
 // or ragdolls as if they were part of the floor.
 const ray=new RAPIER.Ray(origin,v(0,-1,0));
 const hit=lab.world.castRayAndGetNormal(ray,3.8,true,undefined,undefined,undefined,undefined,quietGround);
 if(!hit||hit.normal.y<.53||hit.timeOfImpact<.001)return;
 const y=origin.y-hit.timeOfImpact;
 if(lab.arena==='timber'&&y<=WATER_Y+.016)return;
 return {point:v(origin.x+hit.normal.x*surfaceGap,y+hit.normal.y*surfaceGap,origin.z+hit.normal.z*surfaceGap),
  normal:hit.normal,fall:hit.timeOfImpact};
}


const edgeProbeDirections=[[1,0],[-1,0],[0,1],[0,-1],[Math.SQRT1_2,Math.SQRT1_2],[-Math.SQRT1_2,Math.SQRT1_2],
 [Math.SQRT1_2,-Math.SQRT1_2],[-Math.SQRT1_2,-Math.SQRT1_2]];

// A real decal has a footprint, not just a center point. Use short
// local rays against the anticipated tangent plane; a lower step,
// higher wall, or creek bed must not be used to fake continued support.
export function fitBloodMark(lab:RagdollLab,surface:Surface,radius:number){
 const {point:p,normal:n}=surface;
 const half=arenaHalf(lab.arena)-.04;
 const center=v(p.x-n.x*surfaceGap,p.y-n.y*surfaceGap,p.z-n.z*surfaceGap);
 const ray=new RAPIER.Ray(v(0,0,0),v(0,-1,0));
 for(const scale of [1,.60]){
  let fits=true;
  for(const [x,z] of edgeProbeDirections){
   const dx=x*radius*scale,dz=z*radius*scale;
   const y=center.y-(n.x*dx+n.z*dz)/n.y;
   ray.origin.x=center.x+dx;ray.origin.y=y+.057;ray.origin.z=center.z+dz;
   if(Math.max(Math.abs(ray.origin.x),Math.abs(ray.origin.z))>half){fits=false;break;}
   const hit=lab.world.castRayAndGetNormal(ray,.083,true,undefined,undefined,undefined,undefined,quietGround);
   if(!hit||Math.abs(hit.timeOfImpact-.057)>.023||hit.normal.y<.51
     ||n.x*hit.normal.x+n.y*hit.normal.y+n.z*hit.normal.z<.78
     ||(lab.arena==='timber'&&ray.origin.y-hit.timeOfImpact<=WATER_Y+.016)){fits=false;break;}
  }
  if(fits)return scale;
 }
 return 0;
}

function stampShape(){
 const outline=[[0,.61],[.34,.87],[.90,1],[1.25,.78],[1.70,.69],[2.12,.58],[2.68,.45],[3.42,.51],[3.75,.71],[4.58,.81],[5.01,.60],[5.68,.53]];
 const positions:number[]=[];
 for(let i=0;i<outline.length;i++){
  const [a,r]=outline[i],[b,s]=outline[(i+1)%outline.length];
  positions.push(-.04,.01,0,Math.cos(a)*r,Math.sin(a)*r,0,Math.cos(b)*s,Math.sin(b)*s,0);
 }
 // Two tiny offset islands read as drips instead of a regular star stamp.
 for(const [x,y,wide,high] of [[-.83,.21,.115,.071],[.86,-.34,.085,.064]]){
  positions.push(x-wide,y,0,x-.015,y-high,0,x+wide,y-.012,0,
   x-wide,y,0,x+wide,y-.012,0,x+.02,y+high,0);
 }
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 return g;
}

// One fixed draw for visible marks. CPU marks only exist for accepted
// flesh hits; zero occupancy does not upload buffers or submit geometry.
export class BloodGroundMarks{
 readonly mesh:THREE.InstancedMesh;
 private readonly opacity=new THREE.InstancedBufferAttribute(new Float32Array(GROUND_BLOOD_CAP),1);
 private readonly marks:Mark[]=[];
 private readonly pose=new THREE.Object3D();
 private readonly z=new THREE.Vector3(0,0,1);
 private readonly normal=new THREE.Vector3();
 private readonly spin=new THREE.Quaternion();
 private readonly ringAxis=new THREE.Vector3(0,0,1);
 private priorTick=-1;private recent=new WeakMap<FleshHit['part'],number>();
 get active(){return this.mesh.count;}
 get queued(){return this.marks.length;}
 get trailQueued(){return this.marks.reduce((n,m)=>n+(m.trail?1:0),0);}
 constructor(){
  const g=stampShape();this.opacity.setUsage(THREE.DynamicDrawUsage);g.setAttribute('bloodMarkOpacity',this.opacity);
  const material=new THREE.MeshBasicMaterial({color:0x74242a,transparent:true,opacity:.83,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  material.onBeforeCompile=shader=>{
   shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute float bloodMarkOpacity; varying float vBloodMarkOpacity;')
    .replace('#include <begin_vertex>','#include <begin_vertex>\nvBloodMarkOpacity=bloodMarkOpacity;');
   shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying float vBloodMarkOpacity;')
    .replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.a*=vBloodMarkOpacity;');
  };
  material.customProgramCacheKey=()=> 'wobble-ground-blood-1';
  const m=new THREE.InstancedMesh(g,material,GROUND_BLOOD_CAP);
  m.name='blood-ground-marks';m.count=0;m.visible=false;m.renderOrder=1;m.frustumCulled=false;
  m.castShadow=false;m.receiveShadow=false;m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.mesh=m;
 }
 clear(){this.priorTick=-1;this.recent=new WeakMap();this.marks.length=0;this.mesh.count=0;this.mesh.visible=false;}
 emitFrame(lab:RagdollLab,tick:number,hits:Frame,level:BloodLevel,reducedMotion=false){
  if(level==='off'||tick===this.priorTick)return;
  this.priorTick=tick;
  let budget=reducedMotion?1:level==='standard'?4:2;
  const max=level==='standard'?GROUND_BLOOD_CAP:38;
  if(this.marks.length>max)this.marks.splice(0,this.marks.length-max);
  for(const entry of hits){
   const h=entry.flesh;if(!h||budget<=0)continue;
   const last=this.recent.get(h.part);if(last!==undefined&&tick>=last&&tick-last<7)continue;
   this.recent.set(h.part,tick);
   const count=level==='standard'&&h.damage>=20&&!reducedMotion?2:1;
   for(let i=0;i<count&&budget>0;i++){
    budget--;
    const slam=h.kind==='slam',sign=i===0?1:-1;
    const r=slam?clamp(.10+h.damage*.004,.155,.245):clamp(.056+h.damage*.0042,.08,.20);
    const x=h.point.x+(slam?(i===0?0:.14):h.outward.x*.22+h.outward.z*.10*sign);
    const z=h.point.z+(slam?(i===0?0:-.09):h.outward.z*.22-h.outward.x*.10*sign);
    const at=projectBloodMark(lab,v(x,h.point.y+(slam?.07:.032),z));
    if(!at)continue;
    const fit=fitBloodMark(lab,at,r);if(!fit)continue;
    if(this.marks.length>=max)this.marks.shift();
    this.marks.push({age:0,wait:slam?.025:clamp(Math.sqrt(2*at.fall/9.81),.09,.79),life:level==='standard'?12:8,
     xScale:r*fit*(i===0?1:.62),zScale:r*fit*(i===0?.73:.97),turn:tick*.913+i*2.7,point:at.point,normal:at.normal});
   }
  }
 }
 emitTrail(lab:RagdollLab,point:V,tick:number,restrained:boolean){
  const max=restrained?38:GROUND_BLOOD_CAP;
  // Do not bump a confirmed contact mark to make room for a trail.
  if(this.marks.length>=max)return false;
  const at=projectBloodMark(lab,point);
  if(!at||at.fall>1.68)return false;
  const radius=restrained?.044:.056;
  const fit=fitBloodMark(lab,at,radius);if(!fit)return false;
  this.marks.push({trail:true,age:0,wait:.12,life:restrained?5:6.5,
   xScale:radius*fit,zScale:radius*fit*.72,turn:tick*.913,
   point:at.point,normal:at.normal});
  return true;
 }
 advance(dt:number){
  if(!this.marks.length){if(this.mesh.visible){this.mesh.count=0;this.mesh.visible=false;}return;}
  if(!Number.isFinite(dt)||dt<=0)return;
  let live=0,draw=0;
  for(const m of this.marks){
   m.age+=Math.min(.1,dt);
   const elapsed=m.age-m.wait;
   if(elapsed>=m.life)continue;
   this.marks[live++]=m;if(elapsed<0)continue;
   const pose=this.pose,scale=.82+.18*clamp(elapsed/.18,0,1);
   pose.position.set(m.point.x,m.point.y,m.point.z);
   pose.quaternion.setFromUnitVectors(this.z,this.normal.set(m.normal.x,m.normal.y,m.normal.z)).multiply(this.spin.setFromAxisAngle(this.ringAxis,m.turn));
   pose.scale.set(m.xScale*scale,m.zScale*scale,1);pose.updateMatrix();
   this.mesh.setMatrixAt(draw,pose.matrix);
   this.opacity.setX(draw,clamp((m.life-elapsed)/3.2,0,1)**1.5);
   draw++;
  }
  this.marks.length=live;this.mesh.count=draw;this.mesh.visible=draw>0;
  if(draw){markActiveInstances(this.mesh.instanceMatrix,draw);markActiveInstances(this.opacity,draw);}
 }
}
