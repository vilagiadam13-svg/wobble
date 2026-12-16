// Reference-driven creek: bends in from the left cliff, flows across the
// foreground and disappears behind the eastern rock boundary. Both the
// yard and creek use shared triangulated render/physics height samples.
import {WORKSHOP,CAMP,CRANE,RIGHT_STAIR_FOOT} from './reference-anchors.ts';
export const BANK_START=8, BANK_END=18.5, WATER_Y=-.34;
export const CROSSINGS=[-10,2.5] as const;
export const BRIDGE_WIDTH=3.4;
const xs=Array.from({length:41},(_,i)=>i-20);
const controls=[[-20,10.95],[-18,11.6],[-16,12.7],[-13,14.1],[-10,15],[-7,15.65],[-4,15.7],[-1,15.25],[2.5,15],[6,15.1],[10,15.95],[15,16.65],[20,15.8]];
export function creekCenter(x:number){
 for(let i=1;i<controls.length;i++){const [a,y]=controls[i-1],[b,z]=controls[i];if(x<=b){const u=Math.max(0,(x-a)/(b-a));return y+(z-y)*u;}}
 return controls.at(-1)![1];
}
export function creekWidthScale(x:number){
 // Keep both approved bridge cross-sections at their original width.
 const distance=Math.min(...CROSSINGS.map(c=>Math.abs(x-c)));
 const blend=Math.min(1,distance/3.5);
 return 1+blend*(.13*Math.sin(x*.48)-.07*Math.cos(x*.91));
}
function rowZ(x:number,j:number){
 const c=creekCenter(x),w=creekWidthScale(x);
 return [BANK_START,c-2.6*w,c-1.8*w,c-w,c+.25*w,c+w,c+1.8*w,Math.min(19.65,c+2.6*w),20][j];
}
function vertexY(x:number,j:number){
 const base=[0,0,-.38,-.86,-.90,-.82,-.38,0,.19][j];
 const variation=[0,0,.03,.07,.07,.07,.03,0,.12][j];
 return base+variation*Math.sin(x*.47+j*.7);
}
// Broad, deterministic landforms. Smooth local foundation pads preserve
// the already-approved gate, buildings and access ramps, not the whole yard.
// All distances are metres. The masks feather into the natural surface.
const smooth=(t:number)=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
const rectDistance=(x:number,z:number,cx:number,cz:number,hx:number,hz:number)=>Math.hypot(Math.max(0,Math.abs(x-cx)-hx),Math.max(0,Math.abs(z-cz)-hz));
const segmentDistance=(x:number,z:number,ax:number,az:number,bx:number,bz:number)=>{
 const dx=bx-ax,dz=bz-az,t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz)));
 return Math.hypot(x-ax-t*dx,z-az-t*dz);
};
const foundationRects=[
 [-7.3,-12.1,2.1,2.1],[7.3,-12.1,2.1,2.1],[-17,2.1,1.8,1.8],[16.1,-3.9,1.8,1.8],
 [0,-13.55,3.3,.75],[-6.7,-5.1,1.6,1.05],[CRANE.x,CRANE.z,.65,.65],
 [17.5,.3,2.8,2.8],[WORKSHOP.x,WORKSHOP.z,2.7,2.3],[CAMP.x,CAMP.z,2.7,2.0],
 [-8.1,-3.4,1.6,1.35],[-10.6,5.5,1.6,1.4],[RIGHT_STAIR_FOOT.x,RIGHT_STAIR_FOOT.z,1.5,1.4]
];
const walls=[[-17.5,-.4],[-17.8,-4.8],[-14.5,-11.2],[-8,-14],[-2.65,-14],[2.65,-14],[8,-14],[14.5,-11.2],[17.8,-4.8],[17.6,-3.0]];
export function yardVertexHeight(x:number,z:number){
 let mask=1;
 for(const [cx,cz,hx,hz] of foundationRects)mask=Math.min(mask,smooth(rectDistance(x,z,cx,cz,hx,hz)/2.0));
 for(let i=1;i<walls.length;i++)mask=Math.min(mask,smooth((segmentDistance(x,z,walls[i-1][0],walls[i-1][1],walls[i][0],walls[i][1])-.45)/1.6));
 // Rotated pad beneath log ramp. Preserve pitch and the first landing.
 const dx=x-10.65,dz=z-.65,c=Math.cos(Math.PI/6),s=Math.sin(Math.PI/6);
 const lx=dx*c+dz*s,lz=-dx*s+dz*c;
 mask=Math.min(mask,smooth(rectDistance(lx,lz,0,.7,2.2,3.9)/2));
 // The creek mesh meets this boundary exactly. Maintain a broad soft
 // transition instead of an abrupt ridge at the seam.
 mask*=smooth((BANK_START-z)/2.0);
 const edge=smooth((Math.max(Math.abs(x),Math.abs(z))-10)/9);
 const broad=.24*Math.sin(x*.31+z*.13)+.18*Math.sin(z*.39-x*.21)+.085*Math.sin(x*.73-z*.52);
 const outer=edge*(.34+.16*Math.sin(x*.36+z*.33));
 return .68*mask*(broad+outer*.88);
}
const yardRows=BANK_START+20+1;
const yardHeights=Array.from({length:yardRows},(_,j)=>xs.map(x=>yardVertexHeight(x,j-20)));
export function yardMeshData(){
 const vertices:number[]=[],indices:number[]=[];
 for(let j=0;j<yardRows;j++)for(let i=0;i<xs.length;i++)vertices.push(xs[i],yardHeights[j][i],j-20);
 for(let j=0;j<yardRows-1;j++)for(let i=0;i<xs.length-1;i++){
  const a=j*xs.length+i,b=a+1,c=a+xs.length,d=c+1;indices.push(a,c,b,b,c,d);
 }
 return {vertices:new Float32Array(vertices),indices:new Uint32Array(indices)};
}
function yardHeight(x:number,z:number){
 const i=Math.min(39,Math.max(0,Math.floor(x+20))),j=Math.min(yardRows-2,Math.max(0,Math.floor(z+20))),u=x+20-i,w=z+20-j;
 const a=yardHeights[j][i],b=yardHeights[j][i+1],c=yardHeights[j+1][i],d=yardHeights[j+1][i+1];
 return u+w<=1?a+(b-a)*u+(c-a)*w:d+(c-d)*(1-u)+(b-d)*(1-w);
}
// Conservative height over a small upright object's base.
export function terrainBase(x:number,z:number,r=.42){
 let h=terrainHeight(x,z);
 for(const dx of [-r,0,r])for(const dz of [-r,0,r])h=Math.max(h,terrainHeight(x+dx,z+dz));
 return h;
}
export function terrainHeight(x:number,z:number){
 if(Math.abs(x)>20||z<-20||z>20)return 0;
 if(z<=BANK_START)return yardHeight(x,z);
 const i=Math.min(xs.length-2,Math.max(0,Math.floor(x+20))),u=x-xs[i];
 const left=xs[i],right=xs[i+1],rz=(j:number)=>rowZ(left,j)*(1-u)+rowZ(right,j)*u;
 let j=0;while(j<7&&z>rz(j+1))j++;
 const az=rowZ(left,j),bz=rowZ(right,j),cz=rowZ(left,j+1),dz=rowZ(right,j+1);
 const a=vertexY(left,j),b=vertexY(right,j),c=vertexY(left,j+1),d=vertexY(right,j+1);
 const diagonal=bz*u+cz*(1-u);
 if(z<=diagonal){const w=(z-az*(1-u)-bz*u)/(cz-az);return a+(b-a)*u+(c-a)*w;}
 const w=(z-cz*(1-u)-bz*u)/(dz-bz);return b*u+c*(1-u)+(d-b)*w;
}
export function terrainMeshData(){
 const vertices:number[]=[],indices:number[]=[];
 for(let j=0;j<9;j++)for(const x of xs)vertices.push(x,vertexY(x,j),rowZ(x,j));
 for(let j=0;j<8;j++)for(let i=0;i<xs.length-1;i++){
  const a=j*xs.length+i,b=a+1,c=a+xs.length,d=c+1;indices.push(a,c,b,b,c,d);
 }
 return {vertices:new Float32Array(vertices),indices:new Uint32Array(indices)};
}
export function waterMeshData(){
 const vertices:number[]=[],indices:number[]=[];
 // Water extends slightly into the banks; depth testing clips the shoreline.
 for(const x of xs){const c=creekCenter(x),w=creekWidthScale(x);vertices.push(x,WATER_Y,c-2.15*w,x,WATER_Y,c+2.15*w);}
 for(let i=0;i<xs.length-1;i++){const a=i*2;indices.push(a,a+1,a+2,a+2,a+1,a+3);}
 return {vertices:new Float32Array(vertices),indices:new Uint32Array(indices)};
}
export function onBridge(x:number,z:number,margin=0){
 return z>=12.0&&z<=18&&CROSSINGS.some(c=>Math.abs(x-c)<=BRIDGE_WIDTH/2-margin);
}

// One welded surface for Rapier. The shared z=8 row is not a collider
// boundary: internal-edge correction works across the whole terrain.
export function collisionTerrainMeshData(){
 const yard=yardMeshData(),creek=terrainMeshData(),n=xs.length;
 const vertices=new Float32Array(yard.vertices.length+creek.vertices.length-n*3);
 vertices.set(yard.vertices);vertices.set(creek.vertices.subarray(n*3),yard.vertices.length);
 const indices=new Uint32Array(yard.indices.length+creek.indices.length);
 indices.set(yard.indices);const offset=yard.vertices.length/3-n;
 for(let i=0;i<creek.indices.length;i++)indices[yard.indices.length+i]=creek.indices[i]+offset;
 return {vertices,indices};
}
