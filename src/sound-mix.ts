export type SoundBus='foley'|'steel'|'voice'|'prop'|'ambience'|'burst';
export const BUS_RULES:Record<SoundBus,{gain:number;limit:number;near:number;range:number;floor:number}>={
 foley:{gain:.79,limit:6,near:1.6,range:9.0,floor:1550},
 steel:{gain:1.13,limit:5,near:3.0,range:14.6,floor:2200},
 voice:{gain:1.20,limit:4,near:2.8,range:14.0,floor:2300},
 burst:{gain:1.04,limit:2,near:5.0,range:19.0,floor:3400},
 prop:{gain:.93,limit:5,near:2.1,range:14.0,floor:1800},
 ambience:{gain:.40,limit:2,near:3.3,range:10.4,floor:1750},
};
export const MAX_TRANSIENTS=18;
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
// An overhead camera is not an overhead microphone: keep one ear toward
// the arena we're actually looking at, with separate zoom attenuation.
// Near free-camera views still use the real camera as the ear.
export function actionListener(camera:{x:number;y:number;z:number},target:{x:number;y:number;z:number}){
 const dx=camera.x-target.x,dy=camera.y-target.y,dz=camera.z-target.z;
 const distance=Math.hypot(dx,dy,dz),offset=Math.max(0,distance-11);
 const blend=offset<=0?0:Math.min(.84,offset/Math.max(1,distance));
 return {point:{x:camera.x-dx*blend,y:camera.y-dy*blend,z:camera.z-dz*blend},zoomGain:1/(1+(offset/66)**1.55)};
}
export function localWater(distance:number,heightAbove:number){
 const d=Math.max(0,distance),h=Math.max(0,heightAbove);
 const t=clamp((d-7)/6,0,1),out=1-t*t*(3-2*t);
 // River must vanish as a point source when the camera is off the bank
 // or high above the map, never become a quiet always-on stereo bed.
 const gain=out/(1+(d/4.5)**2)/(1+(h/5.5)**3);
 return {gain,lowpass:1050+7100/(1+(d/4.7)**2+(h/5.5)**2)};
}
export const DEFAULT_AMBIENCE=.25;
export const DEFAULT_VOLUME=.66;
export const windLevel=(amount:number)=>clamp(amount,0,1)*.52;
export const creekLevel=(amount:number,gain:number)=>clamp(amount,0,1)*2.1*gain;
export const environmentDucking=(foreground:boolean)=>foreground?.67:1;
export type MixerVoice={bus:SoundBus;score:number};
export function voiceAdmission(playing:readonly MixerVoice[],bus:SoundBus,score:number){
 const busLimit=BUS_RULES[bus].limit,full=playing.length>=MAX_TRANSIENTS;
 if(!full&&playing.length<busLimit)return -1;
 let local=0,weakestLocal=-1,weakestOverall=-1;
 for(let i=0;i<playing.length;i++){
  const voice=playing[i];
  if(voice.bus===bus){
   local++;
   if(weakestLocal<0||voice.score<playing[weakestLocal].score)weakestLocal=i;
  }
  if(full&&(weakestOverall<0||voice.score<playing[weakestOverall].score))weakestOverall=i;
 }
 // A full bus still competes only within itself. Strict comparisons
 // preserve the earliest tie and the original replacement margin.
 const victim=local>=busLimit?weakestLocal:weakestOverall;
 return victim<0?-1:score>playing[victim].score+.075?victim:-2;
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

// Keep the recorded instrument/prop identity, but let soft surfaces absorb
// the sharp attack without adding another simultaneous voice to the mixer.
export type ContactTone='stone'|'wood'|'scrub'|'earth';
export const CONTACT_TONES:Readonly<Record<ContactTone,{gain:number;lowpass:number}>>={
 stone:{gain:1,lowpass:Infinity},
 wood:{gain:.94,lowpass:7200},
 earth:{gain:.78,lowpass:3650},
 scrub:{gain:.70,lowpass:2450},
};
