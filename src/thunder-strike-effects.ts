import * as THREE from 'three';
import type {V} from './ragdoll.ts';

const CAP=6,RAYS=6,SEGMENTS=3,LIFE=.19,TAU=Math.PI*2;
const VERTICES=CAP*RAYS*SEGMENTS*2;
type Strike={age:number;origin:THREE.Vector3;normal:THREE.Vector3;right:THREE.Vector3;up:THREE.Vector3;phase:number;length:number};
const slot=():Strike=>({age:LIFE,origin:new THREE.Vector3(),normal:new THREE.Vector3(),right:new THREE.Vector3(),up:new THREE.Vector3(),phase:0,length:0});
const finite=(p:V)=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isFinite(p.z);

// All committed charges share one short-lived render batch, without
// lights, rigid bodies, camera shake, or shadow work.
export class ThunderStrikeEffects{
 readonly mesh:THREE.LineSegments;
 private readonly positions=new THREE.BufferAttribute(new Float32Array(VERTICES*3),3).setUsage(THREE.DynamicDrawUsage);
 private readonly colors=new THREE.BufferAttribute(new Float32Array(VERTICES*3),3).setUsage(THREE.DynamicDrawUsage);
 private readonly slots=Array.from({length:CAP},slot);
 private readonly vertical=new THREE.Vector3(0,1,0);
 private readonly horizontal=new THREE.Vector3(1,0,0);
 private serial=0;
 constructor(){
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',this.positions);geometry.setAttribute('color',this.colors);
  const material=new THREE.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.94,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false});
  this.mesh=new THREE.LineSegments(geometry,material);
  this.mesh.name='thunder-strike-arcs';this.mesh.frustumCulled=false;this.mesh.renderOrder=10;
  this.hide();
 }
 get activeCount(){return this.slots.reduce((n,s)=>n+Number(s.age<LIFE),0);}
 emit(point:V,direction:V,power:number){
  if(!finite(point)||!finite(direction)||!Number.isFinite(power))return false;
  const event=this.slots.find(s=>s.age>=LIFE)??this.slots.reduce((a,b)=>a.age>b.age?a:b);
  event.age=0;event.origin.copy(point);
  event.normal.copy(direction);
  if(event.normal.lengthSq()<1e-8)event.normal.set(0,1,0);else event.normal.normalize();
  event.right.crossVectors(event.normal,Math.abs(event.normal.y)<.8?this.vertical:this.horizontal).normalize();
  event.up.crossVectors(event.normal,event.right);
  event.phase=this.serial++*2.39996323;
  event.length=.52+Math.min(1,Math.max(0,power)/34)*.33;
  return true;
 }
 private hide(){this.mesh.visible=false;this.mesh.geometry.setDrawRange(0,0);}
 clear(){for(const s of this.slots)s.age=LIFE;this.serial=0;this.hide();}
 sync(dt:number){
  if(!this.activeCount)return;
  let index=0;
  for(const s of this.slots){
   if(s.age>=LIFE)continue;
   s.age+=Number.isFinite(dt)?Math.max(0,dt):0;if(s.age>=LIFE)continue;
   const t=s.age/LIFE,scale=s.length*(.70+.38*t),fade=(1-t)*(1-t);
   for(let i=0;i<RAYS;i++){
    const a=s.phase+i*TAU/RAYS,side=Math.cos(a),up=Math.sin(a);
    const rx=s.right.x*side+s.up.x*up,ry=s.right.y*side+s.up.y*up,rz=s.right.z*side+s.up.z*up;
    const jag=(i%2===0?1:-1)*scale*.14;
    const bx=s.origin.x+s.normal.x*.11,by=s.origin.y+s.normal.y*.11,bz=s.origin.z+s.normal.z*.11;
    let x=bx,y=by,z=bz;
    for(let j=1;j<=SEGMENTS;j++){
     const u=j/SEGMENTS,radial=scale*u*(i%3===0?.85:1),jump=u*.19+(j===SEGMENTS?0:(j===1?jag:-jag));
     const X=bx+rx*radial+s.normal.x*jump,Y=by+ry*radial+s.normal.y*jump+.07*u,Z=bz+rz*radial+s.normal.z*jump;
     const near=fade*(1-.18*(j-1)),far=fade*(1-.23*j);
     this.positions.setXYZ(index,x,y,z);this.colors.setXYZ(index++,near*.54,near*.89,near);
     this.positions.setXYZ(index,X,Y,Z);this.colors.setXYZ(index++,far*.08,far*.66,far);
     x=X;y=Y;z=Z;
    }
   }
  }
  if(!index){this.hide();return;}
  this.mesh.visible=true;this.mesh.geometry.setDrawRange(0,index);
  for(const attr of [this.positions,this.colors]){attr.clearUpdateRanges();attr.addUpdateRange(0,index*3);attr.needsUpdate=true;}
 }
}
