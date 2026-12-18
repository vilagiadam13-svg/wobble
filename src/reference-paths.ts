import {WORKSHOP,CAMP,RIGHT_STAIR_FOOT} from './reference-anchors.ts';
const paths=[
 [[0,-13],[0,-8],[1,-3],[2,1],[2,7],[2.5,12]],
 [[0,-6],[-5,-4],[-7,1],[-9,7],[WORKSHOP.x,WORKSHOP.z]],
 [[2,4],[7,4],[10,2],[13,-1],[15.3,.3]],
 [[2,-5],[6,-4.6],[RIGHT_STAIR_FOOT.x,RIGHT_STAIR_FOOT.z]],
 [[2,7],[7,9],[CAMP.x,CAMP.z]],
 [[CAMP.x,CAMP.z],[14.5,5.1],[15.0,2.1],[15.95,1.4]],
 [[WORKSHOP.x,WORKSHOP.z],[-15.7,10.0],[-17,10.8]],
 [[-8,7],[-10,11],[-10,12.4]],
 [[-12,-6],[-9,-3],[-5,-4]]
];
export function pathDistance(x:number,z:number){
 let best=Infinity;
 for(const path of paths)for(let i=1;i<path.length;i++){
  const [ax,az]=path[i-1],[bx,bz]=path[i],dx=bx-ax,dz=bz-az,t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz)));
  best=Math.min(best,Math.hypot(x-ax-dx*t,z-az-dz*t));
 }return best;
}

// The continuous distance above still controls visual color. Footstep
// materials only depend on two bands; any segment outside their union
// cannot change what the shoe sounds like.
const DIRT_EDGE=1.17,GRAVEL_EDGE=1.77,PATH_CELL=2.5;
type Segment={x:number;z:number;dx:number;dz:number;len2:number};
const bandCells=new Map<string,Segment[]>();
for(const path of paths)for(let i=1;i<path.length;i++){
 const [x,z]=path[i-1],[bx,bz]=path[i],dx=bx-x,dz=bz-z,segment={x,z,dx,dz,len2:dx*dx+dz*dz};
 const x0=Math.floor((Math.min(x,bx)-GRAVEL_EDGE)/PATH_CELL),x1=Math.floor((Math.max(x,bx)+GRAVEL_EDGE)/PATH_CELL);
 const z0=Math.floor((Math.min(z,bz)-GRAVEL_EDGE)/PATH_CELL),z1=Math.floor((Math.max(z,bz)+GRAVEL_EDGE)/PATH_CELL);
 for(let a=x0;a<=x1;a++)for(let b=z0;b<=z1;b++){
  const key=a+','+b,list=bandCells.get(key);
  if(list)list.push(segment);else bandCells.set(key,[segment]);
 }
}
export function terrainPathBand(x:number,z:number):'dirt'|'gravel'|'grass'{
 const segments=bandCells.get(Math.floor(x/PATH_CELL)+','+Math.floor(z/PATH_CELL));
 let gravel=false;
 if(segments)for(const s of segments){
  const px=x-s.x,pz=z-s.z,t=Math.max(0,Math.min(1,(px*s.dx+pz*s.dz)/s.len2));
  const d=Math.hypot(px-s.dx*t,pz-s.dz*t);
  if(d<DIRT_EDGE)return 'dirt';
  if(d<GRAVEL_EDGE)gravel=true;
 }
 return gravel?'gravel':'grass';
}
