import {SAMPLE_RATE,synthWobble,type SampleKind} from './wobble-samples.ts';
import type {V} from './ragdoll.ts';
import type {ArenaId} from './arena-layout.ts';

type Voice={body:AudioBufferSourceNode;rank:number};
type FighterAudio={mask:number;air:[number,number];step:number;voice:number;serial:number;enemy:boolean;idle:number};
export const AUDIO_PREFERENCE='wobble.sound.enabled.v1';
export type WobbleImpactSound='body'|'steel'|'shield'|'spring'|'electric';
const MAX_TRANSIENTS=15;
const clamp=(x:number,lo:number,hi:number)=>Math.max(lo,Math.min(x,hi));
const hash=(n:number)=>{let x=Math.imul(n^0x9e3779b9,0x45d9f3b);x=Math.imul(x^(x>>>16),0x45d9f3b);return (x^(x>>>16))>>>0;};
const flatDistance=(a:V,b:V)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const dueIdle=(i:number,t:number)=>t+840+hash(i+t)%1110;

export class WobbleAudio{
 private ctx:AudioContext|null=null;
 private master:GainNode|null=null;
 private ambience:GainNode|null=null;
 private wind:AudioBufferSourceNode|null=null;
 private buffers=new Map<string,AudioBuffer>();
 private playing:Voice[]=[];
 private fighters=new Map<number,FighterAudio>();
 private camera:V={x:0,y:0,z:0};
 private right:V={x:1,y:0,z:0};
 private arena:ArenaId='grid';
 private hidden=false;
 private enabled=false;
 private nextBird=0;
 private serial=0;
 private nextVocal=0;
 private nextIdle=0;
 private nextBattle=0;
 private nextImpact=0;
 private nextBreak=0;
 get active(){return this.enabled&&!this.hidden&&this.ctx?.state==='running';}
 get requested(){return this.enabled;}

 // Invoke only inside a gesture. A missing or blocked audio device never
 // prevents the game from loading or the simulation from running.
 async enable(){
  try{
   if(!this.ctx){
    const C=globalThis.AudioContext??(globalThis as typeof globalThis&{webkitAudioContext?:typeof AudioContext}).webkitAudioContext;
    if(!C)return false;
    const c=new C({latencyHint:'interactive'});this.ctx=c;
    this.master=c.createGain();this.master.gain.value=0;
    this.ambience=c.createGain();this.ambience.gain.value=0;
    const limit=c.createDynamicsCompressor();limit.threshold.value=-16;limit.knee.value=16;limit.ratio.value=5;limit.attack.value=.004;limit.release.value=.14;
    this.ambience.connect(this.master);this.master.connect(limit);limit.connect(c.destination);
   }
   await this.ctx.resume();
   if(this.ctx.state!=='running')return false;
   this.enabled=true;this.mix();return true;
  }catch{return false;}
 }
 mute(){this.enabled=false;this.clearTransient();this.mix();}
 visibility(hidden:boolean){this.hidden=hidden;if(hidden)this.clearTransient();this.mix();}
 scene(arena:ArenaId){
  this.clearTransient();this.fighters.clear();this.arena=arena;this.nextBird=0;
  this.nextVocal=this.nextIdle=this.nextBattle=this.nextImpact=this.nextBreak=0;this.mix();
 }
 forget(i:number){this.fighters.delete(i);}
 listener(camera:V,focus:V){
  this.camera=camera;const x=focus.x-camera.x,z=focus.z-camera.z,n=Math.hypot(x,z);
  if(n>.01)this.right={x:-z/n,y:0,z:x/n};
 }
 private clip(kind:SampleKind,take:number){
  const c=this.ctx!,v=take%3,key=kind+v;let b=this.buffers.get(key);
  if(!b){const data=synthWobble(kind,v,SAMPLE_RATE);b=c.createBuffer(1,data.length,SAMPLE_RATE);b.getChannelData(0).set(data);this.buffers.set(key,b);}
  return b;
 }
 private clearTransient(){for(const v of this.playing){try{v.body.stop();}catch{}v.body.disconnect();}this.playing.length=0;}
 private mix(){
  const c=this.ctx;if(!c||!this.master||!this.ambience)return;
  const t=c.currentTime,on=this.enabled&&!this.hidden;
  this.master.gain.setTargetAtTime(on?.68:0,t,.045);
  this.ambience.gain.setTargetAtTime(on&&this.arena==='timber'?.12:0,t,.35);
  if(on&&this.arena==='timber'&&!this.wind){
   const wind=c.createBufferSource();wind.buffer=this.clip('wind',0);wind.loop=true;wind.connect(this.ambience);wind.start();this.wind=wind;
  }else if(!on&&this.wind){try{this.wind.stop(t+.13);}catch{}this.wind=null;}
 }
 private play(kind:SampleKind,gain:number,rank:number,point?:V,variant?:number){
  if(!this.active||!this.ctx||!this.master)return false;
  const c=this.ctx;
  const dist=point?flatDistance(point,this.camera):0,volume=gain/(1+(dist/16)**2);
  if(volume<.012)return false;
  if(this.playing.length>=MAX_TRANSIENTS){
   const i=this.playing.findIndex(v=>v.rank<rank);if(i<0)return false;
   const [old]=this.playing.splice(i,1);try{old.body.stop();}catch{}
  }
  const body=c.createBufferSource(),g=c.createGain();g.gain.value=volume;
  const take=variant??(hash(++this.serial)%3);
  body.buffer=this.clip(kind,take);body.connect(g);
  let panner:StereoPannerNode|undefined;
  if(point&&typeof c.createStereoPanner==='function'){
   panner=c.createStereoPanner();
   panner.pan.value=clamp(((point.x-this.camera.x)*this.right.x+(point.z-this.camera.z)*this.right.z)/Math.max(8,dist),-.82,.82);g.connect(panner);panner.connect(this.master);
  }else g.connect(this.master);
  const event={body,rank};this.playing.push(event);
  body.onended=()=>{const i=this.playing.indexOf(event);if(i>=0)this.playing.splice(i,1);body.disconnect();g.disconnect();panner?.disconnect();};
  body.start();return true;
 }
 private getFighter(i:number,tick:number,mask=0){
  let s=this.fighters.get(i);
  if(!s){s={mask,air:[tick,tick],step:tick,voice:0,serial:-1,enemy:false,idle:dueIdle(i,tick)};this.fighters.set(i,s);}
  return s;
 }
 updateMap(){
  const t=this.ctx?.currentTime??0;if(!this.active||this.arena!=='timber')return;
  if(this.nextBird===0){this.nextBird=t+2.6;return;}
  if(t>this.nextBird){const side=hash(++this.serial)%2?1:-1;const p={x:this.camera.x+side*7.5,y:this.camera.y,z:this.camera.z+4};this.play('bird',.11,0,p);this.nextBird=t+5.4+(hash(this.serial)%520)/100;}
 }
 gait(i:number,tick:number,mask:number,walking:boolean,surface:(foot:number)=>{point:V;kind:'soil'|'stone'|'wood'},armored:boolean){
  if(!this.active)return;
  const s=this.getFighter(i,tick,mask);
  for(let foot=0;foot<2;foot++){
   const bit=1<<foot,now=(mask&bit)!==0,was=(s.mask&bit)!==0;
   if(was&&!now)s.air[foot]=tick;
   if(now&&!was&&walking&&tick-s.air[foot]>=5&&tick-s.step>=12){
    const where=surface(foot);
    if(this.play(where.kind,armored?.36:.28,1,where.point)){
     s.step=tick;if(armored)this.play('gear',.15,0,where.point);
    }
   }
  }
  s.mask=mask;
 }
 fighter(i:number,tick:number,enemy:boolean,windup:boolean,serial:number,point:V){
  if(!this.active)return;
  const s=this.getFighter(i,tick),t=this.ctx!.currentTime;
  if(enemy&&!s.enemy){
   if(t>=this.nextBattle&&s.voice<=t&&this.play('cry',.29,1,point,i%3)){this.nextBattle=t+2.6;s.voice=t+1.30;}
  }
  s.enemy=enemy;
  if(windup&&s.serial!==serial){
   s.serial=serial;
   if(hash(i+serial*439)%4===0&&t>=this.nextVocal&&s.voice<=t&&this.play('effort',.24,2,point,i%3)){s.voice=t+.92;this.nextVocal=t+.25;}
  }
  if(!enemy&&tick>=s.idle){
   if(t>=this.nextIdle&&s.voice<=t&&this.play('idle',.20,0,point,i%3)){s.voice=t+.95;this.nextIdle=t+3.3;}
   s.idle=dueIdle(i,tick);
  }
 }
 impact(point:V,power:number,kind:WobbleImpactSound,victim?:number,tick=0){
  if(!this.active)return;const t=this.ctx!.currentTime;
  if(t>=this.nextImpact){this.play(kind,clamp(.19+power*.009,.19,.61),3,point);this.nextImpact=t+.065;}
  if(victim!==undefined&&power>=4&&t>=this.nextVocal){
   const s=this.getFighter(victim,tick);
   if(s.voice<=t&&this.play('hurt',clamp(.22+power*.004,.23,.43),2,point,victim%3)){s.voice=t+.9;this.nextVocal=t+.26;}
  }
 }
 armorBreak(point:V){
  if(!this.active)return;const t=this.ctx!.currentTime;
  if(t>=this.nextBreak&&this.play('break',.35,3,point))this.nextBreak=t+.13;
 }
}
