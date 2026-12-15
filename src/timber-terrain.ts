// Shared low-resolution terrain blockout. The previously approved yard stays
// exactly flat; only the southern stream and its banks change elevation.
export const BANK_START=12.4, BANK_END=17.6, WATER_Y=-.34;
export const CROSSINGS=[-10,2.5] as const;
export const BRIDGE_WIDTH=3.4;
const xs=Array.from({length:41},(_,i)=>i-20);
const zs=[BANK_START,13.2,14,15.2,16,16.8,BANK_END,18.6,20];
function vertexY(x:number,i:number){
 const base=[0,-.38,-.86,-.90,-.82,-.38,0,.12,.19][i];
 const variation=[0,.03,.07,.07,.07,.03,0,.12,.18][i];
 return base+variation*Math.sin(x*.47+i*.7);
}
export function terrainHeight(x:number,z:number){
 if(Math.abs(x)>20||z<-20||z>20||z<=BANK_START)return 0;
 const i=Math.min(xs.length-2,Math.max(0,Math.floor(x+20)));
 let j=0;while(j<zs.length-2&&z>zs[j+1])j++;
 const u=x-xs[i],v=(z-zs[j])/(zs[j+1]-zs[j]);
 const a=vertexY(xs[i],j),b=vertexY(xs[i+1],j),c=vertexY(xs[i],j+1),d=vertexY(xs[i+1],j+1);
 // Same diagonal as the collider and visible mesh, not bilinear smoothing.
 return u+v<=1?a+(b-a)*u+(c-a)*v:d+(c-d)*(1-u)+(b-d)*(1-v);
}
export function terrainMeshData(){
 const vertices:number[]=[],indices:number[]=[];
 for(let j=0;j<zs.length;j++)for(const x of xs)vertices.push(x,vertexY(x,j),zs[j]);
 for(let j=0;j<zs.length-1;j++)for(let i=0;i<xs.length-1;i++){
  const a=j*xs.length+i,b=a+1,c=a+xs.length,d=c+1;
  indices.push(a,c,b,b,c,d);
 }
 return {vertices:new Float32Array(vertices),indices:new Uint32Array(indices)};
}
export function onBridge(x:number,z:number,margin=0){
 return z>=12.0&&z<=18&&CROSSINGS.some(c=>Math.abs(x-c)<=BRIDGE_WIDTH/2-margin);
}
