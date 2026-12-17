// Actual autonomous combat and real solver manifold evidence. No artificial
// hits, no damage overrides, no game-state modifications other than setup.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v,add,sub,mul} from '../src/ragdoll.ts';
import {BoxingMatch,impactDamage} from '../src/boxing.ts';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
await RAPIER.init();
const sha=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
if(process.env.AUDIT_SHA)assert.equal(sha,process.env.AUDIT_SHA);
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z,norm=a=>Math.hypot(a.x,a.y,a.z);
const flat=a=>{const n=Math.hypot(a.x,a.z);return n>.00001?v(a.x/n,0,a.z/n):v(0,0,1);};
function summary(xs){if(!xs.length)return null;assert.ok(xs.every(Number.isFinite));const a=[...xs].sort((a,b)=>a-b);return {n:a.length,mean:a.reduce((s,n)=>s+n,0)/a.length,p50:a[Math.floor((a.length-1)*.5)],p95:a[Math.floor((a.length-1)*.95)],max:a.at(-1)};}
function bodyState(l,i){
 const parts=[...l.units[i].values()];let p=v(0,0,0),vel=v(0,0,0),mass=0;
 for(const part of parts){const m=part.body.mass();p=add(p,mul(part.body.worldCom(),m));vel=add(vel,mul(part.body.linvel(),m));mass+=m;}
 return {p:mul(p,1/mass),vel:mul(vel,1/mass),headOmega:l.get('head',i).body.angvel(),mass};
}
function run(arena,count,seed){
 const l=new RagdollLab();try{
  l.reset('standing',seed,true,arena);const cs=[];
  for(let i=0;i<count*2;i++){
   const team=i%2?'blue':'red',x=count===1?0:(Math.floor(i/2)-(count-1)/2)*1.8,z=team==='red'?-5:-1;
   const id=l.addDummyAt(v(x,l.groundHeight(x,z),z),team==='red'?0:Math.PI,seed+i*125,team);assert.equal(id,i);cs[i]=new ActiveRagdollController(l,i);
  }
  const m=new BoxingMatch(l,true),hits=[],actions={},moves={},falls=Array(count*2).fill(0),lastState=[],recent=[];
  let peakGap=0,unattributed=0,multiple=0,elapsed=0;
  const resolve=m.resolveCombat.bind(m);
  m.resolveCombat=function(controllers){
   // Mirrors production selection only for attribution, not scoring.
   // Observe actual contact impulses against the pending real AI strikes.
   const before=m.fighters.map(f=>f.hp),pre=m.hits,best=new Map();
   for(const a of m.pending){
    if(a.weapon||a.fist)continue;
    let impulse=0;l.world.contactPair(a.hand.collider,a.part.collider,man=>{for(let k=0;k<man.numContacts();k++)impulse+=Math.max(0,man.contactImpulse(k));});
    const damage=impactDamage(impulse,a.speed,a.part.def.name);
    if(damage>(best.get(a.attacker)?.damage??0))best.set(a.attacker,{attacker:a.attacker,victim:a.victim,zone:a.part.def.name,impulse,speed:a.speed,damage,direction:flat(a.direction),move:m.fighters[a.attacker].move,body:bodyState(l,a.victim)});
   }
   resolve(controllers);
   const scored=m.hits-pre;
   if(scored===0)return;
   if(scored>1)multiple++;
   const actual=[];
   for(const a of best.values()){
    if(before[a.victim]<=0||m.fighters[a.victim].hp>=before[a.victim])continue;
    const post=bodyState(l,a.victim),dv=sub(post.vel,a.body.vel),record={tick:l.simulationTick,attacker:a.attacker,victim:a.victim,zone:a.zone,move:a.move,impulse:a.impulse,speed:a.speed,damage:a.damage,dv:dot(dv,a.direction),dvNorm:norm(dv),headDelta:norm(sub(post.headOmega,a.body.headOmega)),origin:post.p,direction:a.direction,travel6:null,travel12:null,stun:m.fighters[a.victim].stun,killed:m.fighters[a.victim].hp===0};
    actual.push(record);
   }
   // Crowds may have simultaneous hits; do not pretend to isolate their
   // individual response. Keep only unambiguous single-hit events.
   if(scored===1&&actual.length===1){hits.push(actual[0]);recent.push(actual[0]);}
   else if(scored===1)unattributed++;
  };
  for(let t=0;t<1800;t++){
   m.preparePickups();m.prepareRoam(true);
   for(const c of cs)c.step({enabled:m.alive(c.unit),strength:m.power(c.unit),goal:m.goal(c.unit),idle:true,combatTarget:m.target(c.unit),brawlPose:m.stance(c.unit),defensiveLean:m.lean(c.unit)});
   m.beforeStep(cs);
   for(let i=0;i<cs.length;i++)if(m.alive(i)){
    const f=m.fighters[i];actions[f.action]=(actions[f.action]??0)+1;
    if(f.striking)moves[f.move]=(moves[f.move]??0)+1;
   }
   m.capturePhysics();l.step();m.afterStep(cs);l.resolveDestruction();l.destruction.drainEffects();
   for(const h of recent){const dt=l.simulationTick-h.tick;if(dt===6||dt===12)h[dt===6?'travel6':'travel12']=dot(sub(bodyState(l,h.victim).p,h.origin),h.direction);}
   while(recent.length&&l.simulationTick-recent[0].tick>12)recent.shift();
   for(const c of cs){if(c.state==='fallen'&&lastState[c.unit]!=='fallen'&&m.alive(c.unit))falls[c.unit]++;lastState[c.unit]=c.state;}
   peakGap=Math.max(peakGap,l.currentGap);elapsed=t+1;
   if(t%60===0)assert.ok(l.parts.every(p=>Object.values(p.body.translation()).every(Number.isFinite)));
   if(m.finished&&recent.length===0)break;
  }
  return {arena,count,seed,elapsed,hits:m.hits,ordinaryPhysical:m.physicalHits,isolatedPunches:hits.length,unattributed,multiple,actions,moves,falls,peakGap,repairs:l.integrityRepairs,health:m.health,staggerEvents:m.staggerEvents,heavyHits:m.heavyHits,blocks:m.blocks,impulse:summary(hits.map(h=>h.impulse)),closing:summary(hits.map(h=>h.speed)),damage:summary(hits.map(h=>h.damage)),extraDeltaV:summary(hits.map(h=>h.dv)),extraDeltaVNorm:summary(hits.map(h=>h.dvNorm)),headOmegaDelta:summary(hits.map(h=>h.headDelta)),travel6:summary(hits.map(h=>h.travel6).filter(x=>x!==null)),travel12:summary(hits.map(h=>h.travel12).filter(x=>x!==null)),noExtraReaction:hits.filter(h=>h.dvNorm<.05).length,events:hits};
 }finally{l.dispose();}
}
const report={schema:1,sha,notes:['Production fixed-step actual autonomous combat.','Single-hit attribution compares real pending hand/target contacts and actual production hit/HP change.','Extra velocity is measured after solver and before/after combat resolve, not entire hit impulse.','6/12-tick travel includes subsequent movement and collisions.','Crowd simultaneous-hit frames counted but not attributed. No subjective visual verdict.'],scenes:[]};
try{
 for(const arena of ['grid','timber'])for(const count of [1,4])for(const seed of [42,167]){
  const r=run(arena,count,seed);report.scenes.push(r);const {events,...summary}=r;console.log('PUNCH_REACTION_PROFILE',JSON.stringify(summary));
 }
 assert.equal(report.scenes.length,8);console.log('PUNCH_REACTION_PROFILE_OK',report.scenes.length);
}finally{await mkdir('audit-results',{recursive:true});await writeFile('audit-results/punch-reaction-profile.json',JSON.stringify(report,null,2)+'\n');}
