// Match-local state for the Knight's earned Royal Riposte.
// The combat resolver must validate a real, timed shield parry before calling
// rewardParry, and arbitrate a genuine accepted sword hit before consumeHit.
// This helper does not detect contacts, deal damage, or affect the solver.
export const RIPOSTE_WINDOW_TICKS=150; // 2.5 seconds at the existing 60Hz fixed step
export const RIPOSTE_COOLDOWN_TICKS=480;
export const RIPOSTE_BONUS_FRACTION=.20;
export const RIPOSTE_BONUS_CAP=8;
type State={sword:object|null;activatedAt:number;until:number;readyAt:number;lastParry:number;lastTick:number};
export type RiposteStatus={active:boolean;remainingTicks:number;cooldownTicks:number};
export type RiposteHit={bonus:number;consumed:boolean};
const valid=(n:number)=>Number.isSafeInteger(n)&&n>=0;
const inactive:RiposteHit={bonus:0,consumed:false};

export class RoyalRiposte{
 // Use actual rig identity, not a recycled unit slot. Match owns this instance.
 private states=new WeakMap<object,State>();

 rewardParry(rig:object,sword:object,tick:number,parrySerial:number):boolean{
  if(!valid(tick)||!valid(parrySerial)||tick>Number.MAX_SAFE_INTEGER-RIPOSTE_COOLDOWN_TICKS)return false;
  const old=this.states.get(rig);
  if(old&&(tick<old.lastTick||parrySerial<=old.lastParry))return false;
  // Record every new validated parry, even if cooldown rejects it. A caller
  // cannot replay a cooldown-era event when the cooldown eventually expires.
  if(old){old.lastTick=tick;old.lastParry=parrySerial;if(tick<old.readyAt)return false;}
  this.states.set(rig,{sword,activatedAt:tick,until:tick+RIPOSTE_WINDOW_TICKS,readyAt:tick+RIPOSTE_COOLDOWN_TICKS,lastParry:parrySerial,lastTick:tick});
  return true;
 }

 status(rig:object,sword:object|null,tick:number):RiposteStatus{
  const s=this.states.get(rig);
  if(!s||!valid(tick)||tick<s.lastTick)return {active:false,remainingTicks:0,cooldownTicks:0};
  const remaining=sword!==null&&s.sword===sword?Math.max(0,s.until-tick):0;
  return {active:remaining>0,remainingTicks:remaining,cooldownTicks:Math.max(0,s.readyAt-tick)};
 }

 // Call once for the winning damage route (HP OR armor) of a real sword hit.
 // The returned bounded additive bonus is applied by the caller only there.
 // Rejecting a miss/zero damage leaves the reward available.
 consumeHit(rig:object,sword:object,tick:number,base:number):RiposteHit{
  if(!Number.isFinite(base)||base<=0||!this.status(rig,sword,tick).active)return {...inactive};
  const s=this.states.get(rig)!;
  // A simultaneous contact in the parry solver tick is not a riposte.
  if(tick<=s.activatedAt)return {...inactive};
  s.sword=null;s.until=0;s.lastTick=tick;
  return {bonus:Math.min(RIPOSTE_BONUS_CAP,base*RIPOSTE_BONUS_FRACTION),consumed:true};
 }

 // Cancel on death, disarm, sword replacement or rig removal. Preserve the
 // cooldown for the same living rig so dropping/re-equipping is not a reset.
 cancel(rig:object,tick:number):void{
  const s=this.states.get(rig);
  if(!s||!valid(tick)||tick<s.lastTick)return;
  s.sword=null;s.until=0;s.lastTick=tick;
 }

 // Full match reset only.
 reset():void{this.states=new WeakMap();}
}
