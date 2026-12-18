export type SoundBus='foley'|'steel'|'voice'|'prop'|'ambience';
export const BUS_RULES:Record<SoundBus,{gain:number;limit:number;near:number;range:number;floor:number}>={
 foley:{gain:.71,limit:6,near:1.6,range:7.0,floor:1300},
 steel:{gain:.86,limit:5,near:3.0,range:12.9,floor:1680},
 voice:{gain:.63,limit:3,near:2.8,range:11.5,floor:1420},
 prop:{gain:.66,limit:4,near:2.1,range:13.6,floor:1500},
 ambience:{gain:.56,limit:3,near:3.3,range:14.5,floor:1750},
};
export const MAX_TRANSIENTS=17;
export const MAX_OUTPUT=.84;
export const clamp=(n:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,n));
export function acousticDistance(metres:number,bus:SoundBus){
 const r=BUS_RULES[bus];
 const distance=Math.max(0,Number.isFinite(metres)?metres:100);
 const d=Math.max(0,distance-r.near)/r.range;
 const gain=1/(1+d*d*1.72);
 // Fade the last few quiet metres so crossing the engine's voice-gate
 // distance doesn't create an audible discontinuity.
 const tail=clamp(1-(distance-r.range*3.0)/(r.range*1.1),0,1);
 return {gain:gain*tail,lowpass:r.floor+(15000-r.floor)/(1+d*d*2.7)};
}
export type MixerVoice={bus:SoundBus;score:number};
export function voiceAdmission(playing:readonly MixerVoice[],bus:SoundBus,score:number){
 const local=playing.map((v,i)=>({v,i})).filter(x=>x.v.bus===bus);
 const pool=local.length>=BUS_RULES[bus].limit?local:playing.length>=MAX_TRANSIENTS?playing.map((v,i)=>({v,i})):[];
 if(!pool.length)return -1;
 let least=pool[0];for(const k of pool)if(k.v.score<least.v.score)least=k;
 return score>least.v.score+.075?least.i:-2;
}
export function limiterCurve(n=4097){
 // Unity through quiet detail, soft knee at big transients. Final output
 // stays below -1.5 dBFS even if many simultaneous profiles sum.
 const curve=new Float32Array(n);
 for(let i=0;i<n;i++){
  const x=(i/(n-1))*2-1,mag=Math.abs(x);
  curve[i]=Math.sign(x)*(mag<=.64?mag:.64+.20*Math.tanh((mag-.64)/.16));
 }
 return curve;
}
export class TakeBag{
 private pool:string[]=[];private signature='';private last='';private state:number;
 constructor(seed:number){this.state=seed||13;}
 pick(options:readonly string[]){
  if(!options.length)return undefined;
  const signature=options.join('|');
  if(this.signature!==signature||!this.pool.length){
   this.signature=signature;this.pool=[...options];
   for(let i=this.pool.length-1;i>0;i--){
    let s=this.state|0;s^=s<<13;s^=s>>>17;s^=s<<5;this.state=s;
    const j=(s>>>0)%(i+1);[this.pool[i],this.pool[j]]=[this.pool[j],this.pool[i]];
   }
   if(this.pool.length>1&&this.pool.at(-1)===this.last){const i=this.pool.length-1;[this.pool[i],this.pool[0]]=[this.pool[0],this.pool[i]];}
  }
  return this.last=this.pool.pop()!;
 }
}
