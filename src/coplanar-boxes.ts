import * as THREE from 'three';
import type {ArenaDecoration} from './arena-layout.ts';

type Face={points:THREE.Vector3[];normal:THREE.Vector3;color:THREE.Color;min:THREE.Vector3;max:THREE.Vector3};
const EPS=1e-6;
function bounds(points:THREE.Vector3[]){const b=new THREE.Box3().setFromPoints(points);return {min:b.min,max:b.max};}
function overlaps(a:Face,b:Face){return a.min.x<=b.max.x+EPS&&a.max.x>=b.min.x-EPS&&a.min.y<=b.max.y+EPS&&a.max.y>=b.min.y-EPS&&a.min.z<=b.max.z+EPS&&a.max.z>=b.min.z-EPS;}
function area(poly:THREE.Vector3[],normal:THREE.Vector3){let sum=0;for(let i=1;i+1<poly.length;i++)sum+=poly[i].clone().sub(poly[0]).cross(poly[i+1].clone().sub(poly[0])).dot(normal);return Math.abs(sum)*.5;}
function split(poly:THREE.Vector3[],a:THREE.Vector3,b:THREE.Vector3,n:THREE.Vector3){
 const edge=b.clone().sub(a),inside:THREE.Vector3[]=[],outside:THREE.Vector3[]=[];
 const dist=(p:THREE.Vector3)=>edge.clone().cross(p.clone().sub(a)).dot(n);
 for(let i=0;i<poly.length;i++){
  const p=poly[i],q=poly[(i+1)%poly.length],d=dist(p),e=dist(q);
  (d>=-EPS?inside:outside).push(p);
  if((d>=-EPS)!==(e>=-EPS)){const x=p.clone().lerp(q,THREE.MathUtils.clamp(d/(d-e),0,1));inside.push(x);outside.push(x);}
 }
 return {inside,outside};
}
function subtract(poly:THREE.Vector3[],clip:Face){
 const result:THREE.Vector3[][]=[];let remaining=poly;
 for(let i=0;i<clip.points.length&&remaining.length>=3;i++){
  const s=split(remaining,clip.points[i],clip.points[(i+1)%clip.points.length],clip.normal);
  if(s.outside.length>=3&&area(s.outside,clip.normal)>EPS*EPS)result.push(s.outside);
  remaining=s.inside;
 }
 return result;
}
// Emit each coplanar surface once. Later decoration wins where two box
// faces overlap; this keeps plank colors, rather than hiding them by
// offsetting meshes or changing physical collision heights.
type FaceFinish=(decor:ArenaDecoration,color:THREE.Color,axis:number,sign:number)=>THREE.Color;
export function coplanarBoxGeometry(decor:readonly ArenaDecoration[],finish?:FaceFinish){
 const groups=new Map<string,Face[]>();
 for(const d of decor){
  if(d.shape!=='box')continue;
  const q=new THREE.Quaternion(d.q.x,d.q.y,d.q.z,d.q.w),p=new THREE.Vector3(d.p.x,d.p.y,d.p.z),size=[d.size.x,d.size.y,d.size.z],color=new THREE.Color(d.color);
  for(let axis=0;axis<3;axis++)for(const sign of [-1,1]){
   const u=(axis+1)%3,w=(axis+2)%3,normal=new THREE.Vector3().setComponent(axis,sign).applyQuaternion(q);
   const points=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>new THREE.Vector3().setComponent(axis,sign*size[axis]/2).setComponent(u,x*size[u]/2).setComponent(w,y*sign*size[w]/2).applyQuaternion(q).add(p));
   const key=[normal.x,normal.y,normal.z,normal.dot(points[0])].map(x=>Math.round(x*1e5)).join('/');
   const f={points,normal,color:finish?finish(d,color,axis,sign):color,...bounds(points)},list=groups.get(key);
   if(list)list.push(f);else groups.set(key,[f]);
  }
 }
 const pos:number[]=[],norm:number[]=[],colors:number[]=[];
 for(const faces of groups.values())for(let i=0;i<faces.length;i++){
  const f=faces[i];let polys=[f.points];
  for(let j=i+1;j<faces.length&&polys.length;j++){
   const clip=faces[j];if(!overlaps(f,clip))continue;
   if(Math.abs(f.normal.dot(clip.points[0])-f.normal.dot(f.points[0]))>EPS)continue;
   polys=polys.flatMap(p=>subtract(p,clip));
  }
  for(const p of polys)for(let k=1;k+1<p.length;k++){
   if(area([p[0],p[k],p[k+1]],f.normal)<=EPS*EPS)continue;
   for(const v of [p[0],p[k],p[k+1]]){pos.push(v.x,v.y,v.z);norm.push(f.normal.x,f.normal.y,f.normal.z);colors.push(f.color.r,f.color.g,f.color.b);}
  }
 }
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(norm,3));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));return g;
}
