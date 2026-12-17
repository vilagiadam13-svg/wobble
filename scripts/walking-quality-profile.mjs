// Actual controller/solver measurement, not a pass/fail visual judgement.
// Node22 --experimental-strip-types; repeat same script on candidate.
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {mkdir,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {RagdollLab,v,rotate} from '../src/ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
await RAPIER.init();
const sha=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
if(process.env.AUDIT_SHA)assert.equal(sha,process.env.AUDIT_SHA);
const norm=p=>Math.hypot(p.x,p.y,p.z),DT=1/60;
function stat(a){
 if(!a.length)return null;assert.ok(a.every(Number.isFinite));
 const s=[...a].sort((a,b)=>a-b);
 return {n:s.length,mean:s.reduce((n,x)=>n+x,0)/s.length,p95:s[Math.ceil(s.length*.95)-1],max:s.at(-1)};
}
function floorContact(l,p){
 let hit=false;
 l.world.contactPairsWith(p.collider,other=>{
  if(hit||!other.parent()?.isFixed())return;
  l.world.contactPair(p.collider,other,(m,flip)=>{
   if(m.normal().y*(flip?-1:1)>-.48)return;
   for(let j=0;j<m.numSolverContacts();j++)if(m.solverContactDist(j)<.035)hit=true;
  });
 });return hit;
}
function soleDepth(l,p){
 const q=p.body.rotation(),s=p.def.size,center=p.body.translation();let depth=0;
 for(const x of [-s.x/2,0,s.x/2])for(const z of [-s.z/2,0,s.z/2]){
  const o=rotate(v(x,-s.y/2,z),q);
  depth=Math.max(depth,l.supportHeight(center.x+o.x,center.z+o.z,center.y+.13)-center.y-o.y);
 }return depth;
}
function data(){return {walking:0,stationaryWalking:0,falls:0,recoveries:0,suppressed:0,replans:0,phase:null,start:null,lastState:null,stanceY:[null,null],verticalReversals:0,stanceFrames:0,deepFrames:0,deepRun:[0,0],maxDeep:0,stanceOmega:[],swingOmega:[],stanceVertical:[],speed:[],depth:[],self:new Map()};}
function sample(l,c,d,owners){
 const pelvis=l.get('pelvis',c.unit).body;
 if(c.state==='fallen'&&d.lastState!=='fallen')d.falls++;
 if(c.state==='balancing'&&d.lastState==='recovering')d.recoveries++;
 d.lastState=c.state;
 if(!c.walking){d.phase=null;d.start=null;d.stanceY=[null,null];d.deepRun=[0,0];return;}
 d.walking++;const velocity=pelvis.linvel(),speed=Math.hypot(velocity.x,velocity.z);d.speed.push(speed);if(speed<.15)d.stationaryWalking++;
 const phase=Math.floor(c.gait*2),local=(c.gait*2)%1,planned=local>.08&&local<.91;
 if(d.phase!==phase){d.phase=phase;d.start=null;}
 if(planned&&c.swingIndex<0)d.suppressed++;
 if(c.swingIndex>=0&&c.swingStart){
  if(d.start&&c.swingStart!==d.start)d.replans++;
  d.start=c.swingStart;
 }
 for(const [i,name] of ['left foot','right foot'].entries()){
  const p=l.get(name,c.unit),w=norm(p.body.angvel()),dep=soleDepth(l,p);
  d.depth.push(dep);if(dep>.075){d.deepFrames++;d.deepRun[i]++;d.maxDeep=Math.max(d.maxDeep,d.deepRun[i]);}else d.deepRun[i]=0;
  if(c.swingIndex===i){d.swingOmega.push(w);d.stanceY[i]=null;continue;}
  if(!floorContact(l,p)){d.stanceY[i]=null;continue;}
  const y=p.body.linvel().y;d.stanceFrames++;d.stanceOmega.push(w);d.stanceVertical.push(Math.abs(y));
  if(d.stanceY[i]!==null&&Math.abs(y)>.08&&Math.abs(d.stanceY[i])>.08&&Math.sign(y)!==Math.sign(d.stanceY[i]))d.verticalReversals++;
  d.stanceY[i]=y;
 }
 // Real same-rig collision impulses, not health damage and not joint forces.
 for(const p of l.units[c.unit].values())l.world.contactPairsWith(p.collider,other=>{
  const q=owners.get(other.handle);if(!q||q.unit!==c.unit||other.handle<=p.collider.handle)return;
  let impulse=0;l.world.contactPair(p.collider,other,m=>{for(let j=0;j<m.numContacts();j++)impulse+=Math.max(0,m.contactImpulse(j));});
  if(impulse<.2)return;
  const key=[p.def.name,q.def.name].sort().join(' / '),old=d.self.get(key)??{n:0,total:0,max:0};
  old.n++;old.total+=impulse;old.max=Math.max(old.max,impulse);d.self.set(key,old);
 });
}
function summarize(ds){
 const sum=k=>ds.reduce((n,d)=>n+d[k],0),all=k=>ds.flatMap(d=>d[k]),self=new Map();
 for(const d of ds)for(const [k,r] of d.self){const old=self.get(k)??{n:0,total:0,max:0};old.n+=r.n;old.total+=r.total;old.max=Math.max(old.max,r.max);self.set(k,old);}
 return {walkingTicks:sum('walking'),stationaryWalkingTicks:sum('stationaryWalking'),falls:sum('falls'),recoveries:sum('recoveries'),suppressed:sum('suppressed'),midphaseReplans:sum('replans'),verticalReversals:sum('verticalReversals'),stanceFrames:sum('stanceFrames'),deepFrames:sum('deepFrames'),maxDeepRun:Math.max(...ds.map(d=>d.maxDeep)),stanceOmega:stat(all('stanceOmega')),swingOmega:stat(all('swingOmega')),stanceVertical:stat(all('stanceVertical')),speed:stat(all('speed')),soleDepth:stat(all('depth')),selfContacts:[...self.entries()].sort((a,b)=>b[1].total-a[1].total).map(([pair,x])=>({pair,...x}))};
}
function run(arena,mode,seed){
 const l=new RagdollLab();try{
  l.reset('standing',seed,true,arena);const cs=[],ds=[],crowd=mode==='crowd',count=crowd?10:1;
  for(let i=0;i<count;i++){
   const team=i%2?'blue':'red',x=crowd?(team==='red'?-4:4):0,z=crowd?(Math.floor(i/2)-2)*2+(team==='blue'?.45:-.45):arena==='grid'?-4:-7;
   const id=l.addDummyAt(v(x,l.groundHeight(x,z),z),crowd?(team==='red'?Math.PI/2:-Math.PI/2):0,seed+i*997,team);
   assert.notEqual(id,null);cs[id]=new ActiveRagdollController(l,id);ds[id]=data();
  }
  const m=new BoxingMatch(l,true);
  for(let i=0;i<120;i++){for(const c of cs)c.step();l.step();l.resolveDestruction();l.destruction.drainEffects();}
  const start=l.get('pelvis',0).body.translation(),goal=v(start.x,0,start.z+(arena==='grid'?7:6));
  let arrival=null,progress5=0,best=goal.z-start.z,peakGap=0;
  for(let t=0;t<900;t++){
   if(crowd){m.preparePickups(null);m.prepareRoam(true,null);}
   for(const c of cs)if(c){
    c.step(crowd?{enabled:m.alive(c.unit),recoveryEnabled:true,strength:m.power(c.unit),idle:true,combatTarget:m.pickupTarget(c.unit)??m.target(c.unit),pickup:m.pickupReach(c.unit),brawlPose:m.stance(c.unit),defensiveLean:m.lean(c.unit),goal:m.goal(c.unit)}:{idle:true,goal,...(mode==='rush'?{combatTarget:v(goal.x,1.6,goal.z),brawlPose:'ready'}:{})});
   }
   if(crowd){m.beforeStep(cs,1,null);m.capturePhysics(true);}
   l.step();
   if(crowd)m.afterStep(cs);
   const owners=new Map(l.parts.map(p=>[p.collider.handle,p]));
   for(const c of cs)if(c&&(!crowd||m.alive(c.unit)))sample(l,c,ds[c.unit],owners);
   l.resolveDestruction();l.destruction.drainEffects();
   if(crowd){for(const id of m.removeDefeated(null,true))delete cs[id];}
   else{
    const p=l.get('pelvis',0).body.translation();best=Math.min(best,Math.hypot(goal.x-p.x,goal.z-p.z));
    if(t===299)progress5=p.z-start.z;if(arrival===null&&best<1)arrival=(t+1)*DT;
   }
   peakGap=Math.max(peakGap,l.currentGap);
   if(t%60===0)assert.ok(l.parts.every(p=>Object.values(p.body.translation()).every(Number.isFinite)));
  }
  return {arena,mode,seed,simSeconds:15,arrival,progress5:crowd?null:progress5,best:crowd?null:best,living:crowd?m.living:1,hits:crowd?m.hits:0,peakGap,repairs:l.integrityRepairs,...summarize(ds.filter(Boolean))};
 }finally{l.dispose();}
}
const report={schema:1,sha,notes:['Actual solver at fixed 60Hz; sampled after step.','Synthetic seeded placement, not user hardware or browser frame rate.','Sole depth is conservative box-corner envelope even for rounded shoes.','Self contacts are actual solver impulse and not health damage.','Planned swing replan metric uses object identity within a phase; not a visual jitter verdict.'],scenes:[]};
try{
 for(const arena of ['grid','timber'])for(const seed of [42,167])for(const mode of ['normal','rush','crowd']){
  const result=run(arena,mode,seed);report.scenes.push(result);
  console.log('GAIT_QUALITY',JSON.stringify({...result,selfContacts:result.selfContacts.slice(0,8)}));
 }
 assert.equal(report.scenes.length,12);console.log('GAIT_QUALITY_OK',report.scenes.length);
}finally{await mkdir('audit-results',{recursive:true});await writeFile('audit-results/walking-quality-profile.json',JSON.stringify(report,null,2)+'\n');}
