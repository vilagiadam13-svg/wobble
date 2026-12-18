import * as THREE from 'three';
import type {V} from './ragdoll.ts';

const CAPACITY=5,RAYS=6,VERTICES=CAPACITY*RAYS*3,LIFE=.19;
type Flash={age:number;point:THREE.Vector3;normal:THREE.Vector3;right:THREE.Vector3;up:THREE.Vector3};
const slot=():Flash=>({age:LIFE,point:new THREE.Vector3(),normal:new THREE.Vector3(),right:new THREE.Vector3(),up:new THREE.Vector3()});
const finite=(v:V)=>Number.isFinite(v.x)&&Number.isFinite(v.y)&&Number.isFinite(v.z);

// Small hammered-gold shards distinguish the instant a shield actually
// parries from the longer-lived gold enchantment on the sword.
export class KnightParryEffects{
 readonly mesh:THREE.Mesh;
 private readonly slots=Array.from({length:CAPACITY},slot);
 private readonly positions=new THREE.BufferAttribute(new Float32Array(VERTICES*3),3).setUsage(THREE.DynamicDrawUsage);
 private readonly colors=new THREE.BufferAttribute(new Float32Array(VERTICES*4),4).setUsage(THREE.DynamicDrawUsage);
 private readonly worldUp=new THREE.Vector3(0,1,0);
 private readonly worldRight=new THREE.Vector3(1,0,0);
 constructor(){
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',this.positions);geometry.setAttribute('color',this.colors);
  this.mesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({side:THREE.DoubleSide,forceSinglePass:true,vertexColors:true,transparent:true,depthWrite:false,toneMapped:false}));
  this.mesh.name='knight-parry-shards';this.mesh.frustumCulled=false;this.mesh.renderOrder=10;this.hide();
 }
 get activeCount(){return this.slots.reduce((n,f)=>n+Number(f.age<LIFE),0);}
 emit(point:V,normal:V){
  if(!finite(point)||!finite(normal))return false;
  const f=this.slots.find(f=>f.age>=LIFE)??this.slots.reduce((a,b)=>a.age>b.age?a:b);
  f.age=0;f.normal.copy(normal);
  if(f.normal.lengthSq()<1e-8)f.normal.set(0,1,0);else f.normal.normalize();
  f.point.copy(point).addScaledVector(f.normal,.12);
  f.right.crossVectors(f.normal,Math.abs(f.normal.y)<.8?this.worldUp:this.worldRight).normalize();
  f.up.crossVectors(f.normal,f.right);return true;
 }
 private hide(){this.mesh.visible=false;this.mesh.geometry.setDrawRange(0,0);}
 clear(){for(const f of this.slots)f.age=LIFE;this.hide();}
 sync(dt:number){
  if(!this.activeCount)return;
  let index=0;
  for(const f of this.slots){
   if(f.age>=LIFE)continue;
   f.age+=Number.isFinite(dt)?Math.max(0,dt):0;if(f.age>=LIFE)continue;
   const t=f.age/LIFE,alpha=(1-t)*(1-t),reach=.14+t*.37,width=.038*(1-.65*t);
   const p=f.point,n=f.normal;
   for(let j=0;j<RAYS;j++){
    const a=.23+j*Math.PI*2/RAYS,c=Math.cos(a),s=Math.sin(a),length=(j%3===0?.34:.24)*(1-.45*t);
    const x=f.right.x*c+f.up.x*s,y=f.right.y*c+f.up.y*s,z=f.right.z*c+f.up.z*s;
    const dx=(-f.right.x*s+f.up.x*c)*width,dy=(-f.right.y*s+f.up.y*c)*width,dz=(-f.right.z*s+f.up.z*c)*width;
    const bx=p.x+x*reach+n.x*t*.14,by=p.y+y*reach+n.y*t*.14,bz=p.z+z*reach+n.z*t*.14;
    this.positions.setXYZ(index,bx-dx,by-dy,bz-dz);this.colors.setXYZW(index++,1,.88,.62,alpha);
    this.positions.setXYZ(index,bx+dx,by+dy,bz+dz);this.colors.setXYZW(index++,1,.74,.36,alpha);
    this.positions.setXYZ(index,bx+x*length,by+y*length,bz+z*length);this.colors.setXYZW(index++,1,.49,.15,alpha*.65);
   }
  }
  if(!index){this.hide();return;}
  this.mesh.visible=true;this.mesh.geometry.setDrawRange(0,index);
  for(const attr of [this.positions,this.colors]){attr.clearUpdateRanges();attr.addUpdateRange(0,index*attr.itemSize);attr.needsUpdate=true;}
 }
}
