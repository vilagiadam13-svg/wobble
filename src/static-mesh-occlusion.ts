import * as THREE from 'three';

type Group={bounds:THREE.Box3;triangles:number[]};

// A handful of small triangle groups for the immutable terrain and fort
// render meshes. Every triangle belongs to one conservative box; using
// the rendered geometry keeps real gaps pickable and avoids invisible
// collider padding. Nothing is added to the scene or physics world.
export class StaticMeshOcclusion{
 private readonly groups:Group[]=[];
 private readonly localRay=new THREE.Ray();
 private readonly matrix=new THREE.Matrix4();
 private readonly end=new THREE.Vector3();
 private readonly point=new THREE.Vector3();
 private readonly a=new THREE.Vector3();private readonly b=new THREE.Vector3();private readonly c=new THREE.Vector3();
 private readonly pos:THREE.BufferAttribute|THREE.InterleavedBufferAttribute;
 private readonly index:THREE.BufferAttribute|null;
 private readonly side:THREE.Side;
 private readonly mesh:THREE.Mesh<THREE.BufferGeometry,THREE.Material>;
 constructor(mesh:THREE.Mesh<THREE.BufferGeometry,THREE.Material>,cell=4){
  this.mesh=mesh;
  const g=mesh.geometry,groups=new Map<string,Group>();
  this.pos=g.getAttribute('position');this.index=g.index;this.side=mesh.material.side;
  const n=this.index?.count??this.pos.count;
  for(let i=0;i+2<n;i+=3){
   this.triangle(i);const {a,b,c}=this;
   const key=Math.floor((a.x+b.x+c.x)/(3*cell))+','+Math.floor((a.z+b.z+c.z)/(3*cell));
   let group=groups.get(key);
   if(!group){group={bounds:new THREE.Box3(),triangles:[]};groups.set(key,group);}
   group.bounds.expandByPoint(a).expandByPoint(b).expandByPoint(c);group.triangles.push(i);
  }
  this.groups=[...groups.values()];
 }
 private triangle(i:number){
  const p=this.pos,idx=this.index;
  this.a.fromBufferAttribute(p,idx?idx.getX(i):i);
  this.b.fromBufferAttribute(p,idx?idx.getX(i+1):i+1);
  this.c.fromBufferAttribute(p,idx?idx.getX(i+2):i+2);
 }
 before(ray:THREE.Ray,maxDistance:number){
  if(!this.mesh.visible||!Number.isFinite(maxDistance)||maxDistance<=0)return false;
  const local=this.localRay,m=this.matrix.copy(this.mesh.matrixWorld).invert(),end=ray.at(maxDistance,this.end).applyMatrix4(m);
  local.origin.copy(ray.origin).applyMatrix4(m);
  local.direction.subVectors(end,local.origin);
  const max2=local.direction.lengthSq();if(max2<=1e-12)return false;
  local.direction.multiplyScalar(1/Math.sqrt(max2));
  for(const g of this.groups){
   const {bounds}=g;
   if(!bounds.containsPoint(local.origin)){
    const enter=local.intersectBox(bounds,this.point);
    if(!enter||enter.distanceToSquared(local.origin)>max2)continue;
   }
   for(const i of g.triangles){
    this.triangle(i);
    const hit=this.side===THREE.BackSide?local.intersectTriangle(this.c,this.b,this.a,true,this.point):
     local.intersectTriangle(this.a,this.b,this.c,this.side!==THREE.DoubleSide,this.point);
    if(hit&&hit.distanceToSquared(local.origin)<max2)return true;
   }
  }
  return false;
 }
}
