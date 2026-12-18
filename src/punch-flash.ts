import {BufferAttribute,BufferGeometry} from 'three';

// A low-poly comic accent. The open center leaves the contact readable;
// the longer darts point along the physical strike in the camera plane.
// Same existing impact mesh/material, fewer triangles than its normal ring.
export function makePunchFlash(){
 const positions:number[]=[];
 const dart=(x:number,y:number,angle:number,back:number,front:number,width:number)=>{
  const c=Math.cos(angle),s=Math.sin(angle);
  for(const [a,b] of [[back,0],[back*.57,-width],[front,0],[back,0],[front,0],[back*.57,width]]){
   positions.push(x+a*c-b*s,y+a*s+b*c,0);
  }
 };
 dart(0,0,.49,.11,.44,.042);dart(0,0,-.55,.10,.41,.040);
 dart(0,0,1.35,.105,.26,.034);dart(0,0,-1.45,.105,.25,.032);
 dart(0,0,2.95,.072,.18,.027);
 return new BufferGeometry().setAttribute('position',new BufferAttribute(new Float32Array(positions),3));
}
