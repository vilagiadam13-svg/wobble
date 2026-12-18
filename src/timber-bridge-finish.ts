import type {ArenaDecoration} from './arena-layout.ts';
import type {Q,V} from './ragdoll.ts';

const v=(x:number,y:number,z:number):V=>({x,y,z});
const I={x:0,y:0,z:0,w:1};
const wood=[0x9c7048,0xa77b50,0x956943,0xaa7c4c,0x997047];
const head=0x625747,iron=0x515454;
const hue=(board:number,variant:number)=>wood[(board*3+variant*2)%wood.length];
type BridgeDetail=ArenaDecoration&{piece:'approach-board'|'landing-strap'|'pin'|'post-lashing'};

export function timberCrossingFinish(x:number,width:number,variant:number){
 const result:BridgeDetail[]=[];
 const box=(piece:BridgeDetail['piece'],p:V,size:V,color:number,q:Q=I)=>result.push({piece,shape:'box',p,size,color,q});
 const angle=Math.atan2(.08,.75),len=Math.hypot(.08,.75);
 for(const sign of [-1,1]){
  const z=15+sign*2.975,rad=sign*angle,s=Math.sin(rad),c=Math.cos(rad);
  const orient={x:Math.sin(rad/2),y:0,z:0,w:Math.cos(rad/2)};
  const onRamp=(side:number,t:number,lift:number)=>v(x+side,-.06-t*s+(.10+lift)*c,z+t*c+(.10+lift)*s);
  // Transverse grain on the ramp follows its existing collision plane.
  // Leave irregular joints and a small setback from both navigation rails.
  for(let k=0;k<4;k++){
   const t=(k-1.5)*len/4;
   box('approach-board',onRamp(0,t,.003),v(width-.035,.008,len/4-.013),hue(k+sign+3,variant),orient);
  }
  for(const side of [-1,1]){
   const edge=side*(width*.5-.31),t=-sign*.19;
   box('landing-strap',onRamp(edge,t,.009),v(.085,.012,.26),iron,orient);
   for(const at of [-.09,.09])box('pin',onRamp(edge,t+at,.018),v(.052,.006,.047),head,orient);
  }
 }
 // Tie the existing ropes into the same posts, without visually moving
 // a rail or adding a single new physical obstacle.
 for(const side of [-1,1])for(const z of [12.48,14.18,15.82,17.52]){
  const bx=x+side*(width/2-.08);
  for(const dy of [-.039,.014])box('post-lashing',v(bx,.83+dy,z),v(.175,.037,.177),0xb29969,{x:0,y:dy*.46,z:0,w:Math.sqrt(1-(dy*.46)**2)});
 }
 // Short alternating nail rows at the edge beams. Do not scatter
 // high-contrast sparkles across the central combat surface.
 for(const side of [-1,1])for(const i of [1,4,8,11,15,18]){
  box('pin',v(x+side*(width/2-.29),.096,12.53+i*.26+(i%2?.044:-.051)),v(.034,.009,.038),head);
 }
 return result;
}
