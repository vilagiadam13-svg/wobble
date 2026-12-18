import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {footmanArmor} from '../src/footman-armor.ts';
import {TOY_CAP} from '../src/powder-juggler.ts';
import {RagdollLab,add,sub,rotate,v} from '../src/ragdoll.ts';
await RAPIER.init();
const cases=[
 {seed:42,arena:'grid',red:['powder','footman','plain'],blue:['plain','powder','footman']},
 {seed:167,arena:'grid',red:['powder','bowman','plain'],blue:['ram','fist','plain']},
 {seed:511,arena:'timber',red:['bowman','powder','footman'],blue:['powder','thunder','plain']},
 {seed:700,arena:'grid',red:['powder','powder','powder'],blue:['powder','powder','powder']},
];
const results=[],off=process.env.POWDER_OFF==='1';
for(const trial of cases){
 if(process.env.POWDER_SEED&&trial.seed!==Number(process.env.POWDER_SEED))continue;
 const lab=new RagdollLab();
 try{
  lab.reset('standing',trial.seed,true,trial.arena);
  if(process.env.TRACE_REPAIRS==='1'){
   const fn=lab.repairSeparatedRigs.bind(lab);let count=0;
   lab.repairSeparatedRigs=()=>{
    if(count<10){
     const big=lab.joints.flatMap(j=>{
      const a=add(j.a.body.translation(),rotate(j.la,j.a.body.rotation())),b=add(j.b.body.translation(),rotate(j.lb,j.b.body.rotation())),d=sub(a,b),gap=Math.hypot(d.x,d.y,d.z);
      return gap>.30?[{unit:j.a.unit,limp:lab.limpUnits.has(j.a.unit),name:j.def.name,gap}]:[];
     });
     if(big.length){count++;console.warn('LARGE_GAP',lab.simulationTick,JSON.stringify(big));}
    }
    return fn();
   };
  }
  const controllers=[],match=new BoxingMatch(lab,true),actions=new Map(),lobs=new Map();
  let aimReads=0,pathTests=0;
  const handPoint=match.powder.handPoint.bind(match.powder),clearPath=match.powder.clearPath.bind(match.powder);
  match.powder.handPoint=(...args)=>{aimReads++;return handPoint(...args);};
  match.powder.clearPath=(...args)=>{pathTests++;return clearPath(...args);};
  for(const [team,side,z] of [['red',trial.red,-2.65],['blue',trial.blue,2.65]])for(let slot=0;slot<side.length;slot++){
   const x=(slot-1)*2.1,kind=side[slot],unit=lab.addDummyAt(v(x,lab.groundHeight(x,z),z),team==='red'?0:Math.PI,trial.seed+slot*137+(team==='red'?0:977),team);
   assert.ok(unit!=null);
   controllers[unit]=new ActiveRagdollController(lab,unit);match.addFighter(unit);
   if(kind==='powder'&&!off)assert.ok(match.powder.equip(unit));
   if(kind==='bowman')assert.ok(match.bows.equip(unit));
   if(kind==='footman'||kind==='ram'){assert.ok(match.equipFootmanWeapons(unit,kind==='ram'));assert.ok(footmanArmor(lab).equip(unit,kind==='ram'));}
   if(kind==='thunder')match.equipThunder(unit);
   if(kind==='fist')match.equipFist(unit);
   lab.spreadSpawn(unit);
  }
  let peak=0,winAt=null,firstRepair=null;const pops=[];const finished=()=>match.eliminations>0&&match.teamCounts.red*match.teamCounts.blue===0;
  for(let t=0;t<1380;t++){
   match.preparePickups(null);
   for(const c of controllers)if(c){
    const i=c.unit;
    c.step({enabled:match.alive(i),recoveryEnabled:true,strength:match.power(i),idle:false,combatTarget:match.pickupTarget(i)??match.target(i),pickup:match.pickupReach(i),brawlPose:match.stance(i),defensiveLean:match.lean(i),goal:match.goal(i)});
   }
   match.beforeStep(controllers,1,null);match.capturePhysics(true);lab.step();match.afterStep(controllers);
   lab.resolveDestruction(null,false);
   for(const e of match.powder.takeEvents()){actions.set(e.cue,1+(actions.get(e.cue)??0));if(e.cue==='pop')pops.push(t);}
   if(firstRepair===null&&lab.integrityRepairs)firstRepair=t;
   for(const removed of match.removeDefeated(null,true))delete controllers[removed];
   match.bows.takeEvents();
   for(const [i,p] of match.powder.units) lobs.set(i,p.shots);
   peak=Math.max(peak,match.powder.toys.length);
   if(finished()){winAt=t;break;}
  }
  const one={...trial,health:match.health,hits:match.hits,powderHits:match.powderHits,arrowHits:match.arrowHits,actions:Object.fromEntries(actions),lobs:[...lobs.values()].reduce((a,b)=>a+b,0),peak,winAt,firstRepair,pops,repairs:lab.integrityRepairs};
  console.log('POWDER_BALANCE',JSON.stringify(one));
  console.log('POWDER_AIM_WORK',JSON.stringify({seed:trial.seed,aimReads,pathTests}));results.push(one);
  assert.ok(one.health.every(Number.isFinite)&&one.peak<=TOY_CAP);
  if(one.repairs>2)console.warn('POWDER_BALANCE_REPAIR_REVIEW',trial.seed,one.repairs,one.firstRepair);
  if(process.env.STRICT_REPAIRS==='1')assert.ok(one.repairs<=2,'small fights should not trigger cascading repairs');
  assert.ok((actions.get('pop')??0)<=(actions.get('warning')??0),'each pop requires its existing warning');
  assert.ok((actions.get('warning')??0)<=(actions.get('lob')??0)+(actions.get('drop')??0),'no unexplained extra warnings');
 } finally { lab.dispose(); }
}
if(!off&&!process.env.POWDER_SEED)assert.ok(results.filter(r=>r.lobs>0).length>=3,'launcher should find opportunities across the match sample');
if(!off&&!process.env.POWDER_SEED)assert.ok(results.some(r=>r.powderHits>0)&&results.some(r=>r.hits>r.powderHits),'both toy and close-range offense must score somewhere');
console.log('POWDER_MIXED_MATCH_AUDIT_OK');
