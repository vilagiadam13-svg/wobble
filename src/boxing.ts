import {FROST_THAW_DAMAGE} from './bowman.ts';
import {fleshHit,type FleshHit} from './flesh-impact.ts';
import RAPIER from '@dimforge/rapier3d-compat';
import {PowderJugglerCombat,TOY_RANGE} from './powder-juggler.ts';
import {BowmanCombat,bowReleaseProgress,BOW_RANGE} from './bowman.ts';
import {CorpseCleanup} from './corpse-cleanup.ts';
import {FIXED_DT} from './clock.ts';
import {arenaHalf,TIMBER} from './arena-layout.ts';
import {add,sub,mul,v,rotate,inv,mulQ,MAX_DUMMIES,MAX_WEAPON_SLOTS,type V,type Part,type RagdollLab,type Team} from './ragdoll.ts';
import {SpringFist,AIM_TIME,fistKnockback,SPLASH_RADIUS,splashStrength} from './spring-fist.ts';
import {ThunderBat,GRIP_ROTATION,electricKnockback,BAT_RETREAT_DISTANCE,BAT_APPROACH_DISTANCE} from './thunder-bat.ts';
import type {ActiveRagdollController} from './active-ragdoll.ts';
import {FootmanWeapons,type FootmanItem} from './footman-weapons.ts';
import {footmanArmor} from './footman-armor.ts';
import {captureShieldContact,readShieldContact,type ShieldContactFrame} from './knight-shield-contact.ts';
import {knightCycle,knightReach,knightTiming,type KnightMove} from './knight-moves.ts';
import {PhysicalContacts,type PhysicalImpact} from './physical-contacts.ts';
import type {WobbleImpactSound} from './wobble-audio.ts';
import {applyPunchReaction} from './punch-reaction.ts';
import {applyBladeRecoil} from './blade-recoil.ts';
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
const len=(p:V)=>Math.hypot(p.x,p.y,p.z);
const bound=(p:V,max:number)=>{const n=len(p);return n>max?mul(p,max/n):p;};
const flat=(p:V)=>{const n=Math.hypot(p.x,p.z);return n>1e-6?v(p.x/n,0,p.z/n):v(0,0,1);};
const dot=(a:V,b:V)=>a.x*b.x+a.y*b.y+a.z*b.z;
export function impactDamage(impulse:number,closingSpeed:number,zone:string){
 if(!Number.isFinite(impulse)||!Number.isFinite(closingSpeed)||impulse<.35||closingSpeed<.65)return 0;
 const factor=zone==='head'?1.5:zone==='torso'?1:zone==='pelvis'?.8:.45;
 return clamp(((impulse-.35)*2.8+Math.max(0,closingSpeed-.65)*.85)*factor,0,40);
}
export type CombatAction='approach'|'guard'|'windup'|'strike'|'recover'|'block'|'dodge'|'counter'|'down';
export type Punch='jab'|'hook'|'uppercut'|'haymaker';
const punches:Punch[]=['jab','hook','uppercut','jab','haymaker'];
const BOW_DEFENSE_REACH=1.16,BOW_DEFENSE_WIND=.135,BOW_DEFENSE_ACTIVE=.18,BOW_DEFENSE_RECOVERY=.53;
const GRID_BAT_REACH_RETRY_AGE=210; // 3.5 simulated seconds loose
const timing:Record<Punch,[number,number,number]>={jab:[.16,.19,.53],hook:[.25,.25,.72],uppercut:[.23,.23,.70],haymaker:[.34,.27,.91]};
type Fighter={hp:number;phase:number;side:number;striking:boolean;hit:boolean;cooldown:number;action:CombatAction;defense:number;defenseCooldown:number;counterWindow:number;countering:boolean;dodgeSign:number;seenThreat:number;serial:number;deadAge:number;targetId:number|null;move:Punch;aim:V|null;launchDir:V|null;launchAt:number;lunge:boolean;stun:number;knightMove:KnightMove|null;knightStep:V|null;knightCycle:number;lastKnightParryTick?:number;knightGuard?:{attacker:number;serial:number;expires:number};bowDefense?:{target:number;time:number;direction:V};}
type KnightShoveFrame={i:number;j:number;serial:number;weapon:FootmanWeapons;target:Part;contact:ShieldContactFrame};
type KnightParryFrame={defender:number;attacker:number;serial:number;defense:FootmanWeapons;offense:FootmanWeapons;shieldRig:Part;strikeRig:Part;contact:ShieldContactFrame};
type CombatImpact={point:V;direction:V;power:number;electric?:boolean;springFx?:boolean;sound:WobbleImpactSound;victim?:number;parry?:boolean;directPunch?:boolean;flesh?:FleshHit};
type LooseWeapon=ThunderBat|SpringFist;
type BatGrasp={weapon:ThunderBat;hand:Part;joint:RAPIER.ImpulseJoint;until:number;floor:number;along:number;manual?:boolean};
type Candidate={attacker:number;victim:number;hand:Part;part:Part;speed:number;direction:V;weapon?:ThunderBat;fist?:SpringFist;bowDefense?:true};
export class BoxingMatch{
 fighters:Fighter[]=[];hits=0;blocks=0;dodgeAttempts=0;blockAttempts=0;counters=0;defensiveReactions=0;lastDamage=0;lastImpulse=0;lastSpeed=0;lastZone='';winner:number|null=null;winningTeam:Team|null=null;finished=false;private pending:Candidate[]=[];private thunderDischarges:{point:V;power:number;direction:V}[]=[];private impactAudio:CombatImpact[]=[];private lab:RagdollLab;private corpseCleanup:CorpseCleanup;
 powder:PowderJugglerCombat;powderHits=0;
 bows:BowmanCombat;arrowHits=0;bowDefenseAttempts=0;bowDefenseHits=0;
 private physical=new PhysicalContacts();private knightShoves:KnightShoveFrame[]=[];private knightGuardFrames:KnightParryFrame[]=[];knightGuardAttempts=0;knightParries=0;knightRiposteGrants=0;knightRiposteHits=0;knightShoveHits=0;knightSteelHits=0;ramCharges=0;ramHits=0;ramBlocks=0;private physicalEnabled=false;private scored=new Set<number>();physicalHits=0;
 private readonly elevatedPickupFloors=new Map<number,number>();
 private continuous:boolean;eliminations=0;electricHits=0;batHits=0;fistHits=0;parries=0;splashHits=0;parryAttempts=0;impactSerial=0;launches=0;heavyHits=0;comboAttempts=0;staggerEvents=0;repositions=0;moveCounts:Record<Punch,number>={jab:0,hook:0,uppercut:0,haymaker:0};lastImpact:CombatImpact|null=null;private serialSeed=0;pickups=0;private pickupClaims=new Map<number,LooseWeapon>();private roamClock=0;private roamPlans=new Map<number,{goal:V|null;until:number}>();
 private readonly batGrasps=new Map<number,BatGrasp>();
 private opponentPoseTick:number|null=null;
 private readonly opponentPelves:V[]=[];
 private readonly opponentTorsos:V[]=[];
 private readonly opponentDistances=new Float64Array(MAX_DUMMIES*MAX_DUMMIES);
 private readonly opponentDistanceStamps=new Uint32Array(MAX_DUMMIES*MAX_DUMMIES);
 private opponentDistanceStamp=0;
 private readonly enableKnightParry:boolean;
 private readonly parriedSwordClang=new WeakMap<FootmanItem,{shield:FootmanItem;serial:number}>();
 constructor(lab:RagdollLab,continuous=false,enableKnightParry=continuous){this.enableKnightParry=enableKnightParry;this.lab=lab;this.bows=new BowmanCombat(lab);this.powder=new PowderJugglerCombat(lab);this.corpseCleanup=new CorpseCleanup(lab.sceneSeed);this.continuous=continuous;for(let i=0;i<lab.units.length;i++)if(lab.units[i].size)this.addFighter(i);}
 addFighter(i:number){if(!this.lab.units[i]?.size)return;delete this.opponentPelves[i];delete this.opponentTorsos[i];if(this.opponentPoseTick!==null)this.advanceOpponentDistanceStamp();this.fighters[i]={hp:100,phase:i*.27,side:i%2,striking:false,hit:false,cooldown:0,action:'approach',defense:0,defenseCooldown:0,counterWindow:0,countering:false,dodgeSign:i%2?1:-1,seenThreat:-1,serial:0,deadAge:0,targetId:null,move:punches[(i+this.serialSeed++)%punches.length],aim:null,launchDir:null,launchAt:-1,lunge:false,stun:0,knightMove:null,knightStep:null,knightCycle:i%3};this.finished=false;this.winner=null;this.winningTeam=null;for(const f of this.fighters)if(f){f.targetId=null;f.seenThreat=-1;}}
 equipFootmanWeapons(i:number,ram=false){if(!this.alive(i)||this.lab.weapons.has(i)||this.lab.fists.has(i)||this.lab.footmanWeapons.has(i))return null;const w=new FootmanWeapons(this.lab,i,ram);this.lab.footmanWeapons.set(i,w);return w;}
 returnReleasedBow(part:Part,controllers:readonly ActiveRagdollController[]){
  return this.bows.returnReleasedBow(part,i=>{
   const f=this.fighters[i],c=controllers[i];
   if(!this.alive(i)||f.stun>0||f.striking||f.action==='windup'||!c||c.state!=='balancing'||c.tiltDegrees>=38||c.footGroundMask===0)return false;
   return !this.lab.weapons.get(i)?.joint&&!this.lab.fists.get(i)?.joint&&!this.lab.footmanWeapons.has(i)&&!this.powder.units.has(i);
  });
 }
 returnReleasedFootman(part:Part,controllers:readonly ActiveRagdollController[]){
  const i=part.unit,kit=this.lab.footmanWeapons.get(i),f=this.fighters[i],c=controllers[i];
  if(!kit||kit.ram||!this.alive(i)||f.stun>0||f.striking||f.action==='windup'||!c||c.state!=='balancing'||c.footGroundMask===0||c.tiltDegrees>=38)return null;
  const item=part.body===kit.sword.body?kit.sword:part.body===kit.shield.body?kit.shield:null;
  return item?.tryRegrip()?item:null;
 }
 // A deliberate release can pass a real loose bat to an unoccupied
 // right hand, without relying on the autonomous pickup planner.
 returnReleasedThunder(part:Part,controllers:readonly ActiveRagdollController[]):false|'taking'|'mounted'{
  const w=this.lab.weapons.get(part.unit);
  if(!w||w.body!==part.body||w.joint||!w.body.isValid())return false;
  const point=w.body.translation(),v0=w.body.linvel(),q=w.body.rotation(),matches:{i:number;gap:number;arm:Part;at:V}[]=[];
  for(const c of controllers){
   if(!c||!this.canReceiveLooseGear(c,w))continue;
   const i=c.unit,arm=this.lab.get('right hand',i),at=arm.body.translation(),gap=len(sub(point,at));
   if(gap>.22||len(sub(v0,arm.body.linvel()))>1.65||!this.clearBatGraspRay(i,w,at,point))continue;
   matches.push({i,gap,arm,at});
  }
  matches.sort((a,b)=>a.gap-b.gap||a.i-b.i);
  const a=matches[0],b=matches[1];
  if(!a||b&&b.gap-a.gap<.035)return false;
  const {i,arm,at}=a,goal=mulQ(arm.body.rotation(),GRIP_ROTATION);
  // Don't pull a loose weapon out of another hand or leave two grips.
  for(const [owner,g] of this.batGrasps)if(g.weapon===w){
   if(g.manual&&owner!==i)return false;
   this.endBatGrasp(owner);
  }
  for(const [owner,item] of this.pickupClaims)if(item===w)this.pickupClaims.delete(owner);
  if(Math.abs(mulQ(goal,inv(q)).w)>=.94&&this.clearBatGrip(i,w,point,at,goal,[.25,.5,.75,1]))
   return this.commitPickup(i,w,true)?'mounted':false;
  if(this.lab.gravity<=1||this.batGrasps.has(i))return false;
  const floor=this.lab.supportHeight(at.x,at.z,at.y+.12);
  const joint=this.lab.world.createImpulseJoint(RAPIER.JointData.spring(.025,295,18,v(0,0,0),v(0,0,0)),arm.body,w.body,true);
  joint.setContactsEnabled(false);
  this.batGrasps.set(i,{weapon:w,hand:arm,joint,until:this.lab.simulationTick+84,floor,along:0,manual:true});
  return 'taking';
 }
 returnReleasedSpring(part:Part,controllers:readonly ActiveRagdollController[]){
  const w=this.lab.fists.get(part.unit);
  if(!w||(part.body!==w.body&&part.body!==w.glove)||w.joint||!w.body.isValid()||!w.glove.isValid()||
   w.age>0||w.extension>=.12)return false;
  const point=w.body.translation(),v0=w.body.linvel(),v1=w.glove.linvel(),q=w.body.rotation();
  const matches:{i:number;gap:number}[]=[];
  for(const c of controllers){
   if(!c||!this.canReceiveLooseGear(c,w)||this.batGrasps.has(c.unit))continue;
   const i=c.unit,h=this.lab.get('right hand',i).body,at=h.translation(),goal=h.rotation(),delta=sub(point,at),gap=len(delta),velocity=h.linvel();
   if(gap>.20||len(sub(v0,velocity))>1.55||len(sub(v1,velocity))>1.55||Math.abs(mulQ(goal,inv(q)).w)<.95)continue;
   const clear=(other:RAPIER.Collider)=>!other.isSensor()&&other.parent()?.handle!==w.body.handle&&other.parent()?.handle!==w.glove.handle&&this.lab.rigOwnerOfCollider(other.handle)!==i;
   if(gap>.04&&this.lab.world.castRay(new RAPIER.Ray(at,mul(delta,1/gap)),gap-.025,true,undefined,undefined,undefined,undefined,clear))continue;
   if(this.clearSpringGrip(w,point,at,q,goal,clear))matches.push({i,gap});
  }
  matches.sort((a,b)=>a.gap-b.gap||a.i-b.i);
  const a=matches[0],b=matches[1];
  if(!a||b&&b.gap-a.gap<.035||!this.commitPickup(a.i,w,true))return false;
  for(const [owner,item] of this.pickupClaims)if(item===w)this.pickupClaims.delete(owner);
  return true;
 }
 private clearSpringGrip(w:SpringFist,origin:V,hand:V,q:ReturnType<typeof mulQ>,goal:ReturnType<typeof mulQ>,clear:(c:RAPIER.Collider)=>boolean){
  const sign=q.x*goal.x+q.y*goal.y+q.z*goal.z+q.w*goal.w<0?-1:1;
  const gloveLocal=rotate(sub(w.glove.translation(),origin),inv(q)),gloveRotation=mulQ(inv(q),w.glove.rotation());
  for(const t of [.25,.5,.75,1]){
   const k=t*sign;
   const mix={x:q.x*(1-t)+goal.x*k,y:q.y*(1-t)+goal.y*k,z:q.z*(1-t)+goal.z*k,w:q.w*(1-t)+goal.w*k};
   const length=Math.hypot(mix.x,mix.y,mix.z,mix.w);if(!length)return false;
   mix.x/=length;mix.y/=length;mix.z/=length;mix.w/=length;
   const p=add(origin,mul(sub(hand,origin),t));
   const glove=add(p,rotate(gloveLocal,mix)),gq=mulQ(mix,gloveRotation);
   if(this.lab.world.intersectionWithShape(p,mix,w.housingCollider.shape,undefined,undefined,undefined,w.body,clear)||
      this.lab.world.intersectionWithShape(glove,gq,w.collider.shape,undefined,undefined,undefined,w.glove,clear))return false;
  }
  return true;
 }
 private canReceiveLooseGear(c:ActiveRagdollController,w:LooseWeapon){
  const i=c.unit,f=this.fighters[i];
  return this.alive(i)&&f.stun<=0&&!f.striking&&f.action!=='windup'&&c.state==='balancing'&&c.footGroundMask!==0&&
   c.tiltDegrees<38&&this.displacedGear(i,w,true)!==false&&!this.lab.footmanWeapons.has(i)&&!this.bows.hasBow(i)&&!this.powder.units.has(i);
 }
 advanceManualBatHandoffs(controllers:readonly ActiveRagdollController[],held:Part|null,enabled:boolean,strength:number){
  if(!this.batGrasps.size)return 0;
  let mounted=0;
  for(const [i,g] of this.batGrasps){
   if(!g.manual)continue;
   const c=controllers[i];
   if(!enabled||this.lab.gravity<=1||!c||!this.canReceiveLooseGear(c,g.weapon)||this.lab.units[i]?.get('right hand')!==g.hand||
     g.weapon.joint||!g.weapon.body.isValid()||!g.joint.isValid()||this.lab.simulationTick>=g.until||
     held?.unit===i||held?.body===g.weapon.body){this.endBatGrasp(i);continue;}
   const point=g.weapon.body.translation(),hand=g.hand.body.translation();
   if(len(sub(point,hand))>.49||!this.clearBatGraspRay(i,g.weapon,hand,point)){this.endBatGrasp(i);continue;}
   if(this.tryPickup(i,g.weapon,strength,true))mounted++;
  }
  return mounted;
 }
 equipThunder(i:number){if(!this.alive(i)||this.lab.weapons.has(i)||this.lab.fists.has(i)||this.lab.footmanWeapons.has(i))return null;const bat=new ThunderBat(this.lab,i);this.lab.weapons.set(i,bat);return bat;}
 equipFist(i:number){if(!this.alive(i)||this.lab.weapons.has(i)||this.lab.fists.has(i)||this.lab.footmanWeapons.has(i))return null;const w=new SpringFist(this.lab,i);this.lab.fists.set(i,w);return w;}
 spawnLoose(kind:'thunder'|'fist',position?:V,yaw=0){
  let i=MAX_DUMMIES;while(i<MAX_WEAPON_SLOTS&&(this.lab.weapons.has(i)||this.lab.fists.has(i)))i++;
  const p=position??this.lab.findObjectSpot();if(i===MAX_WEAPON_SLOTS||!p)return null;
  if(kind==='thunder'){const w=new ThunderBat(this.lab,i,p,yaw);this.lab.weapons.set(i,w);return w;}
  const w=new SpringFist(this.lab,i,p,yaw);this.lab.fists.set(i,w);return w;
 }
 // An uncommitted grip is not an equipped weapon and cannot attack.
 private endBatGrasp(i:number){
  const g=this.batGrasps.get(i);if(!g)return;
  if(g.joint.isValid())this.lab.world.removeImpulseJoint(g.joint,true);
  this.batGrasps.delete(i);
 }
 private endBatGrasps(keepManual=false){for(const [i,g] of this.batGrasps)if(!keepManual||!g.manual)this.endBatGrasp(i);}
 // Choose pickups only when an enemy is not in immediate striking range.
 // Reserve real grips first; all other claims are still recomputed from
 // current loose bodies and can never displace a player grab.
 preparePickups(held?:Part|null){
  this.pickupClaims.clear();this.elevatedPickupFloors.clear();if(!this.continuous||this.finished){this.endBatGrasps(true);return;}
  const taken=this.batGrasps.size?new Set<ThunderBat>():null;
  for(const [i,g] of this.batGrasps){
   if(g.manual){taken!.add(g.weapon);this.pickupClaims.set(i,g.weapon);continue;}
   if(!this.alive(i)||this.fighters[i].stun>0||this.lab.gravity<=1||this.lab.units[i]?.get('right hand')!==g.hand||
     g.weapon.joint||!g.weapon.body.isValid()||!g.joint.isValid()||this.lab.simulationTick>=g.until||
     held?.unit===i||held?.body===g.weapon.body){this.endBatGrasp(i);continue;}
   const q=g.weapon.body.translation(),t=this.target(i),hand=g.hand.body.translation();
   const anchor=add(q,mul(g.weapon.axis,g.along));
   if(!t||Math.hypot(t.x-q.x,t.z-q.z)<2.5||len(sub(hand,anchor))>.49||!this.clearBatGraspRay(i,g.weapon,hand,anchor)){this.endBatGrasp(i);continue;}
   taken!.add(g.weapon);this.pickupClaims.set(i,g.weapon);
  }
  const items:{w:LooseWeapon;q:V;deck?:number}[]=[];
  const consider=(w:LooseWeapon)=>{
   if((w instanceof ThunderBat&&taken?.has(w))||w.joint||w.body===held?.body||w instanceof SpringFist&&w.glove===held?.body||!(len(w.body.linvel())<1.6))return;
   if(w instanceof SpringFist&&!(w.age<=0&&w.extension<.12))return;
   const q=w.body.translation();
   if(q.y<1.2){items.push({w,q});return;}
   // A resting prop on an elevated walkable board is low relative to the
   // same physical support, not to the arena's zero plane. No airborne
   // or roof pickup, and this exception is only for a loose Thunder Bat.
   if(this.lab.arena!=='timber'||!(w instanceof ThunderBat))return;
   const deck=this.lab.supportHeight(q.x,q.z,q.y+.12);
   if(deck-this.lab.groundHeight(q.x,q.z)>.55&&q.y>=deck-.035&&q.y-deck<.24)items.push({w,q,deck});
  };
  for(const w of this.lab.weapons.values())consider(w);
  for(const w of this.lab.fists.values())consider(w);
  // No free equipment means no candidate can produce a claim. With
  // actual loose gear, all fighters see the same pre-solver positions.
  if(!items.length)return;
  const options:{i:number;w:LooseWeapon;cost:number;deck?:number}[]=[];
  for(let i=0;i<this.fighters.length;i++){
   const f=this.fighters[i];if(!this.alive(i)||f.stun>0||held?.unit===i)continue;
   const own=this.lab.weapons.get(i)??this.lab.fists.get(i);if(own?.joint||this.lab.footmanWeapons.get(i)?.sword.joint||this.bows.hasBow(i)||this.powder.units.has(i))continue;
   const p=this.lab.get('pelvis',i).body.translation(),t=this.target(i);if(!t||Math.hypot(t.x-p.x,t.z-p.z)<3.0)continue;
   let currentDeck:number|undefined,foeDeck:number|undefined;
   for(const {w,q,deck} of items){if(own&&own!==w)continue;const d=Math.hypot(q.x-p.x,q.z-p.z);
    if(d>4||Math.hypot(t.x-q.x,t.z-q.z)<2.5||d>Math.hypot(t.x-p.x,t.z-p.z)*.85)continue;
    // Do not lure a fighter under a deck toward a handle it cannot reach.
    if(deck!==undefined){
     if(d>1.35)continue;
     currentDeck??=this.lab.supportHeight(p.x,p.z,p.y-.45);
     if(Math.abs(deck-currentDeck)>.23||Math.abs(p.y-deck-1.10)>.45)continue;
     // A short preparation step before descending is not a detour in a
     // same-level fight. Leave the established route in place when the
     // bat is ahead in the line of descent rather than to the side/back.
     foeDeck??=this.lab.supportHeight(t.x,t.z,t.y-.80);
     if(deck-foeDeck<.45||((q.x-p.x)*(t.x-p.x)+(q.z-p.z)*(t.z-p.z))>.02)continue;
     if(!this.hasDeckPickupCorridor(p,q,deck))continue;
    }
    options.push({i,w,cost:d,deck});
   }
  }
  options.sort((a,b)=>a.cost-b.cost||a.i-b.i);const claimed=new Set<LooseWeapon>();
  for(const a of options)if(!claimed.has(a.w)&&!this.pickupClaims.has(a.i)){this.pickupClaims.set(a.i,a.w);claimed.add(a.w);if(a.deck!==undefined)this.elevatedPickupFloors.set(a.i,a.deck);}
 }
 private hasDeckPickupCorridor(from:V,to:V,deck:number){
  const dx=to.x-from.x,dz=to.z-from.z,n=Math.hypot(dx,dz);
  // Leave footroom along the actual nearby platform, not just under the
  // center point. A raised prop beyond an edge or slope is still ignored.
  const rx=n>.01?dz/n*.40:.40,rz=n>.01?-dx/n*.40:0;
  for(const t of [0,.5,1])for(const side of [-1,1]){
   const h=this.lab.supportHeight(from.x+dx*t+rx*side,from.z+dz*t+rz*side,deck+.14);
   if(Math.abs(h-deck)>.11)return false;
  }
  return true;
 }
 prepareRoam(enabled:boolean,held?:Part|null){
  this.roamClock+=FIXED_DT;
  if(!enabled){this.roamPlans.clear();return;}
  for(let i=0;i<this.fighters.length;i++){
   if(!this.alive(i)||this.opponent(i)!==null||held?.unit===i){this.roamPlans.delete(i);continue;}
   const p=this.lab.get('pelvis',i).body.translation(),plan=this.roamPlans.get(i);
   if(plan&&this.roamClock<plan.until&&(!plan.goal||Math.hypot(p.x-plan.goal.x,p.z-plan.goal.z)>.85))continue;
   if(!plan||plan.goal){this.roamPlans.set(i,{goal:null,until:this.roamClock+1.6+(i%5)*.51});continue;}
   const angle=this.roamClock*.63+i*2.39996;let dest=v(clamp(p.x+Math.sin(angle)*2.6,-(arenaHalf(this.lab.arena)-3.5),arenaHalf(this.lab.arena)-3.5),0,clamp(p.z+Math.cos(angle)*2.6,-(arenaHalf(this.lab.arena)-3.5),arenaHalf(this.lab.arena)-3.5));
   // Occasionally approach a living ally, leaving comfortable personal space.
   const ally=this.fighters.findIndex((f,j)=>j!==i&&this.alive(j)&&!this.lab.enemies(i,j));
   if(ally>=0&&Math.sin(angle)>.2){const a=this.lab.get('pelvis',ally).body.translation(),away=flat(sub(p,a));dest=v(clamp(a.x+away.x*1.65,-(arenaHalf(this.lab.arena)-3.5),arenaHalf(this.lab.arena)-3.5),0,clamp(a.z+away.z*1.65,-(arenaHalf(this.lab.arena)-3.5),arenaHalf(this.lab.arena)-3.5));}
   this.roamPlans.set(i,{goal:dest,until:this.roamClock+6.5});
  }
 }
 roamGoal(i:number){return this.roamPlans.get(i)?.goal??null;}
 // Start with ordinary ground fights. An equipped roster, pickup,
 // gallery traversal and special fighter roles retain their proven path.
 usePlainTimberContacts(i:number){
  if(this.lab.arena!=='timber'||!this.continuous||this.finished||this.lab.footmanWeapons.size||this.lab.weapons.size||
   this.lab.fists.size||this.bows.units.size||this.powder.units.size)return false;
  const j=this.opponent(i);if(j===null)return false;
  const a=this.opponentPelvis(i),b=this.opponentPelvis(j);
  return a.y-this.lab.groundHeight(a.x,a.z)<1.65&&b.y-this.lab.groundHeight(b.x,b.z)<1.65;
 }
 pickupTarget(i:number):V|null{return this.pickupClaims.get(i)?.body.translation()??null;}
 pickupReach(i:number):V|null{if(this.batGrasps.has(i))return null;const q=this.pickupTarget(i);if(!q)return null;const p=this.lab.get('pelvis',i).body.translation();return Math.hypot(q.x-p.x,q.z-p.z)<.66?q:null;}
 private clearBatGraspRay(i:number,w:ThunderBat,hand:V,grip:V){
  const gap=sub(grip,hand),d=len(gap);
  return d<.04||!this.lab.world.castRay(new RAPIER.Ray(hand,mul(gap,1/d)),d-.025,true,undefined,undefined,undefined,w.body,
   c=>!c.isSensor()&&this.lab.rigOwnerOfCollider(c.handle)!==i);
 }
 private clearBatGrip(i:number,w:ThunderBat,origin:V,hand:V,goal:ReturnType<typeof mulQ>,samples:readonly number[]=[.5,1]){
  const q=w.body.rotation(),sign=q.x*goal.x+q.y*goal.y+q.z*goal.z+q.w*goal.w<0?-1:1;
  for(const t of samples){
   const k=t*sign;
   const mix={x:q.x*(1-t)+goal.x*k,y:q.y*(1-t)+goal.y*k,z:q.z*(1-t)+goal.z*k,w:q.w*(1-t)+goal.w*k};
   const length=Math.hypot(mix.x,mix.y,mix.z,mix.w);if(!length)return false;
   mix.x/=length;mix.y/=length;mix.z/=length;mix.w/=length;
   const p=add(origin,mul(sub(hand,origin),t));
   for(const c of [w.collider,w.handleCollider]){
    const local=c.translationWrtParent(),rotation=c.rotationWrtParent();if(!local||!rotation)return false;
    if(this.lab.world.intersectionWithShape(add(p,rotate(local,mix)),mulQ(mix,rotation),c.shape,undefined,undefined,undefined,w.body,
      other=>!other.isSensor()&&this.lab.rigOwnerOfCollider(other.handle)!==i))return false;
   }
  }
  return true;
 }
 private tryPickup(i:number,w:LooseWeapon,strength:number,supported=false){
  const torso=this.lab.get('torso',i),hand=this.lab.get('right hand',i),q=w.body.translation(),grasp=this.batGrasps.get(i);
  if(grasp){
   const h=add(torso.body.translation(),rotate(v(.27,-.55,.44),torso.body.rotation()));
   h.y=Math.max(h.y,grasp.floor+(grasp.manual?1.12:.52));
   this.pullHand(hand,torso,h,200*strength,360,22);
   // Slide along the actual handle only after clearing the floor.
   if(grasp.along!==0&&q.y>grasp.floor+.22){
    grasp.along=Math.sign(grasp.along)*Math.max(0,Math.abs(grasp.along)-.014);
    grasp.joint.setAnchor2(v(0,grasp.along,0));
   }
  }
  const sampleIncoming=this.lab.arena==='grid'&&!grasp&&w instanceof ThunderBat&&w.looseAgeTicks>=GRID_BAT_REACH_RETRY_AGE;
  if(!grasp&&!sampleIncoming)this.pullHand(hand,torso,q,330*strength,560,26);
  const handPoint=hand.body.translation(),gap=len(sub(q,handPoint));
  if(!grasp&&w instanceof ThunderBat&&supported&&gap<=.50&&len(sub(w.body.linvel(),hand.body.linvel()))<2.1&&this.lab.gravity>1){
   const axis=w.axis,along=clamp(dot(sub(handPoint,q),axis),-.12,.30);
   const closest=add(q,mul(axis,along)),floor=this.lab.supportHeight(q.x,q.z,q.y+.12);
   const alignment=Math.abs(mulQ(mulQ(hand.body.rotation(),GRIP_ROTATION),inv(w.body.rotation())).w);
   if(len(sub(closest,handPoint))<=.215&&q.y-floor<.27&&(gap>.22||alignment<.94)&&this.clearBatGraspRay(i,w,handPoint,closest)){
    // Catch only a visible, already-reachable handle with one short
    // reciprocal spring. Ground and scenery collisions stay in the solver.
    const j=this.lab.world.createImpulseJoint(RAPIER.JointData.spring(.025,295,18,v(0,0,0),v(0,along,0)),hand.body,w.body,true);
    j.setContactsEnabled(false);
    this.batGrasps.set(i,{weapon:w,hand,joint:j,until:this.lab.simulationTick+84,floor,along});
    return false;
   }
  }
  // On level Grid ground the closer, measured pickup samples incoming
  // motion before the reach impulse. Sloped Timber retains its proven
  // timing, and the final seated grip always checks post-impulse speed.
  if(sampleIncoming)this.pullHand(hand,torso,q,330*strength,560,26);
  if(gap>.22)return false;
  const relativeSpeed=len(sub(w.body.linvel(),hand.body.linvel()));
  // Align the actual grip using a bounded angular impulse before attaching.
  const goal=w instanceof ThunderBat?mulQ(hand.body.rotation(),GRIP_ROTATION):hand.body.rotation();
  const error=mulQ(goal,inv(w.body.rotation())),sign=error.w<0?-1:1;
  const omega=w.body.angvel(),target=bound(v(error.x*sign*12,error.y*sign*12,error.z*sign*12),6);
  const delta=bound(sub(target,omega),5),frame=mulQ(w.body.rotation(),w.body.principalInertiaLocalFrame()),local=rotate(delta,inv(frame)),I=w.body.principalInertia();
  const impulse=bound(rotate(v(local.x*I.x,local.y*I.y,local.z*I.z),frame),.25*strength);
  w.body.applyTorqueImpulse(impulse,true);torso.body.applyTorqueImpulse(mul(impulse,-1),true);
  if(Math.abs(error.w)<.94||relativeSpeed>2.5||grasp&&(q.y<grasp.floor+.32||grasp.along!==0||gap>.18||Math.abs(error.w)<.96||!(w instanceof ThunderBat)||!this.clearBatGrip(i,w,q,handPoint,goal)))return false;
  this.endBatGrasp(i);
  return this.commitPickup(i,w,grasp?.manual===true);
 }
 // A deliberate pass may replace a detached item, never a mounted grip.
 // Reuse the incoming item's loot slot when possible, keeping both bodies.
 private displacedGear(i:number,w:LooseWeapon,manual:boolean):{weapon:LooseWeapon;slot:number}|null|false{
  const a=this.lab.weapons.get(i),b=this.lab.fists.get(i);
  if(a&&b)return false;
  const equipped=a??b;if(!equipped||equipped===w)return null;
  if(!manual||equipped.joint||!equipped.body.isValid()||
     equipped instanceof SpringFist&&(!equipped.glove.isValid()||equipped.age>0||equipped.extension>=.12))return false;
  // The old piece must already be clear of the Wobbler before its
  // former-owner collision exclusion is removed.
  const torso=this.lab.get('torso',i).body.translation();
  if(len(sub(equipped.body.translation(),torso))<1.6||
     equipped instanceof SpringFist&&len(sub(equipped.glove.translation(),torso))<1.6)return false;
  const slot=w.owner>=MAX_DUMMIES&&w.owner<MAX_WEAPON_SLOTS?w.owner:this.freeLootSlot();
  return slot>=MAX_WEAPON_SLOTS?false:{weapon:equipped,slot};
 }
 private commitPickup(i:number,w:LooseWeapon,manual=false){
  const old=w.owner,home=w instanceof ThunderBat?this.lab.weapons:this.lab.fists;
  if(home.get(old)!==w)return false;
  const displaced=this.displacedGear(i,w,manual);
  if(displaced===false||!w.attach(i))return false;
  home.delete(old);
  if(displaced)this.rehomeLooseWeapon(i,displaced.weapon,displaced.slot);
  if(w instanceof ThunderBat)this.lab.weapons.set(i,w);else this.lab.fists.set(i,w);
  this.pickupClaims.delete(i);this.pickups++;const f=this.fighters[i];f.phase=0;f.hit=false;f.launchDir=null;f.aim=null;f.action='guard';return true;
 }
 power(i:number){const f=this.fighters[i];return this.continuous&&f&&f.stun>0?clamp(.24+(1-f.stun/.65)*.32,.24,.56):1;}
 stance(i:number):'ready'|'engaged'|'stagger'|null{const f=this.fighters[i];if(!this.continuous||!f||!this.alive(i))return null;if(f.stun>0)return 'stagger';if(this.powder.units.has(i))return this.powder.units.get(i)!.wind>0?'engaged':null;if(this.bows.hasBow(i))return this.bows.units.get(i)!.draw>0?'engaged':null;if(this.pickupClaims.has(i))return 'ready';const target=this.target(i);if(!target)return this.lab.weapons.get(i)?.joint||this.lab.fists.get(i)?.joint||this.lab.footmanWeapons.get(i)?.sword.joint?'ready':null;const torso=this.lab.get('torso',i),p=torso.body.translation(),delta=sub(target,p),facing=flat(rotate(v(0,0,1),torso.body.rotation()));if(Math.hypot(delta.x,delta.z)>(this.lab.weapons.get(i)?.joint?2.16:this.lab.fists.get(i)?.joint?2.70:1.72)||dot(flat(delta),facing)<.45)return 'ready';return f.action==='approach'||f.action==='guard'||f.action==='down'?'ready':'engaged';}
 get teamCounts(){const counts={red:0,blue:0,neutral:0};for(let i=0;i<this.fighters.length;i++)if(this.alive(i))counts[this.lab.team(i)??'neutral']++;return counts;}
 private updateWinner(){const survivors=this.fighters.map((f,i)=>f&&this.alive(i)?i:-1).filter(i=>i>=0);const first=survivors[0],team=first===undefined?null:this.lab.team(first);const oneSide=survivors.length<=1||team!==null&&survivors.every(i=>this.lab.team(i)===team);this.finished=this.fighters.length>=2&&oneSide;this.winner=this.finished&&survivors.length===1?first:null;this.winningTeam=this.finished?team:null;}
 get living(){return this.fighters.reduce((n,f,i)=>n+(f&&this.alive(i)?1:0),0);}
 // Dropped bats and fist rigs have no support well below either map.
 // Free only that unreachable equipment, not valid floor loot or live grabs.
 retireLostEquipment(held:Part|null=null){
  if(this.lab.weapons.size===0&&this.lab.fists.size===0&&this.lab.footmanWeapons.size===0)return 0;
  let removed=0;
  const forget=(w:LooseWeapon)=>{for(const [i,g] of this.batGrasps)if(g.weapon===w)this.endBatGrasp(i);for(const [i,claim] of this.pickupClaims)if(claim===w)this.pickupClaims.delete(i);};
  for(const [slot,w] of this.lab.weapons){
   if(w.joint||held?.body===w.body||w.current.p.y>=-8||w.body.linvel().y>0)continue;
   forget(w);this.lab.unregisterWeaponCollider(w.collider);this.lab.unregisterWeaponCollider(w.handleCollider);
   if(w.body.isValid())this.lab.world.removeRigidBody(w.body);
   this.lab.weapons.delete(slot);removed++;
  }
  for(const [slot,w] of this.lab.fists){
   if(w.joint||held?.body===w.body||held?.body===w.glove||w.current.p.y>=-8||w.gloveCurrent.p.y>=-8||w.body.linvel().y>0||w.glove.linvel().y>0)continue;
   forget(w);this.lab.unregisterWeaponCollider(w.collider);this.lab.unregisterWeaponCollider(w.housingCollider);
   w.dispose();this.lab.fists.delete(slot);removed++;
  }
  if(this.lab.gravity>0)for(const kit of this.lab.footmanWeapons.values())for(const item of [kit.sword,kit.shield]){
   if(!item.available||item.joint||held?.body===item.body||item.current.p.y>=-8||item.body.linvel().y>0)continue;
   // Keep the other half of the Knight's kit and the original owner.
   // Only the detached piece already lost below the arena is freed.
   item.dispose();removed++;
  }
  return removed;
 }
 removeDefeated(held:number|null=null,enabled=true){
  const dead:{unit:number;age:number}[]=[];
  for(let i=0;i<this.fighters.length;i++){const f=this.fighters[i];if(f&&f.hp<=0&&this.lab.units[i]?.size)dead.push({unit:i,age:f.deadAge});}
  const removed=this.corpseCleanup.step(this.lab,dead,held,enabled,i=>this.preserveDropped(i));
  for(const i of removed){this.endBatGrasp(i);this.pickupClaims.delete(i);this.roamPlans.delete(i);}
  return removed;
 }
 // Rehome the same rigid weapon, keeping velocity, charge and spring state.
 // If the loose-item pool is full, defer this corpse rather than delete loot.
 private freeLootSlot(){let slot=MAX_DUMMIES;while(slot<MAX_WEAPON_SLOTS&&(this.lab.weapons.has(slot)||this.lab.fists.has(slot)))slot++;return slot;}
 private rehomeLooseWeapon(i:number,w:LooseWeapon,slot:number){
  const colliders=w instanceof ThunderBat?[w.collider,w.handleCollider]:[w.collider,w.housingCollider];
  for(const c of colliders){this.lab.unregisterWeaponCollider(c);c.setCollisionGroups((0x4000<<16)|0xffff);}
  w.owner=slot;
  if(w instanceof ThunderBat){this.lab.weapons.delete(i);this.lab.weapons.set(slot,w);}
  else{this.lab.fists.delete(i);this.lab.fists.set(slot,w);}
 }
 private preserveDropped(i:number){
  const w=this.lab.weapons.get(i)??this.lab.fists.get(i);if(!w)return true;if(w.joint)return false;
  const slot=this.freeLootSlot();if(slot===MAX_WEAPON_SLOTS)return false;this.rehomeLooseWeapon(i,w,slot);return true;
 }
 get actions(){return this.fighters.filter((f,i)=>f&&this.alive(i)).map(f=>f.action);}
 lean(i:number):V|null{const f=this.fighters[i],t=this.target(i);if(!f||!t||f.action!=='dodge'||f.defense<=0)return null;const dir=flat(sub(t,this.lab.get('torso',i).body.translation()));return v(dir.z*f.dodgeSign*.30,0,-dir.x*f.dodgeSign*.30);}
 get health(){return Array.from({length:this.lab.units.length},(_,i)=>this.lab.units[i]?.size?(this.fighters[i]?.hp??100):-1);}
 alive(i:number){return !!this.lab.units[i]?.size&&(this.fighters[i]?.hp??0)>0;}
 // The editor's command phase runs synchronously before Rapier solves.
 // Reuse only raw pelvis positions within it. Teams, health, committed
 // attack locks and the exact nearest/tie logic still read live state.
 withOpponentPosePhase(commands:()=>void){
  if(this.opponentPoseTick!==null){commands();return;}
  this.opponentPoseTick=this.lab.simulationTick;this.opponentPelves.length=0;this.opponentTorsos.length=0;this.advanceOpponentDistanceStamp();
  try{commands();}finally{this.opponentPoseTick=null;this.opponentPelves.length=0;this.opponentTorsos.length=0;}
 }
 private advanceOpponentDistanceStamp(){
  if(++this.opponentDistanceStamp===0xffffffff){this.opponentDistanceStamps.fill(0);this.opponentDistanceStamp=1;}
 }
 // Cache directional pairs only inside the command phase. Ranking still
 // scans currently eligible enemies, including an opponent who is newly
 // unavailable. It never caches a selected target or a defense decision.
 private opponentDistance(i:number,j:number,p:V){
  if(this.opponentPoseTick!==this.lab.simulationTick){
   const q=this.opponentPelvis(j);return Math.hypot(q.x-p.x,q.z-p.z,(q.y-p.y)*1.5);
  }
  const key=i*MAX_DUMMIES+j,stamp=this.opponentDistanceStamp;
  if(this.opponentDistanceStamps[key]===stamp)return this.opponentDistances[key];
  const q=this.opponentPelvis(j),d=Math.hypot(q.x-p.x,q.z-p.z,(q.y-p.y)*1.5);
  this.opponentDistanceStamps[key]=stamp;this.opponentDistances[key]=d;return d;
 }
 private opponentPelvis(i:number){
  if(this.opponentPoseTick!==this.lab.simulationTick)return this.lab.get('pelvis',i).body.translation();
  return this.opponentPelves[i]??=this.lab.get('pelvis',i).body.translation();
 }
 opponent(i:number){if((this.finished&&!this.continuous)||!this.alive(i))return null;
  const f=this.fighters[i],locked=f.targetId;
  if(f.knightMove&&f.launchDir&&locked!==null&&this.alive(locked)&&this.lab.enemies(i,locked))return locked;
  let best=Infinity,other:number|null=null;const p=this.opponentPelvis(i);for(let j=0;j<this.fighters.length;j++){if(!this.lab.enemies(i,j)||!this.alive(j))continue;const d=this.opponentDistance(i,j,p);if(d<best){best=d;other=j;}}return other;}
 target(i:number,faceCommitted=false){
  const f=this.fighters[i],kit=this.lab.footmanWeapons.get(i);
  if(faceCommitted&&kit?.ram&&kit.shield.joint&&f?.action==='strike'&&f.launchDir)return add(this.lab.get('torso',i).body.translation(),mul(f.launchDir,3));
  const j=this.opponent(i);if(j===null)return null;
  if(this.opponentPoseTick!==this.lab.simulationTick)return this.lab.get('torso',j).body.translation();
  // Target snapshots are valid only before this synchronous solver step.
  return this.opponentTorsos[j]??=this.lab.get('torso',j).body.translation();
 }
 private navigationFloor(p:V,clearance:number,y:number){
  return this.lab.arena==='timber'&&this.lab.staticColliders.length&&p.y-y>clearance+1.05?this.lab.supportHeight(p.x,p.z,p.y-clearance):y;
 }
 goal(i:number):V|null{if(this.batGrasps.has(i))return null;const pickup=this.pickupTarget(i);if(pickup){
 const p=this.lab.get('pelvis',i).body.translation(),d=Math.hypot(p.x-pickup.x,p.z-pickup.z);
 if(d<.48)return null;
 if(this.lab.arena==='timber'&&this.pickupClaims.get(i) instanceof ThunderBat){
  const approach=flat(sub(pickup,p)),side=Math.min(.40,Math.max(0,d-.45));
  const deck=this.elevatedPickupFloors.get(i);
  if(deck!==undefined)return v(pickup.x,deck,pickup.z);
  return v(pickup.x-approach.z*side,0,pickup.z+approach.x*side);
 }
 return v(pickup.x,0,pickup.z);
 }const t=this.target(i);if(!t)return this.roamGoal(i);const p=this.lab.get('pelvis',i).body.translation(),d=Math.hypot(t.x-p.x,t.z-p.z);
  const ownGround=this.lab.groundHeight(p.x,p.z),targetGround=this.lab.groundHeight(t.x,t.z);
  const ownFloor=this.navigationFloor(p,.45,ownGround),targetFloor=this.navigationFloor(t,.80,targetGround);
  const elevated=ownFloor-ownGround>.45||targetFloor-targetGround>.45;
  const targetGoal=v(t.x,elevated?targetFloor:0,t.z);
  if(this.continuous&&this.fighters[i].stun>0)return null;
  if(elevated&&Math.abs(ownFloor-targetFloor)>.65)return targetGoal;
  if(!this.continuous)return d>1.0?targetGoal:null;
  const f=this.fighters[i];if(f.stun>0)return null;
  if(this.powder.units.has(i)){
   const state=this.powder.units.get(i)!;
   if(state.wind>0)return null;
   return d>TOY_RANGE-.55?targetGoal:null;
  }
  if(this.bows.hasBow(i)){
   const bow=this.bows.units.get(i)!;
   if(f.bowDefense&&f.bowDefense.time<BOW_DEFENSE_WIND+BOW_DEFENSE_ACTIVE)return null;
   if(d<2.1&&!elevated){const away=flat(sub(p,t)),dest=add(p,mul(away,1.42));return v(clamp(dest.x,-(arenaHalf(this.lab.arena)-2),arenaHalf(this.lab.arena)-2),ownFloor,clamp(dest.z,-(arenaHalf(this.lab.arena)-2),arenaHalf(this.lab.arena)-2));}
   if(d>BOW_RANGE-.65||d>4.5&&bow.draw===0&&bow.cooldown===0)return targetGoal;
   // Reuse ordinary route planning until a real line of sight reopens.
   // The nearest target may have changed since the last bow step.
   if(bow.laneUntil>0){
    const target=this.opponent(i);
    if(target!==null&&this.bows.wantsClearLane(i,this.lab.get('torso',target)))return targetGoal;
   }
   return null;
  }
  const fist=this.lab.fists.get(i);if(fist?.joint){if(fist.outgoing)return null;if(d<1.38){if(elevated)return null;const away=flat(sub(p,t)),dest=add(p,mul(away,1.35));return v(clamp(dest.x,-(arenaHalf(this.lab.arena)-2),arenaHalf(this.lab.arena)-2),0,clamp(dest.z,-(arenaHalf(this.lab.arena)-2),arenaHalf(this.lab.arena)-2));}return d>2.08?targetGoal:null;}
  if(this.lab.weapons.get(i)?.joint){if(f.action==='block'&&f.defense>0)return null;if(d<BAT_RETREAT_DISTANCE){if(elevated)return null;const dir=flat(sub(t,p));const dest=add(p,mul(dir,-1.15));return v(clamp(dest.x,-(arenaHalf(this.lab.arena)-2),arenaHalf(this.lab.arena)-2),0,clamp(dest.z,-(arenaHalf(this.lab.arena)-2),arenaHalf(this.lab.arena)-2));}return d>BAT_APPROACH_DISTANCE?targetGoal:null;}
  const shield=this.lab.footmanWeapons.get(i);
  if(shield?.ram&&shield.shield.joint){
   if(f.knightMove==='shove')return f.action==='strike'&&f.launchDir&&!f.hit?v(p.x+f.launchDir.x*1.35,ownFloor,p.z+f.launchDir.z*1.35):null;
   if(f.cooldown>0&&d<1.38&&!elevated){const away=flat(sub(p,t));return v(p.x+away.x*.75,ownFloor,p.z+away.z*.75);}
   return d>1.92?targetGoal:null;
  }
  if(this.lab.footmanWeapons.get(i)?.sword.joint){
   if(f.action==='dodge'&&f.defense>0)return f.knightStep;
   if(f.knightMove==='shove'&&f.action==='strike'&&d>.60){
    const toward=flat(sub(t,p));return v(p.x+toward.x*.85,ownFloor,p.z+toward.z*.85);
   }
   // Finish one fixed, grounded attack step, not a homing run.
   if(f.knightMove!=='shove'&&f.action==='strike'&&!f.hit&&f.knightStep)return f.knightStep;
   if(f.knightMove&&f.action!=='approach')return null;
   // Slow down near blade range; move through the usual grounded gait.
   const move=knightCycle[f.knightCycle%knightCycle.length];
   return d>(move==='thrust'?1.66:1.42)?targetGoal:null;
  }
  if(f.defense>0&&d<1.38)return null;
  if(!elevated&&f.action==='recover'&&f.serial%3===2&&d> .83&&d<1.55){const dir=flat(sub(t,p)),side=f.side?1:-1;return v(clamp(p.x+dir.z*side*.98-dir.x*.20,-(arenaHalf(this.lab.arena)-2),arenaHalf(this.lab.arena)-2),0,clamp(p.z-dir.x*side*.98-dir.z*.20,-(arenaHalf(this.lab.arena)-2),arenaHalf(this.lab.arena)-2));}
  // Actual backward steps at clinch range; body keeps facing the opponent.
  if(d<.76){if(elevated)return null;const dir=flat(sub(t,p));const dest=add(p,mul(dir,-1.15));return v(clamp(dest.x,-(arenaHalf(this.lab.arena)-2),arenaHalf(this.lab.arena)-2),0,clamp(dest.z,-(arenaHalf(this.lab.arena)-2),arenaHalf(this.lab.arena)-2));}
  return d>1.19?targetGoal:null;
 }
 private beginMove(f:Fighter,i:number){f.serial++;f.side=1-f.side;f.move=punches[(f.serial+i*2)%punches.length];f.aim=null;f.launchDir=null;f.hit=false;f.lunge=false;f.countering=false;}
 private hop(i:number,dir:V,strength:number){
  const feet=['left foot','right foot'].map(n=>this.lab.get(n,i));const g=this.lab.ground;if(!g||this.lab.gravity<.1)return false;
  let grounded=false;for(const foot of feet)this.lab.world.contactPair(foot.collider,g,m=>{if(m.numSolverContacts()>0)grounded=true;});if(!grounded)return false;
  // Deliberate arcade ground-reaction impulse, distributed by body mass. No teleportation.
  const velocity=v(dir.x*1.18*strength,1.10*strength,dir.z*1.18*strength);
  for(const p of this.lab.units[i].values())p.body.applyImpulse(mul(velocity,p.body.mass()),true);
  this.launches++;return true;
 }
 private pullHand(hand:Part,torso:Part,target:V,cap:number,kp:number,kd:number){
  const error=sub(target,hand.body.translation()),vel=sub(hand.body.linvel(),torso.body.linvel());
  const impulse=mul(bound(sub(mul(error,kp),mul(vel,kd)),cap),FIXED_DT);
  hand.body.applyImpulse(impulse,true);torso.body.applyImpulse(mul(impulse,-1),true);
 }
 private drawBow(i:number,draw:number,strength:number,release=0){
  const torso=this.lab.get('torso',i),q=torso.body.rotation(),p=torso.body.translation(),n=Math.min(1,draw*2.7);
  const a=this.lab.get('left hand',i),b=this.lab.get('right hand',i);
  this.pullHand(a,torso,add(p,rotate(v(-.30,-.04,.44+.25*n),q)),130*strength,280,16);
  // A locked elbow can let the drawn bow ride behind the jerkin on
  // a stumble. Bring the supporting forearm back around the left side.
  const bowForearm=this.lab.get('left forearm',i);
  const localBow=rotate(sub(a.body.translation(),p),inv(q));
  if(localBow.z<.32){
   const help=clamp((.32-localBow.z)/.49,0,1);
   this.pullHand(bowForearm,torso,add(p,rotate(v(-.46,.01,.40),q)),76*strength*help,185,12);
  }
  // Raise and tuck the draw palm as tension builds. Preserve the
  // established reachable shoulder arc and bounded reaction impulses.
  const tuck=.095*n*(1-release),lift=.065*n*(1-release);
  const palm=v(.04+.16*n+.11*release-tuck,-.16+.14*n-.035*release+lift,.46-.34*n-.34*release);
  this.pullHand(b,torso,add(p,rotate(palm,q)),(release>0?136:105)*strength,release>0?325:260,16);
  // Down-facing drawing palm. Preserve the physical orientation at the wrist
  // with bounded torque rather than rotating the rendered hand independently.
  const current=rotate(v(0,-1,0),b.body.rotation()),desired=rotate(v(-.72,-.63,.18),q);
  const axis=v(current.y*desired.z-current.z*desired.y,current.z*desired.x-current.x*desired.z,current.x*desired.y-current.y*desired.x);
  const torque=bound(sub(mul(axis,.14*strength),mul(b.body.angvel(),.008)),.11);
  b.body.applyTorqueImpulse(torque,true);torso.body.applyTorqueImpulse(mul(torque,-1),true);
 }
 contactColliderGeometry(){return this.physicalEnabled?this.physical.colliderGeometry(this.lab):undefined;}
 capturePhysics(enabled=true){
  this.physicalEnabled=enabled;this.scored.clear();this.knightShoves.length=0;this.knightGuardFrames.length=0;if(!enabled)return;
  this.physical.capture(this.lab);
  if(this.enableKnightParry)for(const [defender,defense] of this.lab.footmanWeapons){
   const f=this.fighters[defender],guard=f?.knightGuard;
   if(!guard||(f.action!=='dodge'&&f.action!=='block')||guard.expires<this.lab.simulationTick||!defense.shield.joint||!this.alive(defender))continue;
   const {attacker,serial}=guard,offense=this.lab.footmanWeapons.get(attacker),opponent=this.fighters[attacker];
   if(!offense?.sword.joint||!offense.sword.committedEdge||!opponent?.striking||opponent.hit||opponent.serial!==serial||
     !this.alive(attacker)||!this.lab.enemies(defender,attacker))continue;
   if(len(sub(defense.shield.collider.translation(),offense.sword.collider.translation()))>2)continue;
   const contact=captureShieldContact(this.lab.world,defense.shield.collider,offense.sword.collider,this.lab.simulationTick,true);
   if(contact)this.knightGuardFrames.push({defender,attacker,serial,defense,offense,shieldRig:this.lab.get('pelvis',defender),strikeRig:this.lab.get('pelvis',attacker),contact});
  }
  for(const [i,weapon] of this.lab.footmanWeapons){
   const f=this.fighters[i],j=f?.targetId;
   if(!f?.striking||f.knightMove!=='shove'||f.hit||!weapon.shield.joint||j==null||!this.alive(i)||!this.alive(j)||!this.lab.enemies(i,j))continue;
   const source=weapon.shield.collider,target=this.lab.get('pelvis',j);
   const p=source.translation(),q=target.body.translation();if(Math.hypot(p.x-q.x,p.z-q.z)>1.65)continue;
   const other=this.lab.footmanWeapons.get(j);
   const impacts=[...[...this.lab.units[j].values()].map(part=>part.collider),...footmanArmor(this.lab).attached(j).flatMap(piece=>piece.colliders)];
   if(other?.shield.joint)impacts.push(other.shield.collider);
   for(const c of impacts){const t=c.translation();if(len(sub(t,p))>1.2)continue;
    const contact=captureShieldContact(this.lab.world,source,c,this.lab.simulationTick,true);
    if(contact)this.knightShoves.push({i,j,serial:f.serial,weapon,target,contact});
   }
  }
 }
 clearAI(){this.powder.cancel();this.bows.cancel();for(const w of this.lab.footmanWeapons.values())w.sword.committedEdge=false;this.roamPlans.clear();this.pickupClaims.clear();this.endBatGrasps();this.pending=[];for(const f of this.fighters)if(f){f.striking=false;f.action='guard';f.phase=0;f.launchDir=null;f.hit=false;f.knightMove=null;f.knightStep=null;f.knightGuard=undefined;f.bowDefense=undefined;f.defense=0;}}
 manualStep(){this.powder.cancel();this.bows.cancel();for(const w of this.lab.footmanWeapons.values())w.sword.committedEdge=false;this.roamPlans.clear();this.pickupClaims.clear();this.endBatGrasps(true);this.pending=[];for(const f of this.fighters)if(f){f.stun=Math.max(0,f.stun-FIXED_DT);f.striking=false;f.knightGuard=undefined;f.bowDefense=undefined;f.cooldown=Math.max(0,f.cooldown-FIXED_DT);}}
 beforeStep(controllers:ActiveRagdollController[],strength=1,held:number|null=null){
  this.pending=[];for(const f of this.fighters)if(f)f.stun=Math.max(0,f.stun-FIXED_DT);
  for(const [i,w] of this.lab.weapons){w.turnOffset=0;if(!w.joint)continue;if(!this.alive(i)){w.drop();continue;}if(held!==i&&this.fighters[i].stun<=0&&controllers[i]?.state==='balancing'&&(this.finished||this.opponent(i)===null))this.carryBat(w,strength);}
  for(const [i,w] of this.lab.fists){if(!w.joint)continue;if(!this.alive(i)){w.drop();continue;}if(w.joint&&held!==i&&controllers[i]?.state==='balancing'&&this.fighters[i].stun<=0&&(this.finished||this.opponent(i)===null))this.carryFist(w,strength);}
  for(const [i,w] of this.lab.footmanWeapons){w.sword.committedEdge=false;if(!this.alive(i)){w.drop();continue;}if(held!==i&&controllers[i]?.state==='balancing'&&this.fighters[i].stun<=0&&(this.finished||this.opponent(i)===null)){const torso=this.lab.get('torso',i).body;w.drive(add(torso.translation(),rotate(v(0,0,1),torso.rotation())),strength);}}
  if(this.finished){this.powder.cancel();this.bows.cancel();this.endBatGrasps(true);return;}
  // Read a common snapshot before issuing commands: neither fighter gets a
  // one-tick advantage from array order. A defense reacts to an approaching fist.
  const snapshot=this.fighters.map(f=>({...f}));
  // Read sword windups from the common pre-step snapshot. Index by the
  // intended victim, not by nearest unit/fighter iteration order.
  let incomingSwords:Map<number,number[]>|undefined;
  if(this.enableKnightParry&&this.lab.footmanWeapons.size>1)for(const [attacker,k] of this.lab.footmanWeapons){
   const f=snapshot[attacker],victim=f?.targetId;
   if(k.ram||!k.sword.joint||victim==null||!this.alive(attacker)||!f.knightMove||f.knightMove==='shove'||f.hit||
      !this.lab.enemies(victim,attacker)||!this.isVisibleKnightWindup(f))continue;
   incomingSwords??=new Map();
   const list=incomingSwords.get(victim);if(list)list.push(attacker);else incomingSwords.set(victim,[attacker]);
  }
  const springThreat=new Map<number,number>();
  for(const [i,w] of this.lab.fists)if(w.joint&&w.aimTarget>=0&&(w.outgoing||w.ready&&w.aimTime>=AIM_TIME*.43))springThreat.set(i,w.aimTarget);
  for(let i=0;i<this.fighters.length;i++){
   const f=this.fighters[i];if(!f||!this.alive(i))continue;f.striking=false;f.cooldown=Math.max(0,f.cooldown-FIXED_DT);
   f.defenseCooldown=Math.max(0,f.defenseCooldown-FIXED_DT);f.counterWindow=Math.max(0,f.counterWindow-FIXED_DT);
   if(this.bows.frozen(i)){
    this.powder.cancelWind(i);if(this.bows.hasBow(i))this.bows.step(i,null,false,0,true);
    const w=this.lab.fists.get(i);if(w)w.aimTime=0;
    this.endBatGrasp(i);f.action='guard';f.defense=0;f.phase=0;f.knightGuard=undefined;f.knightMove=null;f.knightStep=null;f.bowDefense=undefined;f.launchDir=null;f.aim=null;f.countering=false;continue;
   }
   const j=this.opponent(i),c=controllers[i];
   if(this.batGrasps.get(i)?.manual){f.action='guard';f.phase=0;continue;}
   const powder=this.powder.units.get(i);
   if(powder){
    const torso=this.lab.get('torso',i),target=j===null?null:this.lab.get('torso',j),ahead=flat(rotate(v(0,0,1),torso.body.rotation()));
    const canAim=f.stun<=0&&!!c&&c.state==='balancing'&&c.tiltDegrees<38&&c.footGroundMask!==0&&held!==i,shots=powder.shots;
    if(held===i)this.powder.cancelWind(i);
    const interrupted=c?.state==='fallen';
    this.powder.step(i,j,canAim,target?dot(ahead,flat(sub(target.body.translation(),torso.body.translation()))):0,interrupted);
    if(powder.wind>0){
     const n=powder.wind,p=torso.body.translation(),q=torso.body.rotation(),hand=this.lab.get('right hand',i);
     this.pullHand(hand,torso,add(p,rotate(n>.76?v(.42,.18+(1-n)*.42,(n-.76)*2.1):v(.44,.16+n*.11,.28-n*.50),q)),130*strength,290,16);
    }
    if(shots!==powder.shots){f.serial++;f.striking=true;}
    f.action=f.striking?'strike':powder.wind>0?'windup':canAim?'guard':'down';continue;
   }
   const bow=this.bows.units.get(i);
   if(bow?.armed){
    const torso=this.lab.get('torso',i),target=j===null?null:this.lab.get('torso',j),ahead=flat(rotate(v(0,0,1),torso.body.rotation()));
    const canAim=f.stun<=0&&!!c&&c.state==='balancing'&&c.tiltDegrees<38&&c.footGroundMask!==0&&held!==i;
    const canDefend=f.stun<=0&&!!c&&c.state==='balancing'&&c.tiltDegrees<48&&held!==i;
    if(this.continuous&&canDefend&&this.defendBowman(i,j,f,canAim,strength)){
     this.bows.step(i,null,false,0,true);
     continue;
    }
    f.bowDefense=undefined;
    const shots=bow.shots;
    this.bows.step(i,target,canAim,target?dot(ahead,flat(sub(target.body.translation(),torso.body.translation()))):0,true);
    if(canAim&&bow.draw>0)this.drawBow(i,bow.draw,strength);
    else if(canAim){
     const phase=bowReleaseProgress(bow,this.lab.simulationTick);
     if(phase!==null)this.drawBow(i,1,strength*Math.min(1,(1-phase)*2.8),Math.sin(Math.PI*phase));
    }
    if(shots!==bow.shots){f.serial++;f.striking=true;}
    f.action=f.striking?'strike':bow.draw>0?'windup':canAim?'guard':'down';continue;
   }
   f.bowDefense=undefined;
   if(this.continuous&&f.stun>0){const w=this.lab.fists.get(i);if(w)w.aimTime=0;f.action='down';f.defense=0;f.phase=0;f.knightGuard=undefined;f.knightMove=null;f.knightStep=null;f.launchDir=null;f.aim=null;f.countering=false;continue;}
   if(j===null||!c||c.state!=='balancing'||held===i||c.tiltDegrees>55){this.endBatGrasp(i);f.action=j===null?'guard':'down';f.defense=0;f.phase=0;f.knightGuard=undefined;f.knightMove=null;f.knightStep=null;f.launchDir=null;f.countering=false;continue;}
   const claim=this.pickupClaims.get(i);if(claim&&!claim.joint){f.phase=0;f.launchDir=null;f.action='approach';if(this.pickupReach(i)||this.batGrasps.has(i))this.tryPickup(i,claim,strength,c.footGroundMask!==0);continue;}
   const torso=this.lab.get('torso',i),p=torso.body.translation(),enemy=this.lab.get('torso',j),q=enemy.body.translation(),d=Math.hypot(q.x-p.x,q.z-p.z),dir=flat(sub(q,p));
   const facing=flat(rotate(v(0,0,1),torso.body.rotation()));
   const bat=this.lab.weapons.get(i),fist=this.lab.fists.get(i),footman=this.lab.footmanWeapons.get(i);
   if(footman?.ram&&footman.shield.joint){this.fightRam(i,j,f,footman,q,dir,d,Math.abs(q.y-p.y),dot(dir,facing),strength,c);continue;}
   if(footman?.sword.joint){this.fightKnight(i,j,f,snapshot[j],footman,q,dir,d,Math.abs(q.y-p.y),dot(dir,facing),strength,c,springThreat.get(j)===i,incomingSwords?.get(i),snapshot);continue;}
   f.knightMove=null;f.knightStep=null;
   // Finish a committed swing even if body yaw or distance briefly changes.
   if(bat?.joint&&f.launchDir&&f.phase>=.16&&f.phase<.48){this.swingBat(i,j,f,bat,torso,dir,d,strength);continue;}
   if(bat?.joint&&this.guardSpring(i,f,bat,torso,strength))continue;
   if(bat?.joint&&d<1.10&&!f.launchDir){f.phase=0;f.hit=false;f.aim=null;f.action='approach';this.carryBat(bat,strength);continue;}
   if(Math.abs(q.y-p.y)>1.05||d>(bat?.joint?2.16:fist?.joint?2.70:this.continuous?1.72:1.38)||dot(dir,facing)<((bat?.joint||fist?.joint)?.15:.45)){f.phase=bat?.joint?0:i%2?-.23:0;f.aim=null;f.launchDir=null;f.hit=false;f.lunge=false;f.defense=0;f.countering=false;f.action='approach';if(bat?.joint)this.carryBat(bat,strength);if(fist?.joint){fist.aimTime=0;this.carryFist(fist,strength);}continue;}
   if(f.targetId!==j){f.targetId=j;f.seenThreat=-1;}
   if(fist?.joint){this.fireFist(i,j,f,fist,torso,dir,d,strength);continue;}
   if(bat?.joint){this.swingBat(i,j,f,bat,torso,dir,d,strength);continue;}
   // In FFA also defend against an attacker who is targeting this fighter.
   const attacking=this.continuous?snapshot.findIndex((a,k)=>a&&this.lab.enemies(i,k)&&this.alive(k)&&a.targetId===i&&a.striking&&len(sub(this.lab.get(a.side?'right hand':'left hand',k).body.translation(),p))<1.2):-1;
   const threatId=attacking>=0?attacking:j,threat=snapshot[threatId],incoming=this.lab.get(threat.side?'right hand':'left hand',threatId);
   const incomingPos=this.lab.weapons.get(threatId)?.tip??incoming.body.translation(),toMe=sub(p,incomingPos),gap=len(toMe);
   const closing=gap>1e-6?dot(sub(incoming.body.linvel(),torso.body.linvel()),mul(toMe,1/gap)):0;
   // Alternate defense choices deterministically, with a reaction threshold and
   // refractory interval so two fighters cannot remain in permanent guard.
   const telegraph=threat.action==='windup'&&threat.phase>.105&&gap<1.25;
   const incomingStrike=threat.striking&&gap<1.20&&closing>.25;
   if(f.defense<=0&&f.defenseCooldown<=0&&!f.countering&&(telegraph||incomingStrike)&&(threat.serial+threatId*100000)!==f.seenThreat){
    f.seenThreat=threat.serial+threatId*100000;f.defense=.40;f.defenseCooldown=1.35;
    f.action=(threat.serial+i)%3===1?'dodge':'block';f.dodgeSign=dot(sub(incomingPos,p),v(dir.z,0,-dir.x))>0?-1:1;
    if(f.action==='dodge')this.dodgeAttempts++;else this.blockAttempts++;
    f.phase=0;f.aim=null;f.lunge=false;f.hit=false;this.defensiveReactions++;
   }
   const right=v(dir.z,0,-dir.x);
   if(f.defense>0){
    const wasDodge=f.action==='dodge';
    // Guard is a moving physical hand target, not a damage immunity flag.
    for(const side of [-1,1]){
     const hand=this.lab.get(side<0?'left hand':'right hand',i);
     const predicted=add(incomingPos,mul(incoming.body.linvel(),.055));
     const height=clamp(predicted.y-p.y,.08,.52);
     const lateral=clamp(dot(sub(predicted,p),right),-.16,.16);
     const guard=add(p,add(mul(dir,wasDodge?.29:.46),add(mul(right,side*.13+lateral*.60),v(0,height,0))));
     this.pullHand(hand,torso,guard,wasDodge?155*strength:300*strength,560,21);
    }
    f.defense=Math.max(0,f.defense-FIXED_DT);
    if(f.defense===0){
     f.counterWindow=.50;f.action='recover';
    }
    continue;
   }
   if(this.continuous){this.brawl(i,j,f,torso,enemy,dir,d,strength,c);continue;}
   if(f.counterWindow>0&&!f.countering&&f.phase<.19){f.phase=.19;f.countering=true;f.hit=false;f.serial++;f.counterWindow=0;this.counters++;}
   f.phase+=FIXED_DT;
   if(f.phase>=.78){f.phase-=.78;f.side=1-f.side;f.hit=false;f.countering=false;f.serial++;}
   const striking=f.phase>=.19&&f.phase<(this.continuous?.42:.48)&&(!this.continuous||d>=.72);
   f.action=striking?(f.countering?'counter':'strike'):f.phase<.19?'windup':'recover';
   const hand=this.lab.get(f.side?'right hand':'left hand',i);
   const other=this.lab.get(f.side?'left hand':'right hand',i);
   const side=f.side?1:-1;
   const guard=add(p,add(mul(dir,.39),add(mul(right,-side*.25),v(0,.15,0))));
   this.pullHand(other,torso,guard,105*strength,220,16);
   const aimHead=(Math.floor((i+f.side+this.hits)/3)%3===1);
   const aim=aimHead?this.lab.get('head',j):enemy;
   const target=striking?add(aim.body.translation(),mul(dir,this.continuous?.025:.13)):add(p,add(mul(dir,f.phase<.19?.04:.36),add(mul(right,side*.30),v(0,.11,0))));
   this.pullHand(hand,torso,target,(striking?360:145)*strength,striking?700:300,striking?11:19);
   f.striking=striking;
   if(!striking||f.hit||f.cooldown>0)continue;
   for(const victim of (this.continuous?this.fighters.map((_,k)=>k).filter(k=>k!==i&&this.alive(k)):[j]))for(const name of ['head','torso','pelvis','left upper arm','right upper arm','left forearm','right forearm','left hand','right hand']){
    const part=this.lab.get(name,victim),delta=sub(part.body.translation(),hand.body.translation()),n=len(delta);
    if(n>1.15)continue;
    const rel=sub(hand.body.linvel(),part.body.linvel());
    const speed=n>1e-6?Math.max(0,dot(rel,mul(delta,1/n))):len(rel);
    this.pending.push({attacker:i,victim,hand,part,speed,direction:n>1e-6?mul(delta,1/n):dir});
   }
  }
 }
 private ramLaneOpen(weapon:FootmanWeapons,target:V){
  const origin=weapon.shield.body.translation(),delta=sub(target,origin),distance=len(delta);
  if(distance<=.28)return true;
  // A crate, a shield or a raised floor is still a physical opponent
  // to the charge. Veto only broad fixed cover across both sides of the
  // approach; a lone thin rail or the corner of a post is not enough.
  const forward=mul(delta,1/distance),right=flat(v(delta.z,0,-delta.x));
  const solid=(c:RAPIER.Collider)=>{
   if(c===this.lab.ground||c===this.lab.terrain||!c.isEnabled()||c.isSensor())return false;
   const body=c.parent();if(body&&!body.isFixed())return false;
   if(this.lab.arena!=='timber')return true;
   // On the authored map the closed gate is a known full-width barrier.
   // Preserve the established charge on uneven yards, rails and props.
   const tag=TIMBER.blocks[this.lab.staticColliders.indexOf(c)]?.tag;
   return tag==='main-gate'||tag==='gate-brace';
  };
  const covered=(side:number)=>this.lab.world.castRay(new RAPIER.Ray(add(origin,mul(right,side)),forward),distance-.09,true,
   undefined,undefined,undefined,weapon.shield.body,solid);
  return !covered(-.19)||!covered(.19);
 }
 private fightRam(i:number,j:number,f:Fighter,weapon:FootmanWeapons,target:V,dir:V,d:number,dy:number,facing:number,strength:number,c:ActiveRagdollController){
  const wind=.34,active=.44,recovery=.62;
  if(f.knightMove!=='shove'){
   if(f.cooldown>0||d>2.42||dy>.70||facing<.65||c.supportCount===0||this.lab.gravity<.1||!this.ramLaneOpen(weapon,target)){
    f.action=f.cooldown>0?'recover':'approach';weapon.drive(target,strength);return;
   }
   f.knightMove='shove';f.action='windup';f.targetId=j;f.serial++;f.phase=0;f.hit=false;f.launchDir=null;
  }
  if(f.phase>=wind+active+recovery){
   f.knightMove=null;f.launchDir=null;f.action='guard';f.cooldown=Math.max(f.cooldown,.64);weapon.drive(target,strength);return;
  }
  let phase=0;
  if(f.phase<wind){
   f.action='windup';phase=f.phase/wind-1;
   weapon.ramBraceTick=this.lab.simulationTick+1;weapon.ramBraceProgress=f.phase/wind;
  }
  else if(f.phase<wind+active&&!f.hit){
   if(!f.launchDir){
    if(c.supportCount===0||d>3.0||dy>.85||facing<.60||!this.ramLaneOpen(weapon,target)){f.phase=wind+active;return;}
    f.launchDir=dir;weapon.ramLaunchTick=this.lab.simulationTick+1;this.ramCharges++;
    this.knightWeightShift(i,dir,2.85*strength);
   }
   f.action='strike';f.striking=true;phase=(f.phase-wind)/active;
  }else{
   if(f.phase<wind+active)f.phase=wind+active;
   f.action='recover';phase=1+(f.phase-wind-active)/recovery;
  }
  weapon.driveCommitted(target,strength,'shove',phase,f.launchDir,false);
  f.phase+=FIXED_DT;
 }
 private isVisibleKnightWindup(f:Fighter){
  return f.action==='strike'||f.action==='windup'&&f.phase>.10;
 }
 private plantedSecondaryGuard(i:number,j:number,f:Fighter,weapon:FootmanWeapons,strength:number,controller:ActiveRagdollController,candidates:readonly number[]|undefined,snapshot:readonly Fighter[]){
  if(!this.enableKnightParry||!weapon.shield.joint||controller.supportCount===0||this.lab.gravity<.1||f.knightMove&&f.action!=='recover'&&!(f.action==='windup'&&f.phase<.09))return false;
  if((!candidates?.length||candidates.length===1&&candidates[0]===j)&&!(f.action==='block'&&f.knightGuard))return false;
  const tick=this.lab.simulationTick,torso=this.lab.get('torso',i).body,p=torso.translation(),facing=flat(rotate(v(0,0,1),torso.rotation()));
  const visible=(id:number)=>{
   const q=this.lab.get('torso',id).body.translation(),ahead=sub(q,p),range=Math.hypot(ahead.x,ahead.z);
   return range>=.68&&range<=2.02&&Math.abs(ahead.y)<.64&&dot(flat(ahead),facing)>=.43?{q,range}:null;
  };
  if(f.action==='block'&&f.knightGuard){
   const {attacker,serial,expires}=f.knightGuard,threat=snapshot[attacker],sword=this.lab.footmanWeapons.get(attacker)?.sword;
   if(expires>=tick&&threat?.serial===serial&&threat.targetId===i&&!threat.hit&&sword?.joint&&
      this.alive(attacker)&&this.lab.enemies(i,attacker)&&this.isVisibleKnightWindup(threat)){
    const line=visible(attacker);
    if(line){weapon.drive(line.q,strength,undefined,false,0,undefined,sword);return true;}
   }
   f.knightGuard=undefined;f.action='guard';
  }
  if(!candidates?.length||f.defenseCooldown>0||tick-(f.lastKnightParryTick??-1000)<330)return false;
  // Preserve the usual primary duel sidestep when that blade is close
  // and visible. A second sword cannot pull a Knight out of a committed swing.
  if(candidates.includes(j)&&visible(j))return false;
  let chosen:number|undefined,best=Infinity,line:V|undefined;
  for(const k of candidates){
   if(k===j)continue;
   const telegraph=snapshot[k];
   if(telegraph.action!=='windup'||f.seenThreat===telegraph.serial+k*100000)continue;
   const seen=visible(k);
   if(seen&&seen.range<best){chosen=k;best=seen.range;line=seen.q;}
  }
  if(chosen===undefined||!line)return false;
  const serial=snapshot[chosen].serial,sword=this.lab.footmanWeapons.get(chosen)?.sword;
  if(!sword?.joint)return false;
  f.action='block';f.defenseCooldown=1.5;f.knightStep=null;f.knightMove=null;f.phase=0;f.launchDir=null;
  f.seenThreat=serial+chosen*100000;
  f.knightGuard={attacker:chosen,serial,expires:tick+24};
  this.blockAttempts++;this.knightGuardAttempts++;this.defensiveReactions++;
  weapon.drive(line,strength,undefined,false,0,undefined,sword);return true;
 }
 private fightKnight(i:number,j:number,f:Fighter,threat:Fighter,weapon:FootmanWeapons,target:V,dir:V,d:number,dy:number,facing:number,strength:number,controller:ActiveRagdollController,springAiming:boolean,candidates:readonly number[]|undefined,snapshot:readonly Fighter[]){
  if(f.targetId!==j){f.targetId=j;f.seenThreat=-1;}
  const raiseShield=()=>{
   const guard=f.knightGuard, incoming=guard?.attacker===j&&guard.serial===threat.serial&&guard.expires>=this.lab.simulationTick&&
    (threat.action==='windup'||threat.action==='strike')?this.lab.footmanWeapons.get(j)?.sword:undefined;
   weapon.drive(target,strength,undefined,false,0,undefined,incoming);
  };
  if(f.action==='dodge'&&f.defense>0){
   f.defense=Math.max(0,f.defense-FIXED_DT);
   if(f.defense===0){f.knightStep=null;f.action='guard';f.cooldown=.15;}
   raiseShield();return;
  }
  const threatKey=threat.serial+j*100000;
  // Defensive footwork is an occasional response to a visible windup,
  // never immunity and never an interruption of a committed strike.
  if((!f.knightMove||f.action==='recover'||f.action==='windup'&&f.phase<.09)&&dy<(springAiming?.75:.55)&&d<(springAiming?2.52:1.85)&&d>.68&&facing>.28&&
    f.defenseCooldown<=0&&(springAiming||threat.action==='windup'&&threat.phase>.10)&&f.seenThreat!==threatKey){
   const p=this.lab.get('pelvis',i).body.translation(),limit=arenaHalf(this.lab.arena)-.75;
   const right=v(dir.z,0,-dir.x),hand=this.lab.get('right hand',j).body.translation();
   const side=dot(sub(hand,p),right)>0?-1:1;
   const step=(sign:number)=>add(p,add(mul(right,sign*.91),mul(dir,springAiming?.34:-.38)));
   for(const sign of [side,-side]){
    const q=step(sign),floor=this.lab.groundHeight(q.x,q.z),here=this.lab.groundHeight(p.x,p.z);
    if(Math.abs(q.x)>limit||Math.abs(q.z)>limit||Math.abs(floor-here)>.22||p.y-here>1.55)continue;
    f.knightStep=v(q.x,floor,q.z);f.dodgeSign=sign;f.seenThreat=threatKey;f.defense=.43;f.defenseCooldown=2.2;
    f.knightMove=null;f.phase=0;f.launchDir=null;f.action='dodge';this.dodgeAttempts++;this.defensiveReactions++;
    if(this.enableKnightParry&&this.lab.simulationTick-(f.lastKnightParryTick??-1000)>=330&&weapon.shield.joint&&threat.knightMove&&threat.knightMove!=='shove'&&this.lab.footmanWeapons.get(j)?.sword.joint){
     f.knightGuard={attacker:j,serial:threat.serial,expires:this.lab.simulationTick+23};
     this.knightGuardAttempts++;
    }
    // One small supported weight transfer, followed by the normal
    // obstacle-aware gait toward the fixed sidestep goal.
    if(controller.supportCount>0&&this.lab.gravity>.1)this.knightWeightShift(i,flat(sub(q,p)),.55*strength);
    raiseShield();return;
   }
  }
  if(this.plantedSecondaryGuard(i,j,f,weapon,strength,controller,candidates,snapshot))return;
  if(!f.knightMove){
   let choice=knightCycle[f.knightCycle%knightCycle.length];
   if(choice==='shove'&&!weapon.shield.joint)choice='slash';
   if(f.cooldown>0||dy>1.05||d>knightReach[choice]+.10||facing<.34){
    f.action=f.cooldown>0?'guard':'approach';weapon.drive(target,strength);return;
   }
   f.knightMove=choice;f.knightCycle++;f.serial++;f.phase=0;f.launchDir=null;f.knightStep=null;f.hit=false;
  }
  const move=f.knightMove,[wind,strike,recover]=knightTiming[move];
  if(move==='shove'&&!weapon.shield.joint){f.knightMove=null;f.launchDir=null;f.action='recover';f.cooldown=.13;return;}
  if(f.phase>=wind+strike+recover){
   f.knightMove=null;f.launchDir=null;f.action='guard';f.cooldown=.09;weapon.drive(target,strength);return;
  }
  // Give the anticipation time to read, then keep the attack line for
  // the active cut and follow-through even if the opponent steps away.
  let phase=0;
  if(f.phase<wind){f.action='windup';phase=f.phase/wind-1;}
  else if(f.phase<wind+strike){
   f.action='strike';f.striking=true;weapon.sword.committedEdge=move!=='shove';
   if(!f.launchDir){
    // Put the blade on the opponent's line at launch, then keep it
    // locked when they dodge. A planted fighter follows the sword with
    // one bounded weight transfer, not an airborne pull toward a target.
    f.launchDir=dir;
    if(controller.supportCount>0&&controller.state==='balancing'&&this.lab.gravity>.1&&d>.73&&dy<.55&&facing>.58&&d<knightReach[move]+.17){
     const push=move==='shove'?.56:move==='thrust'?.78:move==='slash'?.55:.39;
     this.knightWeightShift(i,dir,push*strength);
     if(move!=='shove'&&d>1.10){
      const hip=this.lab.get('pelvis',i).body.translation(),ahead=add(hip,mul(dir,move==='thrust'?1.04:.90));
      const here=this.lab.supportHeight(hip.x,hip.z,hip.y-.50),there=this.lab.supportHeight(ahead.x,ahead.z,hip.y-.50);
      const limit=arenaHalf(this.lab.arena)-1;
      if(Math.abs(there-here)<.19&&Math.abs(ahead.x)<limit&&Math.abs(ahead.z)<limit)f.knightStep=v(ahead.x,there,ahead.z);
     }
    }else if(move==='shove'&&controller.supportCount>0&&d>.61&&d<1.44&&this.lab.gravity>.1)this.knightWeightShift(i,dir,.38*strength);
   }
   phase=(f.phase-wind)/strike;
  }
  else{f.action='recover';phase=1+(f.phase-wind-strike)/recover;}
  weapon.driveCommitted(target,strength,move,phase,f.launchDir,move==='slash'&&f.knightCycle%2===0);
  f.phase+=FIXED_DT;
 }
 private knightWeightShift(i:number,dir:V,speed:number){
  for(const p of this.lab.units[i].values()){
   const gain=clamp(speed-dot(p.body.linvel(),dir),0,speed);
   p.body.applyImpulse(mul(dir,p.body.mass()*gain),true);
  }
 }
 private resolveKnightGuard(){
  if(!this.enableKnightParry||!this.physicalEnabled)return;
  for(const x of this.knightGuardFrames){
   const {attacker,defender,serial,defense,offense,shieldRig,strikeRig,contact}=x;
   const f=this.fighters[defender],enemy=this.fighters[attacker],guard=f?.knightGuard;
   if(!guard||guard.attacker!==attacker||guard.serial!==serial||!enemy?.striking||enemy.hit||enemy.serial!==serial||
     !this.alive(attacker)||!this.alive(defender)||!this.lab.enemies(defender,attacker)||
     this.lab.units[defender].get('pelvis')!==shieldRig||this.lab.units[attacker].get('pelvis')!==strikeRig||
     this.lab.footmanWeapons.get(defender)!==defense||this.lab.footmanWeapons.get(attacker)!==offense||
     !defense.shield.joint||!offense.sword.joint||!contact.source.isValid())continue;
   const hit=readShieldContact(this.lab.world,contact,this.lab.simulationTick);
   if(!hit)continue;
   // This cancels follow-through, not flesh damage already earned by a
   // separate physical contact in the same solved frame. No teleport or HP bonus.
   f.knightGuard=undefined;f.lastKnightParryTick=this.lab.simulationTick;enemy.hit=true;enemy.stun=Math.max(enemy.stun,.095);
   if(defense.sword.joint){
    defense.sword.lastParryFlashTick=this.lab.simulationTick;
    if(defense.sword.armRiposte(strikeRig,f.serial,this.lab.simulationTick))this.knightRiposteGrants++;
   }
   this.parriedSwordClang.set(offense.sword,{shield:defense.shield,serial});
   this.knightParries++;this.impactSerial++;
   this.recordImpact({point:hit.point,direction:hit.normal,power:17,sound:'knight-parry',parry:true});
  }
 }
 private resolveKnightSteel(controllers?:ActiveRagdollController[]){
  if(!this.physicalEnabled)return;
  // A shove earns exactly one reaction, after a real front-face impact
  // with pre-solver closing speed. Armor stays in charge of all wear and HP.
  const shoves=new Map<number,{entry:KnightShoveFrame;blocked:boolean;hit:NonNullable<ReturnType<typeof readShieldContact>>}>();
  for(const entry of this.knightShoves){
   const {i,j,serial,weapon,target,contact}=entry,f=this.fighters[i];
   if(!this.alive(i)||!this.alive(j)||!this.lab.enemies(i,j)||this.lab.units[j].get('pelvis')!==target||
     f.serial!==serial||f.hit||!f.striking||f.knightMove!=='shove'||this.lab.footmanWeapons.get(i)!==weapon||
     !weapon.shield.joint||!contact.source.isValid())continue;
   const hit=readShieldContact(this.lab.world,contact,this.lab.simulationTick,'shove');
   if(!hit)continue;
   if(weapon.ram&&f.launchDir&&dot(flat(hit.normal),f.launchDir)<.56)continue;
   const blocked=contact.source===this.lab.footmanWeapons.get(j)?.shield.collider,prior=shoves.get(i);
   if(!prior||weapon.ram&&blocked&&!prior.blocked||(!weapon.ram||blocked===prior.blocked)&&hit.impulse>prior.hit.impulse)shoves.set(i,{entry,hit,blocked});
  }
  for(const [i,{entry,hit,blocked}] of shoves){
   const n=flat(hit.normal),parts=[...this.lab.units[entry.j].values()],mass=parts.reduce((sum,p)=>sum+p.body.mass(),0);
   const ram=entry.weapon.ram;
   const push=ram?(blocked?13:clamp(22+hit.impulse*3.1,35,76)):clamp(12+hit.impulse*2.35,15,43);
   for(const p of parts)p.body.applyImpulse(mul(n,push*p.body.mass()/mass),true);
   this.lab.get('torso',i).body.applyImpulse(mul(n,-push*.24),true);
   const foe=this.fighters[entry.j];
   foe.stun=Math.max(foe.stun,clamp(.10+hit.impulse*.026,.13,.28));
   this.staggerEvents++;
   this.fighters[i].hit=true;this.impactSerial++;
   if(ram){
    const armored=footmanArmor(this.lab).attached(entry.j).some(piece=>piece.colliders.includes(entry.contact.source));
    const damage=blocked||armored?0:clamp(8+hit.impulse*1.15,10,24);
    if(blocked){this.ramBlocks++;this.blocks++;this.fighters[i].cooldown=.90;}
    else this.ramHits++;
    if(damage){
     this.scored.add(entry.j);foe.hp=Math.max(0,foe.hp-damage);
     this.hits++;if(damage>=18)this.heavyHits++;
     this.lastDamage=damage;this.lastImpulse=hit.impulse;this.lastSpeed=hit.closingSpeed;this.lastZone='Ram charge';
     if(foe.hp===0){this.eliminations++;this.defeat(entry.j,controllers);}
    }
    this.recordImpact({point:hit.point,direction:n,power:blocked?18:26,sound:blocked?'ram-block':'ram-hit',victim:damage?entry.j:undefined});
   }else{this.knightShoveHits++;this.recordImpact({point:hit.point,direction:n,power:19,sound:'knight-shove'});}
  }
  // Armor already proved this was real plate contact. A clang makes the
  // stopped blade readable without granting any compensating health damage.
  const hits=new Map<number,ReturnType<typeof footmanArmor>['contacts'][number]>();
  for(const h of footmanArmor(this.lab).contacts){
   const i=h.sourceUnit;if(i===null||!this.alive(i)||!this.alive(h.unit)||!this.lab.enemies(i,h.unit))continue;
   const f=this.fighters[i],w=this.lab.footmanWeapons.get(i);
   if(!f.striking||f.knightMove===null||f.knightMove==='shove'||f.hit||!w?.sword.joint||h.source!==w.sword.collider||h.impulse<1.5||h.speed<2.1)continue;
   if(h.impulse>(hits.get(i)?.impulse??0))hits.set(i,h);
  }
  for(const [i,h] of hits){
   this.fighters[i].hit=true;this.knightSteelHits++;this.impactSerial++;
   this.recordImpact({point:h.point,direction:mul(h.normal,-1),power:clamp(12+h.impulse,14,30),sound:'plate'});
  }
 }
 private brawl(i:number,j:number,f:Fighter,torso:Part,enemy:Part,dir:V,d:number,strength:number,c:ActiveRagdollController){
  let [wind,fire,period]=timing[f.move];
  if(f.counterWindow>0&&!f.countering){this.beginMove(f,i);f.move='jab';[wind,fire,period]=timing.jab;f.phase=wind-.035;f.countering=true;f.counterWindow=0;this.counters++;}
  f.phase+=FIXED_DT;
  if(f.phase>=period){
   const wasCombo=f.serial%3===1;this.beginMove(f,i);[wind,fire,period]=timing[f.move];f.phase=wasCombo?-.02:-.09;
   if(wasCombo)this.comboAttempts++;else if(f.serial%3===0)this.repositions++;
  }
  const p=torso.body.translation(),side=f.side?1:-1,right=v(dir.z,0,-dir.x),hand=this.lab.get(f.side?'right hand':'left hand',i),other=this.lab.get(f.side?'left hand':'right hand',i);
  const rest=(sign:number)=>add(p,rotate(v(sign*.43,-.72,.055),torso.body.rotation()));
  this.pullHand(other,torso,rest(-side),145*strength,310,24);
  const winding=f.phase<wind,active=!winding&&f.phase<wind+fire&&d>.63;
  f.action=active?(f.countering?'counter':'strike'):winding?'windup':'recover';f.striking=active;
  const heavy=f.move==='haymaker'||f.move==='uppercut';
  // Wide, visibly different chamber positions. Heavy attacks need time to build momentum.
  const chamber=add(p,add(mul(dir,f.move==='jab'?.12:-.14),add(mul(right,side*(f.move==='hook'||f.move==='haymaker'?.66:.34)),v(0,f.move==='uppercut'?-.29:.04,0))));
  if(winding){
   f.aim=null;
   if(f.phase<0){this.pullHand(hand,torso,rest(side),145*strength,310,24);return;}
   this.pullHand(hand,torso,chamber,190*strength,380,19);
   if(!f.lunge&&f.phase>wind*.50&&d>1.19&&d<1.68&&c.supportCount>0&&(heavy||f.serial%3===0)){f.lunge=this.hop(i,dir,strength);}
   return;
  }
  if(active&&!f.aim){
   // Commit to a world-space endpoint. A moving or ducking enemy can genuinely miss it.
   const aim=(f.move==='jab'&&f.serial%2===0)?enemy:this.lab.get('head',j);
   const target=aim.body.translation(),lead=bound(mul(aim.body.linvel(),.055),.10);
   f.aim=add(add(target,lead),mul(dir,.16));f.launchDir=dir;f.launchAt=f.phase;this.moveCounts[f.move]++;
  }
  if(active&&f.aim&&f.launchDir&&!f.hit){
   const u=clamp((f.phase-f.launchAt)/Math.max(.05,fire*.76),0,1),launch=f.launchDir,sweep=v(launch.z,0,-launch.x);
   const arc=Math.sin(Math.PI*u),offset=f.move==='hook'||f.move==='haymaker'?mul(sweep,side*(.35*(1-u)-.21*u)):v(0,0,0);
   const target=add(f.aim,add(offset,v(0,f.move==='uppercut'?-.42*(1-u)+.06*u:heavy?.12*arc:0,0)));
   // These are bounded muscle-like actuator forces; fist and torso receive opposite impulses.
   this.pullHand(hand,torso,target,(heavy?610:f.move==='hook'?520:450)*strength,heavy?1050:880,heavy?10:12);
   if(f.cooldown<=0)this.collect(i,hand,launch);
  }else{
   // Snap back after contact, even before the nominal strike window ends.
   this.pullHand(hand,torso,rest(side),190*strength,390,24);
  }
 }
 private carryFist(w:SpringFist,strength:number){
 const torso=this.lab.get('torso',w.owner),p=torso.body.translation(),q=torso.body.rotation();this.pullHand(w.hand,torso,add(p,rotate(v(.42,-.43,.20),q)),200*strength,420,24);w.steer(rotate(v(0,0,1),q),strength);
 }
 private fireFist(i:number,j:number,f:Fighter,w:SpringFist,torso:Part,dir:V,d:number,strength:number){
 const p=torso.body.translation(),right=v(dir.z,0,-dir.x),enemy=this.lab.get('torso',j),q=enemy.body.translation();
 const target=add(p,add(mul(dir,.48),add(mul(right,.15),v(0,.01,0))));
 this.pullHand(w.hand,torso,target,310*strength,620,30);
 const aimPoint=add(q,bound(mul(enemy.body.linvel(),.055),.11)),delta=sub(aimPoint,w.body.translation()),n=len(delta),aim=n>.001?mul(delta,1/n):dir;
 w.steer(aim,strength);f.side=1;
 const alignment=dot(w.axis,aim);
 if(w.aimTarget!==j){w.aimTarget=j;w.aimTime=0;}
 // Require a short alignment window; minor wobble decays rather than wipes it.
 if(w.ready&&d>=.93&&d<=2.47&&alignment>.90&&n<2.30){
  w.aimTime+=FIXED_DT;
  if(w.aimTime>=AIM_TIME){w.shotRange=d;w.minAimDot=alignment;w.fire(aim);f.serial++;}
 }else w.aimTime=w.ready&&d>=.93&&d<=2.47&&alignment>.70?Math.max(0,w.aimTime-FIXED_DT*.5):0;
 f.action=w.outgoing?'strike':w.age>0?'recover':'windup';f.striking=w.outgoing;
 if(w.outgoing)for(let k=0;k<this.fighters.length;k++)if(k!==i&&this.alive(k))for(const part of this.lab.units[k].values()){
  const m=w.contactMotion(part);if(m.distance<1.05)this.pending.push({attacker:i,victim:k,hand:w.hand,part,speed:m.speed,direction:m.direction,fist:w});
 }
 }
 private guardSpring(i:number,f:Fighter,bat:ThunderBat,torso:Part,strength:number){
  const p=torso.body.translation(),facing=flat(rotate(v(0,0,1),torso.body.rotation()));
  let threat:SpringFist|null=null,best=Infinity;
  for(const [j,w] of this.lab.fists){if(!this.lab.enemies(i,j)||!this.alive(j)||!w.joint)continue;
   const delta=sub(p,w.body.translation()),dist=len(delta);
   if(dist>3.1||dot(flat(mul(delta,-1)),facing)<.12)continue;
   const toward=dot(w.axis,mul(delta,1/Math.max(.01,dist)));
   if((w.outgoing||w.ready&&w.aimTarget===i)&&toward>.60&&dist<best){best=dist;threat=w;}
  }
  if(f.defense<=0&&f.defenseCooldown<=0&&threat){f.defense=.42;f.defenseCooldown=1.05;this.parryAttempts++;}
  if(f.defense<=0)return false;
  f.defense=Math.max(0,f.defense-FIXED_DT);f.action='block';f.striking=false;f.phase=0;f.hit=false;f.aim=null;f.launchDir=null;
  const forward=threat?flat(sub(threat.body.translation(),p)):facing,right=v(forward.z,0,-forward.x);
  this.pullHand(bat.hand,torso,add(p,add(mul(forward,.48),add(mul(right,.44),v(0,-.12,0)))),300*strength,580,26);
  // Cross the incoming path with the actual solid barrel, never an invisible shield.
  bat.steer(add(mul(right,-1),add(mul(forward,.20),v(0,.35,0))),strength,true);
  return true;
 }
 private carryBat(bat:ThunderBat,strength:number){
  const torso=this.lab.get('torso',bat.owner),q=torso.body.rotation();
  this.driveBatArm(bat,torso,flat(rotate(v(0,0,1),q)),.28,.45,-.30,strength,false);
  bat.steer(rotate(v(.18,.65,.76),q),strength);
  bat.brakeSwing(strength);
 }
 // Drive the whole arm along a shoulder-centred arc. Each segment receives
 // its own physical target; the torso takes the equal/opposite reaction at
 // the same point. The wrist no longer supplies the main swing.
 private driveBatArm(bat:ThunderBat,torso:Part,forward:V,yaw:number,reach:number,height:number,strength:number,fast:boolean){
  const right=v(forward.z,0,-forward.x),p=torso.body.translation();
  const shoulder=add(p,rotate(v(.39,.16,0),torso.body.rotation()));
  const radial=add(mul(forward,Math.cos(yaw)),mul(right,Math.sin(yaw)));
  const handGoal=add(shoulder,add(mul(radial,reach),v(0,height,0)));
  const offset=sub(handGoal,shoulder),distance=clamp(len(offset),.36,.88),axis=mul(offset,1/Math.max(.001,len(offset)));
  const a=.45,b=.47,along=(a*a-b*b+distance*distance)/(2*distance);
  const down=v(0,-1,0),perp=sub(down,mul(axis,dot(down,axis))),bend=mul(perp,1/Math.max(.01,len(perp)));
  const elbow=add(shoulder,add(mul(axis,along),mul(bend,Math.sqrt(Math.max(0,a*a-along*along)))));
  const upper=this.lab.get('right upper arm',bat.owner),fore=this.lab.get('right forearm',bat.owner);
  const targets:[Part,V,number][]=[[upper,mul(add(shoulder,elbow),.5),fast?520:235],[fore,add(elbow,mul(sub(handGoal,elbow),.40)),fast?430:195],[bat.hand,handGoal,fast?520:225]];
  const q=torso.body.linvel(),omega=torso.body.angvel();
  for(const [part,target,limit] of targets){
   const h=part.body.translation(),r=sub(h,p),spin=v(omega.y*r.z-omega.z*r.y,omega.z*r.x-omega.x*r.z,omega.x*r.y-omega.y*r.x);
   const relative=sub(part.body.linvel(),add(q,spin));
   const impulse=mul(bound(sub(mul(sub(target,h),fast?1050:560),mul(relative,fast?19:24)),limit*strength),FIXED_DT);
   part.body.applyImpulse(impulse,true);torso.body.applyImpulseAtPoint(mul(impulse,-1),h,true);
  }
  return radial;
 }
 private swingBat(i:number,j:number,f:Fighter,bat:ThunderBat,torso:Part,dir:V,d:number,strength:number){
  f.side=1;f.phase+=FIXED_DT;
  if(f.phase>=.58){f.phase=0;f.serial++;f.hit=false;f.aim=null;f.launchDir=null;}
  const hand=bat.hand,sign=f.serial%2===0?1:-1;
  const wind=.16,fire=.23,follow=.19;
  if(f.phase<0)f.phase=0;
  if(f.phase<wind){
   f.action='windup';f.striking=false;f.launchDir=null;
   const yaw=sign*1.12;
   bat.turnOffset=sign*.13;
   const axis=this.driveBatArm(bat,torso,dir,yaw,.68,.07,strength,false);
   bat.steer(add(axis,v(0,.18,0)),strength,true);
   bat.brakeSwing(strength);
  }else if(f.phase<wind+fire+follow){
   if(!f.launchDir){f.launchDir=dir;f.aim=this.lab.get('torso',j).body.translation();}
   const forward=f.launchDir;
   const u=clamp((f.phase-wind)/fire,0,1),ease=u*u*(3-2*u);
   const yaw=sign*(1.12-2.24*ease),yawRate=-sign*2.24*6*u*(1-u)/fire;
   bat.turnOffset=sign*.13*(1-2*ease);
   const axis=this.driveBatArm(bat,torso,forward,yaw,.68+.17*Math.sin(Math.PI*u),.02+.08*Math.sin(Math.PI*u),strength,true);
   // Orientation assist is secondary to the proximal arm drive.
   bat.steer(add(axis,v(0,.12,0)),strength*.85,true,v(0,yawRate*.65,0),true);
   bat.brakeSwing(strength);
   f.striking=f.phase<wind+fire+.08&&!f.hit&&d>.90;
   f.action=f.striking?'strike':'recover';
   if(f.striking&&f.cooldown<=0)for(let k=0;k<this.fighters.length;k++)if(k!==i&&this.alive(k))for(const part of this.lab.units[k].values()){
    const m=bat.contactMotion(part);if(m.distance<.65)this.pending.push({attacker:i,victim:k,hand,part,speed:m.speed,direction:m.direction,weapon:bat});
   }
  }else{f.action='recover';f.striking=false;this.carryBat(bat,strength);}
 }
 private defendBowman(i:number,opponent:number|null,f:Fighter,grounded:boolean,strength:number){
  const torso=this.lab.get('torso',i),p=torso.body.translation();
  const hand=this.lab.get('right hand',i);
  if(!f.bowDefense){
   if(!grounded||opponent===null||f.cooldown>0||!this.lab.enemies(i,opponent))return false;
   const delta=sub(this.lab.get('torso',opponent).body.translation(),p),reach=Math.hypot(delta.x,delta.z),dir=flat(delta);
   if(reach<.30||reach>BOW_DEFENSE_REACH||Math.abs(delta.y)>.65||dot(dir,flat(rotate(v(0,0,1),torso.body.rotation())))<.50)return false;
   f.bowDefense={target:opponent,time:0,direction:dir};f.hit=false;f.side=1;f.targetId=opponent;f.serial++;this.bowDefenseAttempts++;
  }
  const action=f.bowDefense;
  action.time+=FIXED_DT;
  if(action.time>=BOW_DEFENSE_RECOVERY){f.bowDefense=undefined;f.cooldown=Math.max(f.cooldown,.65);return false;}
  const elapsed=action.time,dir=action.direction,right=v(dir.z,0,-dir.x),wind=elapsed<BOW_DEFENSE_WIND;
  const impactWindow=!wind&&elapsed<BOW_DEFENSE_WIND+BOW_DEFENSE_ACTIVE;
  f.action=wind?'windup':impactWindow&&!f.hit?'strike':'recover';f.striking=impactWindow&&!f.hit;
  const reach=wind?.18:impactWindow?.80:.29,offset=wind?.40:impactWindow?.095:.29;
  const grip=add(p,add(mul(dir,reach),add(mul(right,offset),v(0,impactWindow?.025:-.06,0))));
  this.pullHand(hand,torso,grip,(impactWindow?280:135)*strength,impactWindow?550:280,impactWindow?13:18);
  if(!f.striking||!this.alive(action.target)||!this.lab.enemies(i,action.target))return true;
  const palm=hand.body.translation(),vHand=hand.body.linvel();
  for(const name of ['torso','pelvis','left hand','right hand','left forearm','right forearm','left upper arm','right upper arm']){
   const part=this.lab.get(name,action.target),delta=sub(part.body.translation(),palm),n=len(delta);
   if(n>.77||dot(delta,dir)<-.15)continue;
   const speed=Math.max(0,dot(sub(vHand,part.body.linvel()),n>.0001?mul(delta,1/n):dir));
   this.pending.push({attacker:i,victim:action.target,hand,part,speed,direction:dir,bowDefense:true});
  }
  return true;
 }
 private collect(i:number,hand:Part,dir:V){
  for(let j=0;j<this.fighters.length;j++)if(j!==i&&this.alive(j)){
   for(const part of this.lab.units[j].values()){
    const delta=sub(part.body.translation(),hand.body.translation()),n=len(delta);if(n>1.25)continue;
    const rel=sub(hand.body.linvel(),part.body.linvel()),normal=n>1e-6?mul(delta,1/n):dir;
    const speed=Math.max(0,dot(rel,normal));
    // Capture the incoming motion before solver contact, for a directional arcade recoil.
    const direction=len(rel)>.2?mul(rel,1/len(rel)):normal;
    this.pending.push({attacker:i,victim:j,hand,part,speed,direction});
   }
  }
 }
 private defeat(i:number,controllers?:ActiveRagdollController[]){
  this.endBatGrasp(i);
  this.powder.interrupt(i);
  this.bows.drop(i);
  const f=this.fighters[i];f.action='down';f.deadAge=0;this.lab.makeLimp(i);controllers?.[i]?.goLimp();this.lab.weapons.get(i)?.drop();this.lab.fists.get(i)?.drop();
 }
 private splash(attacker:number,victim:number,point:V,controllers?:ActiveRagdollController[]){
  // One bounded radial pulse, never chained by secondary victims.
  for(let k=0;k<this.fighters.length;k++){
   if(k===attacker||k===victim||!this.alive(k))continue;
   const pelvis=this.lab.get('pelvis',k),delta=sub(pelvis.body.translation(),point),distance=Math.hypot(delta.x,delta.z);
   if(Math.abs(delta.y)>1.65||distance>=SPLASH_RADIUS)continue;
   const falloff=splashStrength(distance),parts=[...this.lab.units[k].values()],mass=parts.reduce((m,p)=>m+p.body.mass(),0);
   const impulse=mul(bound(add(mul(flat(delta),.86),v(0,.48,0)),1),95+280*falloff);
   for(const p of parts)p.body.applyImpulse(mul(impulse,p.body.mass()/mass),true);
   const f=this.fighters[k];f.hp=Math.max(0,f.hp-(4+12*falloff));f.stun=Math.max(f.stun,.18+.22*falloff);this.splashHits++;
   if(f.hp===0){this.eliminations++;this.defeat(k,controllers);}
  }
 }
 private resolveParries(){
  const blocked=new Set<number>();
  for(const [i,w] of this.lab.fists){
   if(!w.wasOutgoing||w.hit||!w.joint||!this.alive(i))continue;
   for(const [k,bat] of this.lab.weapons){
    if(!this.lab.enemies(i,k)||!bat.joint||!this.alive(k))continue;
    let impulse=0;
    for(const collider of [bat.collider,bat.handleCollider])this.lab.world.contactPair(w.collider,collider,m=>{for(let n=0;n<m.numContacts();n++)impulse+=Math.max(0,m.contactImpulse(n));});
    if(impulse<.12)continue;
    // A real weapon contact wins over simultaneous body contact. No arcade
    // damage, stun or launch is awarded; the small solver reaction remains.
    w.finishHit(true);blocked.add(i);this.parries++;this.impactSerial++;
    this.recordImpact({point:w.glove.translation(),direction:mul(w.axis,-1),power:18,parry:true,sound:'steel'});
    break;
   }
  }
  return blocked;
 }
 private readonly physicalRecipients=new Set<number>();
 private readonly lastVisibleLanding=new WeakMap<Part,number>();
 private resolvePhysical(controllers?:ActiveRagdollController[]){
  if(!this.physicalEnabled)return;
  const best=new Map<number,PhysicalImpact>();
  const electrical=new Map<ThunderBat,PhysicalImpact>();
  // Neither health nor scored victims can change during the read.
  // Stop scanning victims whose reports we would immediately discard.
  const recipients=this.physicalRecipients;recipients.clear();
  for(let i=0;i<this.fighters.length;i++)if(this.alive(i)&&!this.scored.has(i))recipients.add(i);
  for(const h of this.physical.read(this.lab,recipients)){
   const i=h.part.unit;if(!this.alive(i)||this.scored.has(i))continue;
   if(h.bat?.charged&&h.impulse>=.65&&h.speed>=.8&&h.damage+1>(electrical.get(h.bat)?.damage??-1))electrical.set(h.bat,h);
   if(h.damage>(best.get(i)?.damage??0)||(h.fist?.wasOutgoing&&!h.fist.hit&&!best.has(i)))best.set(i,h);
  }
  const electrified=new Set<number>();
  for(const h of electrical.values()){
   const i=h.part.unit;if(this.scored.has(i)||electrified.has(i)||!this.alive(i)||!h.bat?.discharge(true))continue;
   electrified.add(i);
   const old=best.get(i);if(old&&old!==h)best.set(i,{...h,damage:Math.max(h.damage,old.damage)});else best.set(i,h);
  }
  for(const [i,h] of best){
   const electric=electrified.has(i);
   const spring=!!h.fist?.wasOutgoing&&!h.fist.hit;
   const base=Math.max(electric?2:0,spring?Math.min(18,h.impulse*h.speed*.15):0,h.damage);if(base<=0&&!spring)continue;
   let bonus=0;
   // Bonus is awarded only after selecting the original solved, committed
   // flesh hit. It cannot change contact arbitration, armor wear or physics.
   const sword=h.knightStrike;
   if(sword&&h.impulse>=1.8&&!electric&&!spring&&this.alive(sword.owner)&&this.lab.footmanWeapons.get(sword.owner)?.sword===sword){
    const target=this.lab.units[i]?.get('pelvis');
    if(target)bonus=sword.consumeRiposte(target,this.fighters[sword.owner].serial,this.lab.simulationTick,base);
    if(bonus>0)this.knightRiposteHits++;
   }
   const damage=base+bonus;
   this.physical.consume(h.key);
   const victim=this.fighters[i];victim.hp=Math.max(0,victim.hp-damage);
   this.physicalHits++;this.hits++;this.impactSerial++;this.lastDamage=damage;this.lastImpulse=h.impulse;this.lastSpeed=h.speed;this.lastZone=h.part.def.name;
   const point=h.part.body.translation();
   let flesh=h.knightStrike&&h.contactPoint&&!electric&&!spring
    ?fleshHit(this.lab,h.part,h.contactPoint,h.direction,h.damage,'blade'):undefined;
   if(!flesh&&h.landing&&!electric&&!spring){
    const landing=h.landing,pelvis=this.lab.units[i]?.get('pelvis'),t=this.lab.simulationTick;
    // Keep a hard body slam visible, but don't decorate repeated bounce
    // contacts from the same crash. This gate never touches damage.
    if(pelvis&&t-(this.lastVisibleLanding.get(pelvis)??-Infinity)>=36){
     flesh=fleshHit(this.lab,landing.part,landing.point,mul(landing.outward,-1),h.damage,'slam');
     if(flesh)this.lastVisibleLanding.set(pelvis,t);
    }
   }
   this.recordImpact({point,direction:h.direction,power:damage,electric,springFx:spring,sound:electric?'electric':spring?'spring':h.floor?'fall':'body',victim:i,flesh});
   if(electric||spring){
    if(electric){this.electricHits++;this.batHits++;this.thunderDischarges.push({point,power:damage,direction:h.direction});}
    if(spring&&h.fist){h.fist.finishHit();this.fistHits++;}
    const direction=bound(add(mul(flat(h.direction),.9),v(0,.35,0)),1);
    const impulse=mul(direction,spring?fistKnockback(h.impulse):electricKnockback(h.impulse));
    const parts=[...this.lab.units[i].values()],mass=parts.reduce((m,p)=>m+p.body.mass(),0);
    for(const p of parts)p.body.applyImpulse(mul(impulse,p.body.mass()/mass),true);
    victim.stun=Math.max(victim.stun,electric?1:.4);
    if(spring&&h.fist)this.splash(h.fist.owner,i,point,controllers);
   }
   // Give a clean committed blade hit a brief whole-body recoil, not
   // just a health bar change. Incidental scrapes and blocked cuts don't
   // enter this physical flesh-contact branch.
   if(h.knightStrike&&h.damage>=7&&h.impulse>=1.8&&!electric&&!spring){
    const parts=[...this.lab.units[i].values()];
    if(flesh&&footmanArmor(this.lab).attached(i).length===0)applyBladeRecoil(parts,h.part,flesh.point,h.direction,h.impulse,h.damage,victim.hp===0);
    else applyPunchReaction(parts,h.part,h.part.body.worldCom(),h.direction,h.impulse,h.damage,victim.hp===0);
    victim.stun=Math.max(victim.stun,clamp(.10+h.damage*.008,.16,.34));
    this.staggerEvents++;if(h.damage>=18)this.heavyHits++;
   }
   if(victim.hp===0){this.eliminations++;this.defeat(i,controllers);}
  }
 }
 afterStep(controllers?:ActiveRagdollController[],held?:Part|null){
  this.thunderDischarges.length=0;this.impactAudio.length=0;
  const powderHealth=[...this.powder.units.keys()].map(i=>[i,this.fighters[i]?.hp] as const);
  this.resolveCombat(controllers);this.resolveKnightGuard();this.resolveKnightSteel(controllers);this.resolvePhysical(controllers);
  this.bows.advance((_owner,part,point,direction,speed,arrow)=>{
   // The sweep already excludes the exact shooter colliders, not a recycled unit slot.
   const i=part.unit;if(!this.physicalEnabled||!this.alive(i))return;
   const f=this.fighters[i],damage=clamp(speed*(part.def.name==='head'?1.1:part.def.name==='torso'?.82:.55),5,24)*(arrow.frost?.team ? .80 : 1);
   f.hp=Math.max(0,f.hp-damage);this.arrowHits++;this.hits++;this.physicalHits++;this.impactSerial++;
   // Small visible jolt on actual flesh contact only. Use the solved
   // hit direction, keeping the local strike and the balance response separate.
   const local=clamp(speed*.10,.8,2.4),balance=clamp(speed*.115,.9,2.8);
   this.lastDamage=damage;this.lastImpulse=local+balance;this.lastSpeed=speed;this.lastZone=part.def.name;
   if(f.hp>0&&this.bows.applyChill(arrow,part,point))this.lastZone='Frost arrow';
   this.recordImpact({point,direction,power:damage,sound:'arrow',victim:i,flesh:fleshHit(this.lab,part,point,direction,damage,'arrow')});
   part.body.applyImpulseAtPoint(mul(direction,local),point,true);
   const shove=mul(direction,balance);
   this.lab.get('torso',i).body.applyImpulse(mul(shove,.66),true);
   this.lab.get('pelvis',i).body.applyImpulse(mul(shove,.34),true);
   if(f.hp===0){this.eliminations++;this.defeat(i,controllers);}
  },(i)=>{
   if(!this.physicalEnabled||!this.alive(i))return;
   const f=this.fighters[i];f.hp=Math.max(0,f.hp-FROST_THAW_DAMAGE);
   this.hits++;this.physicalHits++;this.impactSerial++;
   this.lastDamage=FROST_THAW_DAMAGE;this.lastImpulse=0;this.lastSpeed=0;this.lastZone='Frost thaw';
   if(f.hp===0){this.eliminations++;this.defeat(i,controllers);}
  });
  for(const [i,hp] of powderHealth)if(hp!==undefined&&this.fighters[i]?.hp<=hp-12)this.powder.interrupt(i);
  this.powder.advance((i,point,dir,damage,impulse)=>{
   if(!this.alive(i))return;
   const rig=[...this.lab.units[i].values()],mass=rig.reduce((a,p)=>a+p.body.mass(),0);
   for(const p of rig)p.body.applyImpulse(mul(dir,impulse*p.body.mass()/mass),true);
   // An opposing couple tips the upper body away from the contact
   // instead of sliding an otherwise rigid pose. The net shove is unchanged.
   const lean=mul(v(dir.x,0,dir.z),impulse*.057);
   this.lab.get('torso',i).body.applyImpulse(lean,true);
   this.lab.get('pelvis',i).body.applyImpulse(mul(lean,-1),true);
   if(!this.physicalEnabled||damage<.35)return;
   const f=this.fighters[i];f.hp=Math.max(0,f.hp-damage);
   if(impulse>62)f.stun=Math.max(f.stun,Math.min(.60,impulse/530));
   this.powderHits++;this.hits++;this.physicalHits++;this.impactSerial++;
   this.lastDamage=damage;this.lastImpulse=impulse;this.lastSpeed=0;this.lastZone='Powder blast';
   this.recordImpact({point,direction:dir,power:damage,sound:'powder',victim:i});
   if(damage>=12)this.powder.interrupt(i);
   if(f.hp===0){this.eliminations++;this.defeat(i,controllers);}
  });
  for(const [i] of this.bows.units){
   const state=controllers?.[i]?.state;
   if(!this.alive(i))this.bows.drop(i,held);
   else this.bows.updateDrop(i,state==='fallen'||state==='recovering',held);
  }
  this.bows.drops.step(held);
  if(this.continuous)this.updateWinner();
  this.pending=[];
 }
 private recordImpact(hit:CombatImpact){this.lastImpact=hit;this.impactAudio.push(hit);}
 get frameImpacts():readonly CombatImpact[]{return this.impactAudio;}
 // Only the exact sword/plate and already-spent attack are redundant.
 // Ordinary blocks, sword-on-sword steel, and later strikes stay audible.
 parryOwnsClang(sword:FootmanItem,shield:FootmanItem,serial:number){
  const used=this.parriedSwordClang.get(sword);
  return used?.shield===shield&&used.serial===serial;
 }
 // A frame can score multiple simultaneous contacts. Unlike lastImpact,
 // committed battery discharges cannot be overwritten by later contacts.
 forEachThunderDischarge(emit:(point:V,power:number,direction:V)=>void){
  for(const hit of this.thunderDischarges)emit(hit.point,hit.power,hit.direction);
 }
 private resolveCombat(controllers?:ActiveRagdollController[]){
  if(this.continuous){for(let i=0;i<this.fighters.length;i++){const f=this.fighters[i];if(!f||!this.lab.units[i]?.size)continue;if(f.hp>0&&this.lab.get('pelvis',i).body.translation().y< -3){f.hp=0;this.eliminations++;this.defeat(i,controllers);}if(f.hp<=0)f.deadAge+=FIXED_DT;}}
  if(this.finished)return;
  const parried=this.resolveParries();
  const best=new Map<number,{victim:number;damage:number;impulse:number;speed:number;zone:string;part:Part;direction:V;contact:V|null;weapon?:ThunderBat;fist?:SpringFist;bowDefense?:true}>();
  for(const a of this.pending){
   if(a.fist&&parried.has(a.attacker)||a.bowDefense&&!this.physicalEnabled)continue;
   let impulse=0,strongest=0,contact:V|null=null;
   this.lab.world.contactPair(a.fist?.collider??a.weapon?.collider??a.hand.collider,a.part.collider,(m,flipped)=>{
    for(let k=0;k<m.numContacts();k++){
     const j=Math.max(0,m.contactImpulse(k));impulse+=j;
     if(!a.weapon&&!a.fist&&j>strongest){
      const local=flipped?m.localContactPoint1(k):m.localContactPoint2(k);
      if(local){strongest=j;contact=add(a.part.collider.translation(),rotate(local,a.part.collider.rotation()));}
     }
    }
   });
   const damage=a.bowDefense
    ?contact&&impulse>=.8&&a.speed>=.6?clamp(impulse*.65+a.speed*1.1,2.1,8):0
    :impactDamage(impulse,a.speed,a.part.def.name);
   if(damage>(best.get(a.attacker)?.damage??0))best.set(a.attacker,{victim:a.victim,damage,impulse,speed:a.speed,zone:a.part.def.name,part:a.part,direction:a.direction,contact,weapon:a.weapon,fist:a.fist,bowDefense:a.bowDefense});
  }
  for(const [i,h] of best){
   if(!this.alive(h.victim))continue;
   const f=this.fighters[i],victim=this.fighters[h.victim];
   const electric=!!h.weapon?.discharge();if(h.weapon)this.batHits++;if(electric){this.electricHits++;this.thunderDischarges.push({point:h.part.body.translation(),power:h.damage,direction:h.direction});}if(h.fist){h.fist.finishHit();this.fistHits++;}
   if(victim.action==='block'&&/hand|forearm|upper arm/.test(h.zone))this.blocks++;
   this.scored.add(h.victim);const previousHp=victim.hp;victim.hp=Math.max(0,victim.hp-h.damage);if(previousHp>0&&victim.hp===0){this.eliminations++;victim.action='down';victim.deadAge=0;}f.hit=true;f.cooldown=.25;this.hits++;this.impactSerial++;
   this.lastDamage=h.damage;this.lastImpulse=h.impulse;this.lastSpeed=h.speed;this.lastZone=h.zone;
   if(this.continuous){
    // Bare fists already earned a real manifold point for the recoil.
    // Use that same place for the ring and sound, not the limb's midpoint.
    // Mounted gadgets keep their separately authored cue geometry.
    const point=h.contact??h.part.body.translation();
    const impact:CombatImpact={point,direction:h.direction,power:h.damage,electric,springFx:!!h.fist,sound:electric?'electric':h.fist?'spring':'body',victim:h.victim};
    if(h.contact&&!h.bowDefense){
     impact.directPunch=true;
     impact.flesh=fleshHit(this.lab,h.part,h.contact,h.direction,h.damage,'blunt',victim.action==='block');
    }
    this.recordImpact(impact);
    if(h.bowDefense){
     this.bowDefenseHits++;
     const parts=[...this.lab.units[h.victim].values()],mass=parts.reduce((m,p)=>m+p.body.mass(),0);
     const shove=mul(bound(v(h.direction.x,.16,h.direction.z),1),Math.min(48,24+h.impulse*1.25));
     for(const p of parts)p.body.applyImpulse(mul(shove,p.body.mass()/mass),true);
     this.lab.get('torso',i).body.applyImpulse(mul(shove,-.14),true);
     victim.stun=Math.max(victim.stun,.19);
    }else if(h.fist||electric||(h.impulse>=1.8&&h.damage>=7)||victim.hp===0){
     // Arcade amplification only AFTER a genuine damaging collision. It changes
     // physical velocity, never HP, and is capped to avoid explosive instability.
     const n=h.fist?bound(add(mul(flat(h.direction),.94),v(0,.34,0)),1):bound(v(h.direction.x,h.direction.y*.55+.20,h.direction.z),1);
     const total=h.fist?fistKnockback(h.impulse):electric?electricKnockback(h.impulse):Math.min(125,12+h.impulse*3.1+h.damage*1.45)*(victim.hp===0?1.12:1);
     const impulse=mul(n,total),parts=[...this.lab.units[h.victim].values()],mass=parts.reduce((m,p)=>m+p.body.mass(),0);
     // Share the recoil across the rig so the entire fighter travels, with a
     // local component retaining the twist of the contact. Arcade amplification.
     if(!h.weapon&&!h.fist){
      applyPunchReaction(parts,h.part,h.contact??h.part.body.worldCom(),h.direction,h.impulse,h.damage,victim.hp===0);
     }else{
      for(const p of parts)p.body.applyImpulse(mul(impulse,.80*p.body.mass()/mass),true);
      h.part.body.applyImpulse(mul(impulse,.20),true);
     }
     this.lab.get('torso',i).body.applyImpulse(mul(impulse,h.fist?-.055:-.22),true);
     victim.stun=Math.max(victim.stun,electric?1:clamp(.12+h.damage*.008,.16,.44));this.staggerEvents++;if(h.damage>=18)this.heavyHits++;
    }
    if(h.fist)this.splash(i,h.victim,point,controllers);
   }
   if(victim.hp===0)this.defeat(h.victim,controllers);
  }
  this.updateWinner();
  this.pending=[];
 }
}
