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
