import type {Obstacle} from './arena-navigation.ts';
import type {V} from './ragdoll.ts';

const CELL=2.5, LIMIT=2048;
const key=(x:number,z:number)=>x*8192+z;
const clamp=(a:number,l:number,h:number)=>Math.max(l,Math.min(h,a));
type Bounds={minX:number;maxX:number;minZ:number;maxZ:number;dx:number;dz:number;l:number};
function bounds(a:V,b:V):Bounds{
 const dx=b.x-a.x,dz=b.z-a.z;
 return {minX:Math.min(a.x,b.x),maxX:Math.max(a.x,b.x),minZ:Math.min(a.z,b.z),maxZ:Math.max(a.z,b.z),dx,dz,l:dx*dx+dz*dz};
}
function blocked(a:V,o:Obstacle,q:Bounds){
 const {minX,maxX,minZ,maxZ,dx,dz,l}=q;
 // Same broad and narrow phase arithmetic as clearSegment; tangent is
 // passable and a segment starting inside may leave its obstacle.
 if(o.x+o.r<minX||o.x-o.r>maxX||o.z+o.r<minZ||o.z-o.r>maxZ)return false;
 const ax=a.x-o.x,az=a.z-o.z;
 if(ax*ax+az*az<o.r*o.r&&ax*dx+az*dz>=0)return false;
 const t=l>1e-8?clamp(((o.x-a.x)*dx+(o.z-a.z)*dz)/l,0,1):0;
 return (a.x+dx*t-o.x)**2+(a.z+dz*t-o.z)**2<o.r*o.r;
}
const within=(n:number)=>Number.isFinite(n)&&Math.abs(n)<=LIMIT;
// Construct only for immutable navigation snapshots, never public mutable
// obstacle arrays. Snapshot lifetime and dynamic refresh remain unchanged.
export class ObstacleSegmentIndex{
 private readonly bins=new Map<number,number[]>();
 private readonly seen:Uint32Array;
 private stamp=0;
 private valid=true;
 private readonly obstacles:readonly Obstacle[];
 constructor(obstacles:readonly Obstacle[]){
  this.obstacles=obstacles;this.seen=new Uint32Array(obstacles.length);
  for(let i=0;i<obstacles.length;i++){
   const o=obstacles[i],x0=Math.floor((o.x-o.r)/CELL),x1=Math.floor((o.x+o.r)/CELL),z0=Math.floor((o.z-o.r)/CELL),z1=Math.floor((o.z+o.r)/CELL);
   if(o.r<0||![x0,x1,z0,z1].every(within)||(x1-x0+1)*(z1-z0+1)>4096){this.valid=false;this.bins.clear();break;}
   for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
    const k=key(x,z),list=this.bins.get(k);
    if(list)list.push(i);else this.bins.set(k,[i]);
   }
  }
 }
 clear(a:V,b:V,count?:(n:number)=>void){
  const q=bounds(a,b),x0=Math.floor(q.minX/CELL),x1=Math.floor(q.maxX/CELL),z0=Math.floor(q.minZ/CELL),z1=Math.floor(q.maxZ/CELL);
  // Very long or nonfinite queries use the exact original loop instead of
  // constructing a huge grid rectangle. No new geometric assumption.
  if(!this.valid||![x0,x1,z0,z1].every(within)||(x1-x0+1)*(z1-z0+1)>4096){
   count?.(this.obstacles.length);for(const o of this.obstacles)if(blocked(a,o,q))return false;return true;
  }
  if(++this.stamp===0xffffffff){this.seen.fill(0);this.stamp=1;}
  let visits=0;
  for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
   const list=this.bins.get(key(x,z));if(!list)continue;
   for(const i of list){if(this.seen[i]===this.stamp)continue;this.seen[i]=this.stamp;visits++;
    if(blocked(a,this.obstacles[i],q)){count?.(visits);return false;}
   }
  }
  count?.(visits);return true;
 }
}
const snapshots=new WeakMap<readonly Obstacle[],ObstacleSegmentIndex>();
export function clearSnapshotSegment(a:V,b:V,obstacles:readonly Obstacle[],count?:(n:number)=>void){
 let index=snapshots.get(obstacles);
 if(!index){index=new ObstacleSegmentIndex(obstacles);snapshots.set(obstacles,index);}
 return index.clear(a,b,count);
}
