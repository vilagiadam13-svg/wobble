import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v,rotate} from '../src/ragdoll.ts';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {footmanArmor} from '../src/footman-armor.ts';
import {resolvePlacement} from '../src/sandbox-catalog.ts';
await RAPIER.init();

const seeds=process.env.KNIGHT_FULL==='1'?[42,167,19,927,314159,841,2654435803,1013904284]:[42,167];
const strict=process.env.KNIGHT_STRICT==='1';
const clamp=x=>Math.max(-1,Math.min(1,x));
const deg=x=>x*180/Math.PI;
const median=a=>{assert.ok(a.length);const b=[...a].sort((x,y)=>x-y);return (b[Math.floor((b.length-1)/2)]+b[Math.floor(b.length/2)])/2;};
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
const finite=p=>[p.x,p.y,p.z].every(Number.isFinite);
function spawn(l,kind,x,z,yaw,seed,team){
 const ground=v(x,l.groundHeight(x,z),z);
 const point=resolvePlacement(l,kind,ground,yaw);
 assert.ok(point,'fixture must be valid real catalog placement: '+kind+' '+l.arena);
 const id=l.addDummyAt(point,yaw,seed,team);assert.notEqual(id,null);
 return id;
}
function equip(l,m,id,kind){
 if(kind==='footman'){assert.ok(m.equipFootmanWeapons(id));assert.ok(footmanArmor(l).equip(id));}
 if(kind==='thunder')assert.ok(m.equipThunder(id));
 if(kind==='fist')assert.ok(m.equipFist(id));
}
function tick(l,m,cs,override){
 m.preparePickups();m.prepareRoam(true);
 for(const c of cs)c.step({enabled:m.alive(c.unit),strength:m.power(c.unit),idle:true,goal:m.goal(c.unit),combatTarget:m.target(c.unit),brawlPose:m.stance(c.unit),defensiveLean:m.lean(c.unit),pickup:m.pickupReach(c.unit),...override?.(c)});
 m.beforeStep(cs);m.capturePhysics(true);l.step();m.afterStep(cs);l.resolveDestruction();
}
function measure(l,id,c,w,out,target){
 const torso=l.get('torso',id).body,pelvis=l.get('pelvis',id).body.translation(),q=torso.rotation(),up=rotate(v(0,1,0),q),forward=rotate(v(0,0,1),q);
 assert.ok(finite(pelvis)&&finite(up)&&finite(forward));
 out.tilt.push(deg(Math.acos(clamp(up.y))));
 // Positive pitch is torso top leaning toward the intended direction;
 // negative pitch is the reported backward lean, even if torso rolls.
 out.pitch.push(deg(Math.asin(clamp(dot(up,target)))));
 if(c.state==='fallen'&&out.lastState!=='fallen')out.falls++;
 out.lastState=c.state;
 if(w){
  for(const item of [w.sword,w.shield])if(item.joint)out.grip=Math.max(out.grip,dist(item.body.translation(),item.hand.body.translation()));
  if(w.shield.joint){
   const q=w.shield.body.rotation(),normal=rotate(v(0,0,1),q),up=rotate(v(0,1,0),q),sp=w.shield.body.translation(),tp=torso.translation();
   out.shieldTilt.push(deg(Math.acos(clamp(up.y))));
   out.shieldFacing.push(dot(normal,target));
   out.shieldAhead.push(dot(v(sp.x-tp.x,sp.y-tp.y,sp.z-tp.z),target));
  }
 }
}
function accumulator(){return {tilt:[],pitch:[],shieldTilt:[],shieldFacing:[],shieldAhead:[],falls:0,lastState:'balancing',grip:0};}
function report(out){return {tilt:median(out.tilt),pitch:median(out.pitch),falls:out.falls,grip:out.grip,shieldTilt:out.shieldTilt.length?median(out.shieldTilt):null,shieldFacing:out.shieldFacing.length?median(out.shieldFacing):null,shieldAhead:out.shieldAhead.length?median(out.shieldAhead):null};}
function walk(arena,seed,kind){
 const l=new RagdollLab();try{
  l.reset('standing',42,true,arena);
  const startZ=arena==='timber'?-7:-3,finishZ=startZ+6;
  const id=spawn(l,kind,0,startZ,0,seed,'red'),m=new BoxingMatch(l,true),c=new ActiveRagdollController(l,id);
  equip(l,m,id,kind);const w=l.footmanWeapons.get(id),idle=accumulator(),travel=accumulator();
  const start=l.get('pelvis',id).body.translation();
  for(let i=0;i<180;i++){tick(l,m,[c],()=>({goal:null,combatTarget:null}));if(i>=60)measure(l,id,c,w,idle,v(0,0,1));}
  const afterIdle=l.get('pelvis',id).body.translation(),goal=v(0,0,finishZ);
  let progress=0,arrival=null,maxCross=0;
  for(let i=0;i<900;i++){
   tick(l,m,[c],()=>({goal,combatTarget:null}));
   measure(l,id,c,w,travel,v(0,0,1));
   const p=l.get('pelvis',id).body.translation();
   progress=Math.max(progress,p.z-start.z);maxCross=Math.max(maxCross,Math.abs(p.x-start.x));
   if(arrival===null&&Math.hypot(p.x,p.z-finishZ)<1)arrival=i+1;
   // Fixed 15 s horizon makes the paired comparison independent of arrival time.
  }
  const turn=accumulator();for(let i=0;i<240;i++){tick(l,m,[c],()=>({goal:v(0,0,startZ),combatTarget:null}));if(i>=60)measure(l,id,c,w,turn,v(0,0,-1));}
  const mass=[...l.units[id].values()].reduce((s,p)=>s+p.body.mass(),0)+(w?w.sword.body.mass()+w.shield.body.mass():0);
  const result={kind,arena,seed,mass,idleDrift:dist(start,afterIdle),idle:report(idle),travel:report(travel),turn:report(turn),progress,arrival,maxCross,repairs:l.integrityRepairs,hp:m.health[id]};
  assert.equal(l.integrityRepairs,0,'no integrity repairs during actual walking');
  if(w)assert.ok(Math.max(idle.grip,travel.grip,turn.grip)<.12,'retain physical grip limit');
  return result;
 }finally{l.dispose();}
}
for(const arena of ['grid','timber'])for(const seed of seeds)test('Knight paired walk and guard '+arena+' '+seed,()=>{
 const plain=walk(arena,seed,'plain'),knight=walk(arena,seed,'footman');
 const ratio=knight.progress/Math.max(.001,plain.progress);
 console.log('KNIGHT_WALK_PAIR',JSON.stringify({plain,knight,ratio,strict}));
 assert.ok(plain.progress>4,'ordinary control must traverse a meaningful real route');
 assert.ok(knight.mass>plain.mass,'actual armor/equipment mass is included');
 if(strict){
  assert.ok(knight.progress>=4.2&&ratio>=.7,'Knight traverses at least 70% of comparable ordinary gait');
  assert.ok(knight.idle.tilt<15,'upright torso during settled guard');
  assert.ok(knight.idle.shieldTilt<20,'actual shield up axis stays upright');
  assert.ok(knight.idle.shieldFacing>.65&&knight.idle.shieldAhead>0,'actual shield faces forward and is in front');
 }
});
// Reproduced spontaneous falls with genuine armor and physical equipment,
// on ordinary ground while the Knight was simply walking to a goal.
for(const seed of [71,333333])test('loaded Knight crosses Timber ground without losing its footing '+seed,()=>{
 const result=walk('timber',seed,'footman');
 assert.equal(result.travel.falls,0);
 assert.ok(result.arrival&&result.arrival<490,'reach the six-meter goal in this seeded run');
 assert.ok(result.idle.shieldFacing>.65&&result.idle.shieldAhead>0);
});
function duel(arena,seed,opponent,mirror){
 const l=new RagdollLab();try{
  l.reset('standing',42,true,arena);
  const z=arena==='timber'?-4:-0.0,dir=mirror?-1:1;
  const a=spawn(l,'footman',0,z-2.5*dir,mirror?Math.PI:0,seed,mirror?'blue':'red');
  const b=spawn(l,opponent,0,z+2.5*dir,mirror?0:Math.PI,seed^0x9e3779b9,mirror?'red':'blue');
  const m=new BoxingMatch(l,true),cs=[new ActiveRagdollController(l,a),new ActiveRagdollController(l,b)];
  equip(l,m,a,'footman');equip(l,m,b,opponent);
  const armor=footmanArmor(l),w=l.footmanWeapons.get(a),actions={},out=accumulator(),start=[...m.health];
  let opposingContacts=0,firstContact=null,closest=Infinity,ticks=0;
  for(let i=0;i<1200;i++){
   tick(l,m,cs);
   const p=l.get('pelvis',a).body.translation(),q=l.get('pelvis',b).body.translation();
   closest=Math.min(closest,Math.hypot(p.x-q.x,p.z-q.z));
   const d=Math.hypot(q.x-p.x,q.z-p.z)||1;
   measure(l,a,cs[0],w,out,v((q.x-p.x)/d,0,(q.z-p.z)/d));
   const action=m.fighters[a].action;actions[action]=(actions[action]??0)+1;
   const hits=armor.contacts.filter(h=>h.sourceUnit!==null&&h.sourceUnit!==h.unit&&h.speed>1&&h.impulse>.8);
   opposingContacts+=hits.length;if(hits.length&&firstContact===null)firstContact=i+1;
   ticks=i+1;if(m.finished)break;
  }
  const pieces=armor.pieces(a),result={arena,seed,opponent,mirror,ticks,closest,firstContact,opposingContacts,actions,healthStart:start,health:m.health,armorWear:pieces.reduce((s,p)=>s+p.damage,0),broken:pieces.filter(p=>!p.attached).length,hits:m.hits,physicalHits:m.physicalHits,blocks:m.blocks,parries:m.parries,winner:m.winningTeam,repairs:l.integrityRepairs,pose:report(out)};
  console.log('KNIGHT_DUEL',JSON.stringify(result));assert.equal(result.repairs,0);assert.ok(out.grip<.12);assert.ok(result.health.every(Number.isFinite));
  if(strict){assert.ok(closest<2.1,'actual fighters approach combat distance');assert.ok(m.hits>0||m.physicalHits>0||opposingContacts>0,'real contact and combat scoring');}
  l.reset('standing',42,true,arena);assert.equal(l.footmanWeapons.size,0);assert.equal(armor.attached(a).length,0);assert.equal(armor.debris.length,0);
 }finally{l.dispose();}
}
for(const arena of ['grid','timber'])for(const [i,seed] of seeds.entries()){
 const opponents=process.env.KNIGHT_FULL==='1'?['plain','thunder','fist','footman']:[i?'footman':'plain'];
 for(const opponent of opponents)test('Knight seeded real duel '+arena+' '+seed+' vs '+opponent,()=>duel(arena,seed,opponent,i%2===1));
}
