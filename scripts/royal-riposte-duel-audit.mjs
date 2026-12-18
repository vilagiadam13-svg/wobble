import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import { RagdollLab, v, sub } from '../src/ragdoll.ts';
import { ActiveRagdollController } from '../src/active-ragdoll.ts';
import { BoxingMatch } from '../src/boxing.ts';
import { footmanArmor } from '../src/footman-armor.ts';
import { knightGrip, knightShield } from '../src/knight-moves.ts';
await RAPIER.init();

const dot = (a,b) => a.x*b.x+a.y*b.y+a.z*b.z;
const size = p => Math.hypot(p.x,p.y,p.z);
const flat = p => {const n = Math.hypot(p.x,p.z);return n?v(p.x/n,0,p.z/n):v(0,0,1);};

function trial(seed, arena, timed=true, physical=true){
 const lab = new RagdollLab();
 try {
  lab.reset('standing',seed,true,arena);
  const mid = arena==='timber'?-5:0;
  const a = lab.addDummyAt(v(0,lab.groundHeight(0,mid-2),mid-2),0,seed,'red');
  const b = lab.addDummyAt(v(0,lab.groundHeight(0,mid+2),mid+2),Math.PI,seed^0x9e3779b9,'blue');
  const match = new BoxingMatch(lab,true,timed), units = [a,b];
  assert.deepEqual(units,[0,1]);
  const armor = footmanArmor(lab);
  const gear = units.map(u=>{const w=match.equipFootmanWeapons(u);assert.ok(w&&armor.equip(u));return w;});
  const cs = units.map(u=>new ActiveRagdollController(lab,u)), actions={}, hitsByMove={}, best={};
  let grip=0, dodgeTravel=0, steps=[null,null], dodges=0, ticks=0, shoveFoley=0, parryFoley=0;
  const posed={},events=[];
  for(let t=0;t<1650;t++){
   ticks=t+1;
   match.preparePickups();match.prepareRoam(true);
   for(const c of cs)c.step({enabled:match.alive(c.unit),goal:match.goal(c.unit),combatTarget:match.target(c.unit),brawlPose:match.stance(c.unit),defensiveLean:match.lean(c.unit),strength:match.power(c.unit),idle:true});
   match.beforeStep(cs);
   match.capturePhysics(physical);
   lab.step();
   for(const i of units){
    const j=1-i,f=match.fighters[i],w=gear[i],move=f.knightMove;
    const hips=lab.get('pelvis',i).body.translation(), foe=lab.get('pelvis',j).body.translation(), dir=flat(sub(foe,hips));
    if(f.action==='dodge'){
     if(!steps[i]){steps[i]={p:hips,right:v(dir.z,0,-dir.x),destination:f.knightStep};dodges++;assert.ok(f.knightStep);}
     dodgeTravel=Math.max(dodgeTravel,Math.abs(dot(sub(hips,steps[i].p),steps[i].right)));
    }else steps[i]=null;
    for(const item of [w.shield,w.sword])if(item.joint)grip=Math.max(grip,size(sub(item.body.translation(),item.hand.body.translation())));
    if(!f.striking||!move)continue;
    actions[move]=(actions[move]??0)+1;
    const blade=move==='shove'?w.shield.collider:w.sword.collider;
    const enemy=new Set([...lab.units[j].values()].map(p=>p.collider.handle));
    for(const piece of armor.attached(j))for(const c of piece.colliders)enemy.add(c.handle);
    enemy.add(gear[j].shield.collider.handle);enemy.add(gear[j].sword.collider.handle);
    let impact=0;
    lab.world.contactPairsWith(blade,other=>{if(enemy.has(other.handle))lab.world.contactPair(blade,other,m=>{
     for(let k=0;k<m.numContacts();k++)impact=Math.max(impact,m.contactImpulse(k));
    });});
    if(impact>=.8){hitsByMove[move]=(hitsByMove[move]??0)+1;best[move]=Math.max(best[move]??0,impact);}
    if(move!=='shove'){
     const p=sub(w.sword.tip,lab.get('torso',i).body.translation()), line=f.launchDir??dir, side=v(line.z,0,-line.x), samples=posed[move]??=[];
     samples.push({forward:dot(p,line),right:dot(p,side)});
    }
   }
   const parriesBefore=match.knightParries,hitsBefore=match.knightRiposteHits,grantsBefore=match.knightRiposteGrants;
   const primed=gear.map(w=>w.sword.hasRiposte(lab.simulationTick)),hpBefore=match.health;
   match.afterStep(cs);
   if(match.knightRiposteGrants>grantsBefore)events.push({type:'granted',tick:lab.simulationTick});
   if(match.knightRiposteHits>hitsBefore)events.push({type:'spent',tick:lab.simulationTick,primed,hpBefore,hpAfter:match.health,damage:match.lastDamage});

   if(match.knightParries>parriesBefore){
    const who=gear.findIndex(w=>w.sword.lastParryFlashTick===lab.simulationTick),attacker=1-who;
    assert.ok(who>=0,'real qualifying attack recorded a defending rig');
    const serial=match.fighters[attacker].serial;
    assert.ok(match.parryOwnsClang(gear[attacker].sword,gear[who].shield,serial));
    assert.equal(match.parryOwnsClang(gear[attacker].sword,gear[who].shield,serial+1),false);
    assert.equal(match.parryOwnsClang(gear[attacker].sword,gear[attacker].shield,serial),false);
    assert.equal(match.parryOwnsClang(gear[attacker].sword,gear[who].sword,serial),false);
    assert.equal(match.parryOwnsClang(gear[who].sword,gear[who].shield,serial),false);
   }
   parryFoley+=match.frameImpacts.filter(e=>e.parry&&e.sound==='knight-parry').length;
   shoveFoley+=match.frameImpacts.filter(e=>e.sound==='knight-shove').length;
   lab.resolveDestruction();
   if(match.finished)break;
  }
  const span={};for(const [move,points] of Object.entries(posed)){
   const xs=points.map(p=>p.right),zs=points.map(p=>p.forward);
   span[move]={cross:Math.max(...xs)-Math.min(...xs),reach:Math.max(...zs)-Math.min(...zs)};
  }
  const result={seed,arena,timed,physical,events,ripostes:match.knightRiposteHits,riposteGrants:match.knightRiposteGrants,parries:match.knightParries,attempts:match.knightGuardAttempts,actions,hitsByMove,best,span,dodgeTravel,dodges,shoves:match.knightShoveHits,steel:match.knightSteelHits,health:match.health,finished:match.finished,ticks,repairs:lab.integrityRepairs,grip,hits:match.hits};
  assert.equal(parryFoley,match.knightParries,'only one real shield contact cue per parry');
  assert.equal(shoveFoley,match.knightShoveHits,'each confirmed non-Ram shove gets one specific sound event');
  assert.ok(grip<.12,'retain physical grip limit');
  assert.ok(match.health.every(h=>Number.isFinite(h)&&h>=0&&h<=100));
  return result;
 } finally { lab.dispose(); }
}
for(const arena of ['grid','timber'])for(const seed of [42,167,314159,7,93,927,841,2654435803,1013904284,19]){
 const r=trial(seed,arena);console.log('ROYAL_RIPOSTE',JSON.stringify(r));
}
for(const [timed,physical] of [[false,true],[true,false]])console.log('ROYAL_RIPOSTE_NEGATIVE',JSON.stringify(trial(42,'grid',timed,physical)));
