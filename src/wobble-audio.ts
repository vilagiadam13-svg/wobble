import {RecordedAudio,recordings} from './recorded-audio.ts';
import {acousticDistance,actionListener,BUS_RULES,clamp,CONTACT_TONES,creekLevel,DEFAULT_AMBIENCE,DEFAULT_VOLUME,environmentDucking,limiterCurve,localWater,TakeBag,voiceAdmission,windLevel,type ContactTone,type SoundBus} from './sound-mix.ts';
import {creekCenter,WATER_Y} from './timber-terrain.ts';
import type {V} from './ragdoll.ts';
import type {ArenaId} from './arena-layout.ts';

type Voice={body:AudioBufferSourceNode;gain:GainNode;bus:SoundBus;score:number};
type Run={body:AudioBufferSourceNode;gain:GainNode;pan:StereoPannerNode|null;filter:BiquadFilterNode|null};
type FighterAudio={mask:number;air:[number,number];step:number;voice:number;serial:number;strike:number;idle:number;approachSince:number|null;nextApproach:number;performer?:string};
export const AUDIO_PREFERENCE='wobble.sound.enabled.v1';
export const AUDIO_VOLUME='wobble.sound.volume.v1';
export const AUDIO_AMBIENCE='wobble.sound.ambience.v1';
export type WobbleImpactSound='body'|'steel'|'shield'|'spring'|'electric'|'plate'|'fall'|'ram-hit'|'ram-block'|'knight-shove'|'knight-parry'|'arrow'|'powder';
type FrameImpact={point:V;power:number;sound:WobbleImpactSound;victim?:number};
export type StepSurface='dirt'|'grass'|'gravel'|'stone'|'wood'|'water'|'body';
const hash=(n:number)=>{let x=Math.imul(n^0x9e3779b9,0x45d9f3b);x=Math.imul(x^(x>>>16),0x45d9f3b);return (x^(x>>>16))>>>0;};
const dueIdle=(i:number,t:number)=>t+1000+hash(i+t)%1440;
const busFor=(cue:string):SoundBus=>{
 if(cue.startsWith('footstep-')||/^(gear|gear-detail|foliage|whoosh|pickup|drop|grip|release|thunder-ready|spring-ready|ram-launch|arrow-draw|arrow-flyby|arrow-water|powder-prepare|powder-lob)$/.test(cue))return 'foley';
 if(/^(idle|effort|hurt)$/.test(cue))return 'voice';
 if(/^(bird|wind|stream|fallwater)$/.test(cue))return 'ambience';
 if(/^(steel|shield|plate|body|fall|electric|thunder-strike|ram-hit|knight-shove|knight-parry|spring|bodycontact|swing|springfire|arrow-release|arrow-flesh|arrow-metal)$/.test(cue))return 'steel';
 return 'prop';
};
const allVoices=['idle','effort','hurt'];
const voices=[...new Set(allVoices.flatMap(k=>(recordings[k]??[]).map(x=>x.performer).filter((x):x is string=>!!x)))];
const coherentVoices=voices.filter(p=>allVoices.filter(k=>(recordings[k]??[]).some(t=>t.performer===p)).length>=3);
// Temporary stand-ins only when a dedicated bank hasn't decoded. The
// usual mix uses the bespoke take, and never layers both for one strike.
const essentialFallback:Readonly<Record<string,string>>={'thunder-strike':'electric','ram-hit':'shield','knight-shove':'shield','knight-parry':'shield','log-blast':'rock','powder-thump':'powder-pop'};
const ambientBanks=['wind','stream','birds','waterfall','timber-contacts'] as const;
const creekStations=Array.from({length:20},(_,i)=>{const x=-19+i*2;return {x,y:WATER_Y,z:creekCenter(x)};});
const creekFallback={x:0,y:WATER_Y,z:creekCenter(0)};
const waterfallStation={x:-18.95,y:1.10,z:creekCenter(-19.1)};


export class WobbleAudio{
 private ctx:AudioContext|null=null;
 private master:GainNode|null=null;
 private buses=new Map<SoundBus,GainNode>();
 private fixed=new RecordedAudio();
 private loops=new Map<'wind'|'stream'|'fallwater',Run>();
 private readonly mixTargets=new WeakMap<AudioParam,{value:number;timeConstant:number}>();
 private bags=new Map<string,TakeBag>();
 private playing:Voice[]=[];
 private fighters=new Map<number,FighterAudio>();
 private camera:V={x:0,y:0,z:0};
 private right:V={x:1,y:0,z:0};
 private ear:V={x:0,y:0,z:0};
 private zoomGain=1;
 private arena:ArenaId='grid';
 private hidden=false;
 private enabled=false;
 private volume=DEFAULT_VOLUME;
 private ambient=DEFAULT_AMBIENCE;
 private perPropCue=new Map<string,number>();
 private ambientLoading=false;
 private nextBird=0;
 private serial=0;
 private nextVocal=0;
 private nextIdle=0;
 private nextImpact=0;
 private nextFeatureImpact=new Map<WobbleImpactSound,number>();
 private nextBreak=0;
 private nextSwing=0;

 get active(){return this.enabled&&!this.hidden&&this.ctx?.state==='running';}
 get requested(){return this.enabled;}
 get wind(){return this.loops.get('wind')?.body??null;}
 private option(cue:string,performer?:string){
  const all=recordings[cue]??[];
  const individual=performer?all.filter(x=>x.performer===performer):[];
  // Keep the character's recorded voice. An actor occasionally missing
  // a cue is better than switching actors halfway through a duel.
  if(performer&&!individual.length)return null;
  const takes=(individual.length?individual:all).filter(x=>this.fixed.ready(x.bank));
  const key=performer?cue+':'+performer:cue;
  let bag=this.bags.get(key);if(!bag){bag=new TakeBag(hash(this.bags.size+1));this.bags.set(key,bag);}
  const id=bag.pick(takes.map(t=>t.id));
  return id?this.fixed.take(id):null;
 }
 async enable(){
  try{
   if(!this.ctx){
    const C=globalThis.AudioContext??(globalThis as typeof globalThis&{webkitAudioContext?:typeof AudioContext}).webkitAudioContext;
    if(!C)return false;
    const c=new C({latencyHint:'interactive'});this.ctx=c;
    this.master=c.createGain();this.master.gain.value=0;
    for(const [name,r] of Object.entries(BUS_RULES) as [SoundBus,typeof BUS_RULES[SoundBus]][]){
     const g=c.createGain();g.gain.value=r.gain;g.connect(this.master);this.buses.set(name,g);
    }
    const limit=c.createDynamicsCompressor();limit.threshold.value=-16;limit.knee.value=12;limit.ratio.value=5;limit.attack.value=.003;limit.release.value=.15;
    const ceiling=c.createWaveShaper();ceiling.curve=limiterCurve();ceiling.oversample='2x';
    this.master.connect(limit);limit.connect(ceiling);ceiling.connect(c.destination);
   }
   const c=this.ctx;
   await c.resume();if(c.state!=='running')return false;
   if(!await this.fixed.prime(c))return false;
   this.enabled=true;this.mix();this.startAmbience();return true;
  }catch{return false;}
 }
 setVolume(value:number){this.volume=Number.isFinite(value)?clamp(value,0,1):DEFAULT_VOLUME;this.mix();}
 setAmbience(value:number){this.ambient=Number.isFinite(value)?clamp(value,0,1):DEFAULT_AMBIENCE;this.ambienceGains();}
 get listenerPoint(){return this.ear;}
 nearby(point:V,range:number){return this.spatial(point).dist<range;}

 mute(){this.enabled=false;this.clearTransient();this.stopAmbience();this.mix();}
 visibility(hidden:boolean){
  this.hidden=hidden;
  if(hidden){this.clearTransient();this.stopAmbience();}
  this.mix();if(!hidden)this.startAmbience();
 }
 scene(arena:ArenaId){
  this.clearTransient();this.fighters.clear();
  if(arena!==this.arena)this.stopAmbience();
  this.arena=arena;this.nextBird=0;this.perPropCue.clear();
  this.nextFeatureImpact.clear();this.nextVocal=this.nextIdle=this.nextImpact=this.nextBreak=this.nextSwing=0;this.mix();this.startAmbience();
 }
 forget(i:number){this.fighters.delete(i);}
 private spatial(point:V,actual=false){
  const ear=actual?this.camera:this.ear;const x=point.x-ear.x,y=point.y-ear.y,z=point.z-ear.z,dist=Math.hypot(x,y,z);
  return {dist,pan:clamp((x*this.right.x+z*this.right.z)/Math.max(4,dist),-.85,.85)};
 }
 private readonly listenerFrame=new Float64Array(6).fill(NaN);
 listener(camera:V,focus:V){
  this.camera=camera;const frame=this.listenerFrame;
  if(frame[0]===camera.x&&frame[1]===camera.y&&frame[2]===camera.z&&frame[3]===focus.x&&frame[4]===focus.y&&frame[5]===focus.z)return;
  frame[0]=camera.x;frame[1]=camera.y;frame[2]=camera.z;frame[3]=focus.x;frame[4]=focus.y;frame[5]=focus.z;
  const {point,zoomGain}=actionListener(camera,focus);this.ear=point;this.zoomGain=zoomGain;const x=focus.x-camera.x,z=focus.z-camera.z,n=Math.hypot(x,z);
  if(n>.01)this.right={x:-z/n,y:0,z:x/n};
 }
 private retire(v:Voice,t=.026){
  const now=this.ctx?.currentTime??0;
  v.gain.gain.cancelScheduledValues(now);v.gain.gain.setTargetAtTime(0,now,.008);
  try{v.body.stop(now+t);}catch{}
 }
 private clearTransient(){for(const v of this.playing)this.retire(v);this.playing.length=0;this.rebalance();}
 private stopAmbience(){
  const t=this.ctx?.currentTime??0;
  for(const node of this.loops.values()){
   node.gain.gain.setTargetAtTime(0,t,.10);try{node.body.stop(t+.32);}catch{}
  }
  this.loops.clear();
 }
 // The browser is already gliding to this exact target. Reasserting
 // it every rendered frame (or for each unrelated voice) adds a Web Audio
 // automation event without changing the mix.
 private mixTarget(param:AudioParam,value:number,t:number,timeConstant:number){
  const was=this.mixTargets.get(param);
  if(was?.value===value&&was.timeConstant===timeConstant)return;
  param.setTargetAtTime(value,t,timeConstant);
  if(was){was.value=value;was.timeConstant=timeConstant;}
  else this.mixTargets.set(param,{value,timeConstant});
 }
 private mix(){
  const c=this.ctx;if(!c||!this.master)return;
  this.mixTarget(this.master.gain,this.active?Math.pow(this.volume,1.06)*.96:0,c.currentTime,.055);
 }
 private startAmbience(){
  const c=this.ctx;if(!this.active||this.arena!=='timber'||!c||this.ambientLoading||this.loops.size>=3)return;
  this.ambientLoading=true;
  void Promise.all(ambientBanks.map(b=>this.fixed.load(c,b))).then(result=>{
   if(!this.active||this.arena!=='timber')return;
   if(result[0]&&!this.loops.has('wind'))this.loop('wind');
   if(result[1]&&!this.loops.has('stream'))this.loop('stream');
   if(result[3]&&!this.loops.has('fallwater'))this.loop('fallwater');
  }).finally(()=>{this.ambientLoading=false;});
 }
 private loop(cue:'wind'|'stream'|'fallwater'){
  const c=this.ctx!,clip=this.option(cue),bus=this.buses.get('ambience');
  if(!clip||!bus)return;
  const body=c.createBufferSource(),gain=c.createGain(),pan=cue!=='wind'&&typeof c.createStereoPanner==='function'?c.createStereoPanner():null,filter=cue!=='wind'?c.createBiquadFilter():null;
  body.buffer=clip.buffer;body.loop=true;body.loopStart=clip.start;body.loopEnd=clip.start+clip.duration;
  gain.gain.value=0;body.connect(gain);const tail=filter??gain;
  if(filter){filter.type='lowpass';filter.frequency.value=2400;filter.Q.value=.15;gain.connect(filter);}
  if(pan){tail.connect(pan);pan.connect(bus);}else tail.connect(bus);
  body.onended=()=>{body.disconnect();gain.disconnect();pan?.disconnect();filter?.disconnect();};
  body.start(c.currentTime,clip.start);this.loops.set(cue,{body,gain,pan,filter});this.ambienceGains();
 }
 private rebalance(){
  if(!this.ctx)return;
  const now=this.ctx.currentTime;
  const count:Partial<Record<SoundBus,number>>={};
  for(const v of this.playing)count[v.bus]=(count[v.bus]??0)+1;
  for(const [bus,node] of this.buses){
   if(bus==='ambience'){const foreground=this.playing.some(v=>v.bus!=='ambience'&&v.bus!=='foley'&&v.score>.33);this.mixTarget(node.gain,BUS_RULES[bus].gain*environmentDucking(foreground),now,foreground?.042:.38);continue;}
   const n=count[bus]??0,blend=n>2?1/Math.sqrt(1+(n-2)*.40):1;
   this.mixTarget(node.gain,BUS_RULES[bus].gain*blend,now,.045);
  }
 }
 private play(cue:string,gain:number,rank:number,point?:V,performer?:string,contact?:ContactTone){
  if(!this.active||!this.ctx)return false;
  const c=this.ctx,bus=busFor(cue),target=this.buses.get(bus);
  const position=point?this.spatial(point,bus==='ambience'):{dist:0,pan:0};
  const {gain:attenuation,lowpass}=acousticDistance(position.dist,bus);
  const tone=contact?CONTACT_TONES[contact]:null;
  const level=gain*attenuation*(tone?.gain??1)*(bus==='ambience'?this.ambient:this.zoomGain);
  if(level<.016||!target)return false;
  const score=level*(.65+rank*.40);
  const replace=voiceAdmission(this.playing,bus,score);
  if(replace===-2)return false;
  const fallback=essentialFallback[cue];
  const clip=this.option(cue,performer)??(fallback?this.option(fallback):null);
  if(!clip)return false;
  if(replace>=0){const [old]=this.playing.splice(replace,1);this.retire(old);}
  const body=c.createBufferSource(),g=c.createGain(),materialCutoff=tone?.lowpass??Infinity,far=position.dist>6||Number.isFinite(materialCutoff)?c.createBiquadFilter():null;
  body.buffer=clip.buffer;
  g.gain.value=level;
  body.connect(g);
  if(far){far.type='lowpass';far.frequency.value=Math.min(lowpass,materialCutoff);far.Q.value=.15;g.connect(far);}
  const tail=far??g;
  const panner=point&&typeof c.createStereoPanner==='function'?c.createStereoPanner():null;
  if(panner){panner.pan.value=position.pan;tail.connect(panner);panner.connect(target);}else tail.connect(target);
  const event={body,gain:g,bus,score};this.playing.push(event);this.rebalance();
  body.onended=()=>{
   const at=this.playing.indexOf(event);if(at>=0){this.playing.splice(at,1);this.rebalance();}
   body.disconnect();g.disconnect();far?.disconnect();panner?.disconnect();
  };
  body.start(c.currentTime,clip.start,clip.duration);
  return true;
 }
 private getFighter(i:number,tick:number,mask=0){
  let s=this.fighters.get(i);
  if(!s){
   const palette=coherentVoices.length?coherentVoices:voices;
   s={mask,air:[tick,tick],step:tick,voice:0,serial:-1,strike:-1,idle:dueIdle(i,tick),approachSince:null,nextApproach:0,performer:palette.length?palette[i%palette.length]:undefined};
   this.fighters.set(i,s);
  }
  return s;
 }
 private creekX=NaN;private creekZ=NaN;private creekStation=creekFallback;
 private nearestCreek(){
  const {x,z}=this.camera;
  if(this.creekX===x&&this.creekZ===z)return this.creekStation;
  let p=creekFallback,d=Infinity;
  for(const q of creekStations){
   const n=Math.hypot(q.x-x,q.z-z);
   if(n<d){d=n;p=q;}
  }
  this.creekX=x;this.creekZ=z;this.creekStation=p;return p;
 }
 private ambienceGains(){
  const t=this.ctx?.currentTime??0;if(!this.active||this.arena!=='timber')return;
  const wind=this.loops.get('wind');if(wind)this.mixTarget(wind.gain.gain,windLevel(this.ambient),t,.20);
  // Stations are static. Only the exact horizontal camera position
  // selects one; height, heading and volume still update the mix.
  const p=this.nearestCreek();
  for(const [name,q,scale] of [['stream',p,1],['fallwater',waterfallStation,.75]] as const){
   const run=this.loops.get(name);if(!run)continue;
   const distance=Math.hypot(q.x-this.camera.x,q.z-this.camera.z),water=localWater(distance,this.camera.y-q.y);
   this.mixTarget(run.gain.gain,scale*creekLevel(this.ambient,water.gain),t,.18);
   if(run.pan)this.mixTarget(run.pan.pan,this.spatial(q,true).pan*.7,t,.26);
   if(run.filter)this.mixTarget(run.filter.frequency,water.lowpass,t,.20);
  }
 }
 updateMap(){
  const t=this.ctx?.currentTime??0;if(!this.active||this.arena!=='timber')return;
  this.ambienceGains();
  if(this.nextBird===0){this.nextBird=t+2.7;return;}
  if(t>this.nextBird){
   const s=++this.serial,side=hash(s)%2?1:-1;
   this.play('bird',.42,0,{x:side*(9+hash(s+7)%7),y:2,z:-10+hash(s+8)%29});
   this.nextBird=t+4.4+(hash(s)%910)/100;
  }

 }
 gait(i:number,tick:number,mask:number,walking:boolean,surface:(foot:number)=>{point:V;kind:StepSurface;brush?:boolean},armored:boolean){
  if(!this.active)return;
  const s=this.getFighter(i,tick,mask);
  for(let foot=0;foot<2;foot++){
   const bit=1<<foot,now=(mask&bit)!==0,was=(s.mask&bit)!==0;
   if(was&&!now)s.air[foot]=tick;
   if(now&&!was&&walking&&tick-s.air[foot]>=5&&tick-s.step>=12){
    const where=surface(foot);
    s.step=tick;
    if(where.brush&&hash(i+tick)%3!==0)this.play('foliage',.40,0,where.point);
    if(this.play(where.kind==='body'?'bodycontact':'footstep-'+where.kind,armored?.65:.55,1,where.point)&&armored&&hash(i+tick)%3!==0)this.play('gear',.25,0,where.point);
   }
  }
  s.mask=mask;
 }
 fighter(i:number,tick:number,enemy:boolean,windup:boolean,serial:number,point:V,striking=false,armed=false,approaching=false){
  if(!this.active)return;
  const s=this.getFighter(i,tick),t=this.ctx!.currentTime;
  // Seeing a rival is not a voice event. After a sustained, uncommitted
  // walk, a fighter can use the same quiet mumble they use away from a
  // fight. A momentary stop or attack never fires a queued line.
  if(enemy&&approaching&&!windup&&!striking){
   s.approachSince??=tick;
   const wait=94+hash(i*623+15)%106;
   if(tick-s.approachSince>=wait&&tick>=s.nextApproach&&t>=this.nextIdle&&s.voice<=t){
    s.nextApproach=tick+690+hash(i+tick)%350;
    if(this.play('idle',.23,0,point,s.performer)){s.voice=t+.24;this.nextIdle=t+3.8;s.idle=dueIdle(i,tick);}
   }
  }else s.approachSince=null;
  if(windup&&s.serial!==serial){
   s.serial=serial;
   if(hash(i+serial*439)%2===0&&t>=this.nextVocal&&s.voice<=t&&this.play('effort',.61,2,point,s.performer)){s.voice=t+.72;this.nextVocal=t+.16;}
  }
  if(striking&&armed&&s.strike!==serial){
   s.strike=serial;
   if(t>=this.nextSwing&&this.play('whoosh',.32,1,point))this.nextSwing=t+.095;
  }
  if(!enemy&&tick>=s.idle){
   if(t>=this.nextIdle&&s.voice<=t&&(this.play('idle',.28,0,point,s.performer)||this.play('effort',.16,0,point,s.performer))){s.voice=t+.95;this.nextIdle=t+3.8;}
   s.idle=dueIdle(i,tick);
  }
 }
 impactFrame(hits:readonly FrameImpact[],tick:number){
  if(!this.active||hits.length===0)return;
  // Preserve every solver event, but offer the nearer/louder one first
  // when the common impact lane can only fit one cue.
  const sorted=hits.length===1?hits:hits.map(h=>({
   h,score:(.44+h.power*.010)*acousticDistance(this.spatial(h.point).dist,'steel').gain,
  })).sort((a,b)=>b.score-a.score).map(x=>x.h);
  for(const h of sorted)this.impact(h.point,h.power,h.sound,h.victim,tick);
 }
 impact(point:V,power:number,kind:WobbleImpactSound,victim?:number,tick=0){
  if(!this.active)return;const t=this.ctx!.currentTime;
  if(kind==='ram-block'){
   // A real shield catch has the same recorded metal take and level as
   // an ordinary shield clang, but an unrelated body impact cannot mute it.
   if(t>=(this.nextFeatureImpact.get(kind)??0)&&this.play('shield',clamp(.44+power*.010,.44,.91),4,point))this.nextFeatureImpact.set(kind,t+.057);
  }else if(kind==='ram-hit'||kind==='spring'||kind==='knight-shove'||kind==='knight-parry'){
   // The separate, bounded weapon and shove cues must not be masked by a common
   // hit already queued this frame. They still share the crowd voice cap.
   if(t>=(this.nextFeatureImpact.get(kind)??0)&&this.play(kind,clamp(.46+power*.011,.46,.91),4,point))this.nextFeatureImpact.set(kind,t+.065);
  }else if(kind!=='electric'&&kind!=='arrow'&&kind!=='powder'&&t>=this.nextImpact){
   const cue=recordings[kind]?.length?kind:kind==='plate'?'steel':'body';
   if(this.play(cue,clamp(.44+power*.010,.44,.91),3,point))this.nextImpact=t+.057;
  }
  if(victim!==undefined&&power>=2.6&&t>=this.nextVocal){
   const s=this.getFighter(victim,tick);
   if(s.voice<=t&&this.play('hurt',clamp(.56+power*.007,.57,.88),2,point,s.performer)){s.voice=t+.82;this.nextVocal=t+.15;}
  }
 }
 swordMotion(point:V,speed:number){
  if(!this.active)return false;const t=this.ctx!.currentTime;
  if(t<this.nextSwing)return false;
  const played=this.play('whoosh',clamp(.24+speed*.038,.34,.60),1,point);
  if(played)this.nextSwing=t+.095;
  return played;
 }
 thunderDischarge(point:V,power:number){
  // Dedicated priority: an ordinary blade impact must not gate a charged shot.
  return this.play('thunder-strike',clamp(.78+power*.004,.78,.92),5,point);
 }
 armorBreak(point:V){
  if(!this.active)return;const t=this.ctx!.currentTime;
  if(t>=this.nextBreak&&this.play('break',.58,3,point))this.nextBreak=t+.12;
 }
 powderBlast(point:V,id:number){
  // The dedicated licensed one-shot combines impact and body. Never
  // stack a second pop or the old distant tail on the same explosion.
  return this.prop('powder-thump',point,1,id);
 }
 prop(kind:string,point:V,energy:number,object?:number,contact?:ContactTone){
  if(!this.active)return false;const t=this.ctx!.currentTime;
  const nowKey=object===undefined?kind:kind+':'+object;
  const previous=this.perPropCue.get(nowKey)??-10;
  if(t-previous<((kind==='blast'||kind==='log-blast')?.14:kind.endsWith('roll')||kind.endsWith('slide')?.14:.042))return false;
  const cue=recordings[kind]?.length?kind:kind==='log'||kind==='logroll'||kind==='crateslide'||kind==='cratebreak'?'crate':kind==='blast'||kind==='rockslide'?'rock':kind==='barrelbreak'?'barrel':kind==='pickup'||kind==='drop'||kind==='metalcontact'?'gear':kind;
  // The short pop supplies the crack; the separately mixed low body
  // still remains quieter than the Timber trap.
  const powder=kind.startsWith('powder-');
  const level=kind==='thunder-ready'?.36:kind==='spring-ready'?.28:kind==='arrow-water'?.25:kind==='bow-string'?.17:kind==='bow-wood'?clamp(.24+energy*.32,.24,.46):powder?((kind==='powder-pop'||kind==='powder-thump')?.91:kind==='powder-warning'?.45:.38):clamp(.34+energy*.50,.34,.92);
  const rank=kind==='thunder-ready'||kind==='spring-ready'?0:(kind==='blast'||kind==='log-blast'||kind==='powder-thump')?5:kind==='powder-pop'||kind==='ram-launch'||kind.endsWith('break')?4:kind==='powder-warning'?3:powder?1:2;
  const delivered=this.play(cue,level,rank,point,undefined,contact);
  if(delivered){
   this.perPropCue.set(nowKey,t);
   if(this.perPropCue.size>256)for(const [k,seen] of this.perPropCue)if(t-seen>4)this.perPropCue.delete(k);
  }
  return delivered;
 }
}
