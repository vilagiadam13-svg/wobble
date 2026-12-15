// Reference-driven creek: bends in from the left cliff, flows across the
// foreground and disappears behind the eastern rock boundary. Same triangles
// for physical bed and rendering; flat combat yard is retained north of z=8.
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
export function terrainHeight(x:number,z:number){
 if(Math.abs(x)>20||z<-20||z>20||z<=BANK_START)return 0;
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
