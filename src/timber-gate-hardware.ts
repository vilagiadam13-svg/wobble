import type {ArenaDecoration} from './arena-layout.ts';
const IRON=0x424845, worn=0x626963,bronze=0x908168;

// Small original prop details on the existing closed gate. Nothing here
// acts as a collider or extends the gate's gameplay/navigation footprint.
export function timberGateHardware():ArenaDecoration[]{
 const pieces:ArenaDecoration[]=[];
 const bar=(x:number,y:number,z:number,w:number,h:number,d:number,color:number,roll=0)=>{
  pieces.push({shape:'box',p:{x,y,z},size:{x:w,y:h,z:d},q:{x:0,y:0,z:Math.sin(roll/2),w:Math.cos(roll/2)},color});
 };
 for(const face of [-1,1]){
  const surface=face===1?-13.265:-13.66;
  for(const side of [-1,1])for(const y of [.62,2.8]){
   const x=side*1.98;
   bar(x,y,surface+face*.008,.75,.115,.025,IRON);
   bar(x-side*.39,y,surface+face*.008,.15,.115,.024,IRON,side*.18);
   bar(x+side*.37,y,surface+face*.017,.092,.183,.042,worn);
   for(const dx of [-.25,0,.25])bar(x+dx,y,surface+face*.026,.042,.043,.018,bronze);
  }
  for(const side of [-1,1]){
   const x=side*.28,z=face===1?-13.44:-13.66,y=1.58;
   bar(x,y+.13,z+face*.017,.15,.15,.039,IRON);
   bar(x,y+.14,z+face*.045,.066,.071,.047,worn);
   const r=.103,n=8,line=2*r*Math.sin(Math.PI/n);
   for(let i=0;i<n;i++){
    const a=2*Math.PI*(i+.5)/n;
    bar(x+Math.cos(a)*r,y+Math.sin(a)*r,z+face*.071,line+.012,.033,.031,bronze,a+Math.PI/2);
   }
  }
 }
 return pieces;
}
