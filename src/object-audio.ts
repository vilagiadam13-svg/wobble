import type RAPIER from '@dimforge/rapier3d-compat';
import type {ContactTone} from './sound-mix.ts';
import {TIMBER} from './arena-layout.ts';
import {creekCenter,creekWidthScale,WATER_Y} from './timber-terrain.ts';
import {footmanArmor} from './footman-armor.ts';
import {add,sub,mul,rotate,v,type RagdollLab,type V,type Q} from './ragdoll.ts';

type Body=RAPIER.RigidBody;
type Collider=RAPIER.Collider;
type Material=ContactTone;
export type CueProfile={hit:string;roll?:string;slide?:string;threshold:number};
export const modelAudioProfiles:Readonly<Record<string,CueProfile>>={
 crate:{hit:'crate',slide:'crateslide',threshold:.56},
 barrel:{hit:'barrel',roll:'barrelroll',slide:'barrelroll',threshold:.58},
 rock:{hit:'rock',roll:'rockroll',slide:'rockslide',threshold:.63},
 log:{hit:'log',roll:'logroll',slide:'logslide',threshold:.60},
 woodDebris:{hit:'woodchip',slide:'crateslide',threshold:.72},
 barrelDebris:{hit:'barrelstave',slide:'crateslide',threshold:.70},
 sword:{hit:'sworddrop',slide:'metalscrape',threshold:.52},
 shield:{hit:'shielddrop',slide:'metalscrape',threshold:.54},
 bat:{hit:'batdrop',roll:'metalscrape',slide:'metalscrape',threshold:.55},
 spring:{hit:'fistdrop',roll:'gear',slide:'metalscrape',threshold:.57},
 armor:{hit:'armordrop',slide:'metalscrape',threshold:.52},
 torso:{hit:'bodycontact',slide:'foliage',threshold:1.55},
};
type Model=keyof typeof modelAudioProfiles;
type Motion={body:Body;colliders:readonly Collider[];p:V;vel:V;omega:V;waterProbe?:V;ripple?:number}&({model:Model;waterOnly?:never}|{model?:never;waterOnly:true});
type GameEvent={cue:string;point:V;strength:number;object:number;surface:Material;materialTone?:true;ripple?:number};
type Status={hit:number;move:number;ground:number;splash:number};
const CREEK_AUDIO_REACH=2.1;
function waterProbe(lab:RagdollLab,p:V,cols:readonly Collider[]):V|undefined{
 if(lab.arena!=='timber')return;
 if(p.x<-20.2||p.x>20.2||Math.abs(p.z-creekCenter(p.x))>3.7||Math.abs(p.y-WATER_Y)>1.65)return;
 const from={x:p.x,y:WATER_Y-12,z:p.z};
 let best:V|undefined;
 for(const c of cols)if(c.isValid()){
  const q=c.projectPoint(from,false)?.point;
  if(q&&(!best||q.y<best.y))best=q;
 }
 return best;
}
export function creekEntry(lab:RagdollLab,before:V,after:V):V|undefined{
 if(lab.arena!=='timber'||before.y<=WATER_Y||after.y>WATER_Y||before.y-after.y<.010)return;
 const t=(before.y-WATER_Y)/(before.y-after.y);
 const x=before.x+t*(after.x-before.x),z=before.z+t*(after.z-before.z);
 if(x<-20||x>20||Math.abs(z-creekCenter(x))>CREEK_AUDIO_REACH*creekWidthScale(x)||lab.groundHeight(x,z)>=WATER_Y-.035)return;
 return {x,y:WATER_Y,z};
}
const dot=(a:V,b:V)=>a.x*b.x+a.y*b.y+a.z*b.z;
const cross=(a:V,b:V)=>v(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);
const magnitude=(a:V)=>Math.hypot(a.x,a.y,a.z);
const vAt=(m:Motion,p:V)=>add(m.vel,cross(m.omega,sub(p,m.p)));
const strength=(energy:number)=>Math.max(.18,Math.min(1,Math.sqrt(Math.max(0,energy)/50)));

export function profileForProp(name:string):Model{
 if(name==='Log')return 'log';
 if(name==='Wood fragment')return 'woodDebris';
 if(name==='Barrel fragment')return 'barrelDebris';
 if(name==='Barrel')return 'barrel';
 if(name==='Crate')return 'crate';
 if(/wood|timber|board/i.test(name))return 'woodDebris';
 return 'rock';
}
export function mapMaterial(block:{bridge?:boolean;footMaterial?:'wood'|'stone';tag?:string;walkable:boolean}):Material{
 if(block.bridge||block.footMaterial==='wood')return 'wood';
 const tag=block.tag??'';
 if(/foliage|tree|bush|grass|branch/i.test(tag))return 'scrub';
 if(/gate|door|wood|deck|gallery|stair|wheel|log|roof|shelf|shed|palisade|rail|brace|post|crane|camp|strap|trough/i.test(tag)&&!/stone|rock|cliff|waterfall/.test(tag))return 'wood';
 return 'stone';
}
export class ObjectAudio{
 private world:RagdollLab['world']|null=null;
 private terrain=new Map<number,Material>();
 private tags=new Map<number,string>();
 private before=new Map<number,Motion>();
 private status=new WeakMap<Body,Status>();
 private mounts=new WeakMap<Body,boolean>();
 private springSound=new WeakMap<Body,{shots:number;waiting:boolean;seen:number}>();
 private lastAudibleTick:number|null=null;
 private pendingEquipment:GameEvent[]=[];
 reset(lab:RagdollLab){
  this.world=lab.world;this.before.clear();this.terrain.clear();this.tags.clear();this.status=new WeakMap();this.mounts=new WeakMap();this.springSound=new WeakMap();this.pendingEquipment.length=0;this.lastAudibleTick=null;
  if(lab.ground)this.terrain.set(lab.ground.handle,lab.arena==='grid'?'stone':'earth');
  if(lab.terrain)this.terrain.set(lab.terrain.handle,'earth');
  for(let i=0;i<lab.staticColliders.length;i++){
   const c=lab.staticColliders[i],block=TIMBER.blocks[i];if(!block)continue;
   this.terrain.set(c.handle,mapMaterial(block));if(block.tag)this.tags.set(c.handle,block.tag);
  }
 }
 // The accepted handoff observed a genuinely loose body even if the
 // editor grabbed it before the next fixed audio sample. Keep the actual
 // mounted transition, not the user gesture, as the pickup cue.
 acceptedLooseHandoff(body:Body,tick:number){
  this.resumeEquipmentFoley(tick);
  this.mounts.set(body,false);
 }
 // Turning the mix off must not defer an equipment edge into a later
 // unmute. Contact history and independent water visuals remain untouched.
 suspendEquipmentFoley(){
  this.mounts=new WeakMap();this.springSound=new WeakMap();this.pendingEquipment.length=0;this.lastAudibleTick=null;
 }
 private resumeEquipmentFoley(tick:number){
  if(this.lastAudibleTick!==null&&tick>this.lastAudibleTick+1)this.suspendEquipmentFoley();
  this.lastAudibleTick=tick;
 }
 capture(lab:RagdollLab,audible:(point:V,range:number)=>boolean){
  if(this.world!==lab.world)this.reset(lab);
  this.resumeEquipmentFoley(lab.simulationTick);
  this.before.clear();this.pendingEquipment.length=0;
  const sample=(model:Model,body:Body,cols:readonly Collider[],ripple?:number,knownVelocity?:V)=>{
   if(body.isSleeping()||!body.isDynamic())return;
   const vel=knownVelocity??body.linvel(),omega=body.angvel(),p=body.worldCom();
   if(magnitude(vel)<.21&&magnitude(omega)<.62||!audible(p,model==='rock'||model==='log'?45:36))return;
   this.before.set(body.handle,{model,body,colliders:cols,p,vel,omega,waterProbe:waterProbe(lab,p,cols),ripple});
  };
  const equip=(model:Model,b:Body,cols:readonly Collider[],held:boolean)=>{
   const was=this.mounts.get(b);this.mounts.set(b,held);
   if(was!==undefined&&was!==held&&audible(b.translation(),28))this.pendingEquipment.push({cue:held?'pickup':'drop',point:b.translation(),strength:.46,object:b.handle,surface:'stone'});
   if(!held)sample(model,b,cols);
  };
  for(const p of lab.props)sample(profileForProp(p.def.name),p.body,p.colliders??[p.collider],p.def.name==='Heavy block'?1.45:1.13);
  for(const w of lab.footmanWeapons.values()){
   if(w.sword.available)equip('sword',w.sword.body,w.sword.colliders,!!w.sword.joint);
   if(w.shield.available)equip('shield',w.shield.body,w.shield.colliders,!!w.shield.joint);
  }
  for(const w of lab.weapons.values()){
   equip('bat',w.body,[w.collider,w.handleCollider],!!w.joint);
   // capture runs immediately before the physics step that ticks recharge.
   // Observing the last recharge tick cannot replay an old ready event on unmute.
   if(w.remaining===1&&w.joint&&audible(w.body.translation(),25))this.pendingEquipment.push({cue:'thunder-ready',point:w.body.translation(),strength:.22,object:w.body.handle,surface:'stone'});
  }
  for(const w of lab.fists.values()){
   equip('spring',w.body,[w.housingCollider],!!w.joint);
   let state=this.springSound.get(w.body);
   if(!state){state={shots:w.shots,waiting:false,seen:lab.simulationTick};this.springSound.set(w.body,state);}
   // Muted/hidden simulation may have run between observations. Do not
   // replay a preexisting launch or a latch that happened while inaudible.
   if(lab.simulationTick>state.seen+1){state.shots=w.shots;state.waiting=false;}
   state.seen=lab.simulationTick;
   if(w.shots>state.shots){
    state.shots=w.shots;state.waiting=!!w.joint;
    const point=w.body.translation();
    if(audible(point,38))this.pendingEquipment.push({cue:'springfire',point,strength:.72,object:w.body.handle,surface:'stone'});
   }
   if(!w.joint)state.waiting=false;
   if(state.waiting&&w.ready){
    state.waiting=false;
    const point=w.body.translation();
    if(audible(point,25))this.pendingEquipment.push({cue:'spring-ready',point,strength:.14,object:w.body.handle,surface:'stone'});
   }
   if(!w.joint)sample('spring',w.glove,[w.collider]);
  }
  for(const a of footmanArmor(lab).debris)if(lab.simulationTick-a.born>=4)sample('armor',a.body,a.colliders);
  for(const unit of lab.units){
   const torso=unit.get('torso');if(!torso)continue;
   const velocity=torso.body.linvel();
   if(magnitude(velocity)>1.8)sample('torso',torso.body,[torso.collider],undefined,velocity);
  }
 }
 // Bows and toy projectiles own their impact cues already. Only add the
 // shared wet entry here; a splash must not become a second ground hit.
 beginWaterVisualOnly(lab:RagdollLab,near:(point:V,range:number)=>boolean){
  if(this.world!==lab.world)this.reset(lab);
  this.before.clear();this.pendingEquipment.length=0;
  if(lab.arena!=='timber')return;
  for(const p of lab.props){
   // A cheap snapshot rejection keeps the sound-off path out of dry
   // props, body contacts, solver pairs and all recorded-bank logic.
   const q=p.current.p;
   if(Math.abs(q.y-WATER_Y)>2.0||Math.abs(q.z-creekCenter(q.x))>4.1)continue;
   this.captureWaterOnly(lab,p.body,p.colliders??[p.collider],near,p.def.name==='Heavy block'?1.45:1.13,true);
  }
 }
 captureWaterOnly(lab:RagdollLab,body:Body,cols:readonly Collider[],audible:(point:V,range:number)=>boolean,ripple=.86,ordinaryProp=false){
  if(lab.arena!=='timber'||!body.isValid()||body.isSleeping()||this.before.has(body.handle))return;
  const vel=body.linvel(),omega=body.angvel();
  if((ordinaryProp?magnitude(vel)<.21:Math.abs(vel.y)<.25)&&magnitude(omega)<.62)return;
  const p=body.worldCom();if(!audible(p,30))return;
  const probe=waterProbe(lab,p,cols);
  if(!probe||probe.y<=WATER_Y)return;
  this.before.set(body.handle,{body,colliders:cols,p,vel,omega,waterProbe:probe,waterOnly:true,ripple});
 }
 collect(lab:RagdollLab,emit:(event:GameEvent)=>void){
  if(this.world!==lab.world)return;
  for(const e of this.pendingEquipment)emit(e);
  this.pendingEquipment.length=0;
  const tick=lab.simulationTick;
  for(const m of this.before.values()){
   if(!m.body.isValid())continue;
   let state=this.status.get(m.body);
   if(!state){state={hit:-100,move:-100,ground:-100,splash:-100};this.status.set(m.body,state);}
   if(m.waterProbe&&tick-state.splash>=19){
    const after=waterProbe(lab,m.body.worldCom(),m.colliders),point=after&&creekEntry(lab,m.waterProbe,after);
    if(after&&point){
     state.splash=tick;
     const speed=(m.waterProbe.y-after.y)*60;
     const energy=Math.min(.91,.18+Math.sqrt(Math.min(110,m.body.mass())*speed)*.038);
     // Same real splash takes as feet, selected separately from gait.
     // Surface entry does not replace the physical creek-bed impact.
     emit({cue:'footstep-water',point,strength:energy,object:m.body.handle,surface:'earth',ripple:m.ripple});
    }
   }
   if(m.waterOnly)continue;
   const p=m.body.translation(),profile=modelAudioProfiles[m.model];
   const hit={energy:0,point:p,surface:'earth' as Material,tag:''};
   let grounded=false, floor:'stone'|'wood'|'scrub'|'earth'='earth';
   for(const c of m.colliders)if(c.isValid())lab.world.contactPairsWith(c,other=>{
    const b=other.parent();if(b?.handle===m.body.handle)return;
    const om=b?this.before.get(b.handle):undefined;
    const fixed=this.terrain.get(other.handle);
    const surface:Material=fixed??(om?.model&&/crate|barrel|log|woodDebris/i.test(om.model)?'wood':'stone');
    // Most solved contacts never reach this prop's audible impulse.
    // Read the other pose only if a plausible contact needs world space.
    let at:V|undefined,rot:Q|undefined,otherLinear:V|undefined;
    lab.world.contactPair(c,other,(man,flip)=>{
     const n=flip?mul(man.normal(),-1):man.normal();
     for(let k=0;k<man.numContacts();k++){
      const impulse=Math.max(0,man.contactImpulse(k));if(!(impulse>.095))continue;
      if(n.y<-.36&&!!fixed){grounded=true;floor=surface;}
      if(impulse<profile.threshold)continue;
      const local=flip?man.localContactPoint1(k):man.localContactPoint2(k);
      const contact=local?add(at??=other.translation(),rotate(local,rot??=other.rotation())):p;
      const theirs=om?vAt(om,contact):(otherLinear??=(b?.isDynamic()?b.linvel():v(0,0,0)));
      const closing=dot(sub(vAt(m,contact),theirs),n);
      // A settled contact supports mass every tick. Only a genuine
      // incoming impact earns a sound, independent of HP damage.
      if(closing<(m.model==='torso'?.95:.53))continue;
      const energy=.5*impulse*closing;
      if(energy>hit.energy){hit.energy=energy;hit.point=contact;hit.surface=surface;hit.tag=this.tags.get(other.handle)??'';}
     }
    });
   });
   if(hit.energy>.22&&tick-state.hit>=8){
    state.hit=tick;state.move=tick;
    emit({cue:profile.hit,point:hit.point,strength:strength(hit.energy),object:m.body.handle,surface:hit.surface,materialTone:true});
    if(hit.tag.includes('gate')||hit.tag.includes('waterwheel'))emit({cue:hit.tag.includes('gate')?'gate':'wheel',point:hit.point,strength:strength(hit.energy)*.58,object:m.body.handle,surface:hit.surface});
   }
   if(!grounded)continue;
   state.ground=tick;
   const speed=Math.hypot(m.vel.x,m.vel.z);
   if(tick-state.move<19||speed<.58)continue;
   const rolling=magnitude(m.omega)>1.35;
   const cue=rolling&&profile.roll?profile.roll:profile.slide;
   if(cue){state.move=tick;emit({cue,point:p,strength:Math.min(.78,.20+speed*.10),object:m.body.handle,surface:floor,materialTone:true});}
  }
 }
}
