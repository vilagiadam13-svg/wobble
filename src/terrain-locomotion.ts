import {v,type V,type RagdollLab} from './ragdoll.ts';

const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
const dot=(a:V,b:V)=>a.x*b.x+a.y*b.y+a.z*b.z;
const unit=(a:V)=>{const n=Math.hypot(a.x,a.y,a.z);return n>1e-8?v(a.x/n,a.y/n,a.z/n):v(0,1,0);};
export const TERRAIN_GAIT={maxSlope:42*Math.PI/180,probe:.13,stepUp:.38,stepDown:.42} as const;

// Derive the local support frame from the same surface queries used for
// collisions. A compact footprint avoids treating a distant cliff as a slope.
export function surfaceFrame(lab:RagdollLab,x:number,z:number,maxY:number){
 const h=lab.supportHeight(x,z,maxY),r=TERRAIN_GAIT.probe;
 const dx=(lab.supportHeight(x+r,z,maxY)-lab.supportHeight(x-r,z,maxY))/(2*r);
 const dz=(lab.supportHeight(x,z+r,maxY)-lab.supportHeight(x,z-r,maxY))/(2*r);
 const slope=Math.hypot(dx,dz),limit=Math.tan(TERRAIN_GAIT.maxSlope);
 const k=slope>limit?limit/slope:1;
 return {height:h,normal:unit(v(-dx*k,1,-dz*k)),slope:Math.atan(slope),walkable:slope<=limit+.001};
}
export function terrainLanding(lab:RagdollLab,size:V,x:number,z:number,yaw:number,maxY:number){
 const frame=surfaceFrame(lab,x,z,maxY),n=frame.normal;
 // A tilted sole lands parallel to the slope rather than on the uphill toe.
 // Sample its full footprint and lift only for deviations from the tangent.
 const f=unit(v(Math.sin(yaw),-(n.x*Math.sin(yaw)+n.z*Math.cos(yaw))/n.y,Math.cos(yaw)));
 const right=unit(v(n.y*f.z-n.z*f.y,n.z*f.x-n.x*f.z,n.x*f.y-n.y*f.x));
 let correction=0;
 for(const dx of [-size.x/2,0,size.x/2])for(const dz of [-size.z/2,0,size.z/2]){
  const ox=right.x*dx+f.x*dz-n.x*size.y/2,oz=right.z*dx+f.z*dz-n.z*size.y/2;
  const oy=right.y*dx+f.y*dz-n.y*size.y/2;
  correction=Math.max(correction,lab.supportHeight(x+ox,z+oz,maxY)-frame.height-oy);
 }
 return {y:frame.height+Math.max(size.y/2/n.y,correction)+.012,normal:n};
}
// Explicit arcade traction assist, only used with real load-bearing contacts.
// Direction and vertical component follow the surface tangent. A bounded
// correction opposes downhill gravity and friction loss, not impacts in air.
export function terrainDrive(normal:V,direction:V,velocity:V,speed:number,gravity:number,strength:number){
 const slope=-dot(normal,direction)/Math.max(.5,normal.y);
 const travel=unit(v(direction.x,slope,direction.z));
 const desired=speed*(1-.24*Math.min(1,Math.abs(slope)));
 // Track a full tangent-plane velocity, not just its longitudinal
 // component. Counter downhill drift during cross-slope travel as well.
 const tangentVelocity=v(velocity.x-normal.x*dot(velocity,normal),velocity.y-normal.y*dot(velocity,normal),velocity.z-normal.z*dot(velocity,normal));
 const steep=normal.y<.94;
 const gain=steep?7.2:4.5,comp=steep?.85:.30;
 const a=v(gain*(travel.x*desired-tangentVelocity.x)-gravity*normal.y*normal.x*comp,
  gain*(travel.y*desired-tangentVelocity.y)+gravity*(1-normal.y*normal.y)*comp,
  gain*(travel.z*desired-tangentVelocity.z)-gravity*normal.y*normal.z*comp);
 const cap=(steep?9:5.5)*strength,n=Math.hypot(a.x,a.y,a.z),k=n>cap?cap/n:1;
 return v(a.x*k,a.y*k,a.z*k);
}
