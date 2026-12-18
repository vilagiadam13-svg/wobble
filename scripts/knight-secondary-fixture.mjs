export const knightCrossfireWaves={
 grid:{frontZ:1.86,flankerZ:2.41,middle:0,cap:330},
 timber:{frontZ:1.62,flankerZ:2.13,middle:-6,cap:710},
};
export function knightCrossfireLineup(arena){
 const {frontZ,flankerZ,middle}=knightCrossfireWaves[arena];
 return [
  {kind:'footman',team:'red',x:0,z:middle,yaw:0,seed:42},
  {kind:'plain',team:'blue',x:-.91,z:middle+frontZ,yaw:Math.atan2(.91,-frontZ),seed:167},
  {kind:'footman',team:'blue',x:.97,z:middle+flankerZ,yaw:Math.atan2(-.97,-flankerZ),seed:814},
 ];
}
export function makeSecondaryGuardObserver(lab,match){
 const attempts=[],parries=[],active=[],seen=new Map();
 const grip=()=>Math.max(...[...lab.footmanWeapons.values()].flatMap(w=>[w.sword,w.shield]).filter(i=>i.joint).map(i=>{
  const a=i.body.translation(),b=i.hand.body.translation();return Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
 }),0);
 let original,peakGrip=0,logicalGuard,prevGuard=false;
 return {
  before(){
   const f=match.fighters[0],guard=f.action==='block'?f.knightGuard:undefined;
   logicalGuard=guard===undefined?undefined:{...guard,nearest:f.targetId};
   if(f.striking)active.push(lab.simulationTick);
   if(guard&&!prevGuard){
    const key=guard.attacker+':'+guard.serial;
    if(!seen.has(key)){seen.set(key,f.targetId);attempts.push({...logicalGuard,tick:lab.simulationTick});}
   }
   prevGuard=!!guard;
   original=f.lastKnightParryTick;
  },
  after(){
   peakGrip=Math.max(peakGrip,grip());
   if(!logicalGuard||original===match.fighters[0].lastKnightParryTick||match.fighters[0].lastKnightParryTick!==lab.simulationTick)return;
   const offense=lab.footmanWeapons.get(logicalGuard.attacker),defense=lab.footmanWeapons.get(0);
   parries.push({...logicalGuard,nearestOnImpact:logicalGuard.nearest,nearest:seen.get(logicalGuard.attacker+':'+logicalGuard.serial),tick:lab.simulationTick,
    actual:!!offense&&!!defense&&match.parryOwnsClang(offense.sword,defense.shield,logicalGuard.serial),
    cue:match.frameImpacts.filter(h=>h.parry&&h.sound==='knight-parry').length,
   });
  },
  report(){return {attempts,parries,active:active.length,health:match.health,hits:match.hits,ordinaryParries:match.knightParries-parries.length,tick:lab.simulationTick,repairs:lab.integrityRepairs,peakGrip};},
 };
}
