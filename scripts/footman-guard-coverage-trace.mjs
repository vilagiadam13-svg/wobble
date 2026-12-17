import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v,add,sub,mul} from '../src/ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {footmanArmor} from '../src/footman-armor.ts';
await RAPIER.init();
const norm=p=>Math.hypot(p.x,p.y,p.z);
const normalized=p=>mul(p,1/Math.max(1e-8,norm(p)));
const rayShield=(origin,point,shield)=>{
 const delta=sub(point,origin),distance=norm(delta);
 if(distance<1e-8)return false;
 const ray=new RAPIER.Ray(origin,normalized(delta));
 return shield.colliders.some(c=>{const t=c.castRay(ray,distance,true);return Number.isFinite(t)&&t>=0&&t<distance-.005;});
};
const stats=()=>({ticks:0,overlap:0,visible:0,blocked:0,withinReach:0,nearBlade:0,minGap:Infinity,maxTipSpeed:0,shieldImpulse:0,shieldContacts:0,armorContacts:0,wear:0,nearest:{}});
function impulse(world,col,other){
 let total=0;world.contactPair(col,other,m=>{for(let i=0;i<m.numContacts();i++)total+=Math.max(0,m.contactImpulse(i));});return total;
}
const results=[];
for(const [seedA,seedB] of [[42,167],[167,42]]){
 const lab=new RagdollLab();try{
  lab.reset('standing',42,true,'grid');
  const a=lab.addDummyAt(v(0,0,-2.5),0,seedA,'red'),b=lab.addDummyAt(v(0,0,2.5),Math.PI,seedB,'blue'),m=new BoxingMatch(lab,true),armor=footmanArmor(lab);
  const ws=[m.equipFootmanWeapons(a),m.equipFootmanWeapons(b)],cs=[new ActiveRagdollController(lab,a),new ActiveRagdollController(lab,b)];
  assert.ok(ws.every(Boolean));for(const id of [a,b])assert.ok(armor.equip(id));
  const totals=[stats(),stats()],strikes=[[],[]],current=[null,null],examples=[];
  let minTorsoDistance=Infinity,maxGrip=0,peakGap=0;
  for(let tick=0;tick<1200;tick++){
   for(const c of cs)c.step({enabled:m.alive(c.unit),strength:m.power(c.unit),goal:m.goal(c.unit),combatTarget:m.target(c.unit),brawlPose:m.stance(c.unit),defensiveLean:m.lean(c.unit)});
   m.beforeStep(cs);const before=ws.map(w=>w.sword.tip);
   m.capturePhysics();lab.step();
   minTorsoDistance=Math.min(minTorsoDistance,norm(sub(lab.get('torso',a).body.translation(),lab.get('torso',b).body.translation())));
   for(let i=0;i<2;i++){
    const attacker=ws[i],defender=ws[1-i],f=m.fighters[i],e=m.fighters[1-i],s=totals[i];
    for(const item of [attacker.sword,attacker.shield])maxGrip=Math.max(maxGrip,norm(sub(item.body.translation(),item.hand.body.translation())));
    if(f.action!=='strike'){current[i]=null;continue;}
    if(!current[i]){current[i]={start:tick+1,serial:f.serial,enemyAction:e.action,ticks:0,overlap:0,near:0,visible:0,shieldImpulse:0,minGap:Infinity};strikes[i].push(current[i]);}
    const record=current[i];s.ticks++;record.ticks++;
    if(e.action==='strike'){s.overlap++;record.overlap++;}
    const sword=attacker.sword,origin=sword.body.translation(),axis=sword.axis;
    const tipSpeed=norm(sub(sword.tip,before[i]))*60;s.maxTipSpeed=Math.max(s.maxTipSpeed,tipSpeed);
    let closest=null,best=Infinity,visible=false,reachable=false;
    for(const plate of armor.attached(1-i)){
     for(const c of plate.colliders){
      // Exact proxy projection, sampled along the existing blade center
      // line. Diagnostic only: this is not a continuous sweep or damage rule.
      for(let j=0;j<=8;j++){
       const point=add(origin,mul(axis,.134+(.955-.134)*j/8)),projection=c.projectPoint(point,true);
       if(!projection)continue;
       const gap=norm(sub(projection.point,point));
       if(gap<best){best=gap;closest={id:plate.id,point:projection.point,bladePoint:point};}
      }
      const target=c.projectPoint(origin,true)?.point;
      if(target&&norm(sub(target,origin))<=1.02){reachable=true;if(!rayShield(origin,target,defender.shield))visible=true;}
     }
    }
    if(reachable)s.withinReach++;
    if(visible){s.visible++;record.visible++;}else if(reachable)s.blocked++;
    if(closest){s.minGap=Math.min(s.minGap,best);record.minGap=Math.min(record.minGap,best);const n=s.nearest[closest.id]??{ticks:0,minGap:Infinity};n.ticks++;n.minGap=Math.min(n.minGap,best);s.nearest[closest.id]=n;if(best<.075){s.nearBlade++;record.near++;}}
    let shieldImpulse=0;for(const col of sword.colliders)for(const shield of defender.shield.colliders)shieldImpulse+=impulse(lab.world,col,shield);
    if(shieldImpulse>.01){s.shieldContacts++;s.shieldImpulse+=shieldImpulse;record.shieldImpulse+=shieldImpulse;}
    const contacts=armor.contacts.filter(h=>h.unit===1-i&&h.sourceUnit===i&&sword.colliders.some(c=>c.handle===h.source.handle));
    s.armorContacts+=contacts.length;
    if((shieldImpulse>.1||contacts.length||best<.075)&&examples.length<18)examples.push({tick:tick+1,i,phase:f.phase,enemyAction:e.action,gap:best,nearest:closest?.id,reachable,visible,shieldImpulse,tipSpeed,armorContacts:contacts.map(h=>({id:h.id,impulse:h.impulse,speed:h.speed}))});
   }
   m.afterStep(cs);lab.resolveDestruction();peakGap=Math.max(peakGap,lab.currentGap);
   if(m.finished)break;
  }
  for(let i=0;i<2;i++)totals[i].wear=armor.pieces(1-i).reduce((n,p)=>n+p.damage,0);
  const report={seedA,seedB,totals,strikes:strikes.map(s=>s.slice(0,24)),examples,minTorsoDistance,maxGrip,peakGap,repairs:lab.integrityRepairs,hits:m.hits,health:m.health};
  assert.ok(totals.every(t=>t.ticks>0&&Number.isFinite(t.minGap)),'actual strike diagnostics recorded');results.push(report);
 }finally{lab.dispose();}
}
console.log('FOOTMAN_GUARD_COVERAGE',JSON.stringify(results));
