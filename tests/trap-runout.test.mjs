import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab} from '../src/ragdoll.ts';
import {LOG_TRAP,TIMBER,LANDMARKS} from '../src/arena-layout.ts';
import {TIMBER_BUNDLES,timberCentres,timberPoint,timberRope} from '../src/reference-timber.ts';
import {GALLERY_GRADES,gradeStart} from '../src/reference-galleries.ts';
import {terrainHeight} from '../src/timber-terrain.ts';
await RAPIER.init();
const c=Math.cos(LOG_TRAP.yaw),s=Math.sin(LOG_TRAP.yaw);
const toe=LOG_TRAP.length/2*Math.cos(LOG_TRAP.angle)+.12*Math.sin(LOG_TRAP.angle);
const lane=p=>({along:(p.x-LOG_TRAP.p.x)*s+(p.z-LOG_TRAP.p.z)*c,side:(p.x-LOG_TRAP.p.x)*c-(p.z-LOG_TRAP.p.z)*s});
const tick=(lab,n)=>{for(let i=0;i<n;i++){lab.step();lab.resolveDestruction();lab.destruction.drainEffects();}};
const segmentDistance=(x,z,a,b)=>{const dx=b.x-a.x,dz=b.z-a.z,t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz)));return Math.hypot(x-a.x-t*dx,z-a.z-t*dz);};
function stairClearance(bundle,g){
 const centres=timberCentres(bundle),a=gradeStart(g),b=g.low;
 // Dense sample of each conservative cylinder plan rectangle; rail lies
 // inside the grade width. Include the rope thickness at its extremity.
 let min=Infinity;
 for(const p of centres)for(let i=0;i<=48;i++)for(let j=0;j<=16;j++){
  const q=timberPoint(bundle,p.u+(j/8-1)*(bundle.r+.028),p.y,(i/48-.5)*(bundle.length+.06));
  min=Math.min(min,segmentDistance(q.x,q.z,a,b)-g.width/2);
 }return min;
}
test('stored rear logs and rope clear the left staircase, retain matching colliders and terrain support',()=>{
 const b=TIMBER_BUNDLES.find(b=>b.count===3),g=GALLERY_GRADES.find(g=>g.name==='left stair');
 assert.ok(b&&g);const old={...b,x:-6.7,z:-5.1};
 const oldClear=stairClearance(old,g),clear=stairClearance(b,g);
 console.log('STAIR_BUNDLE_CLEARANCE',JSON.stringify({oldClear,clear,bundle:b}));
 assert.ok(oldClear<0,'old three-log bundle intrudes into stair plan envelope');
 assert.ok(clear>.30,'relocated bundle clears stair and rail with margin');
 const centres=timberCentres(b);assert.equal(centres.length,3);
 for(const p of centres){
  const at=timberPoint(b,p.u,p.y),d=TIMBER.decor.find(d=>d.solid?.tag==='stored-log'&&Math.hypot(d.p.x-at.x,d.p.y-at.y,d.p.z-at.z)<1e-8);
  assert.ok(d,'rendered cylinder at terrain-aware center');
  assert.ok(TIMBER.blocks.some(k=>k.tag==='stored-log'&&Math.hypot(k.p.x-at.x,k.p.y-at.y,k.p.z-at.z)<1e-8),'matching physical cylinder');
 }
 for(const p of centres.slice(0,2)){let max=-Infinity;for(let i=0;i<=12;i++){const q=timberPoint(b,p.u,p.y,b.length*(i/12-.5));max=Math.max(max,terrainHeight(q.x,q.z));}assert.ok(Math.abs(p.y-b.r-max+.018)<1e-8);}
 for(const t of [-b.length*.32,b.length*.32])assert.ok(timberRope(b,t).every(p=>Number.isFinite(p.x+p.y+p.z)));
});
test('proven runout blocker moved sideways, not into the rolling lane or out of the map',()=>{
 const b=TIMBER.blocks.find(b=>b.tag==='landmark-rock'&&b.size.x===1.3&&b.size.y===.65&&b.size.z===1.2);
 assert.ok(b);const q=lane(b.p),half=Math.hypot(b.size.x,b.size.z)/2;
 assert.ok(Math.abs(q.side)-half>LOG_TRAP.width/2+.35,'rock clear of swept rolling lane');
 assert.ok(q.along>toe&&q.along<toe+8&&Math.abs(b.p.x)<18&&Math.abs(b.p.z)<12);
 assert.ok(TIMBER.decor.some(d=>d.solid?.tag==='landmark-rock'&&d.p.x===b.p.x&&d.p.z===b.p.z&&d.p.y===b.p.y));
 assert.ok(Math.abs(b.p.y-b.size.y/2-terrainHeight(b.p.x,b.p.z)+.065)<1e-8);
 const second=TIMBER.blocks.find(b=>b.tag==='landmark-rock'&&b.size.x===1.3&&b.size.y===.9&&b.size.z===1.3);
 assert.ok(second,'second observed downstream blocker retained');
 assert.ok(Math.abs(lane(second.p).side)-Math.hypot(second.size.x,second.size.z)/2>LOG_TRAP.width/2+.35,'second measured blocker clear of lane');
 assert.deepEqual(LANDMARKS.centralRock,{x:.15,y:0,z:4});
});
test('actual seed42 released logs roll past the old rock without launch or mass changes, reset repeats',()=>{
 const lab=new RagdollLab();try{
  const traces=[];
  for(let trial=0;trial<2;trial++){
   lab.reset('standing',42,true,'timber');tick(lab,120);
   const logs=lab.props.filter(p=>p.def.name==='Log'),initial=logs.map(p=>p.body.translation());
   assert.equal(logs.length,5);assert.ok(logs.every(p=>Math.abs(p.body.mass()-250)<.01));
   assert.equal(lab.destruction.releaseLogs(lab),true);
   const trace=[],blockers=new Map(),peak=Array(5).fill(-Infinity);let ground=false;
   for(let i=1;i<=360;i++){
    lab.step();
    for(const [k,p] of logs.entries()){
     const at=p.body.translation();peak[k]=Math.max(peak[k],lane(at).along);
     lab.world.contactPairsWith(p.collider,other=>{
      if(!other.parent()?.isFixed())return;
      const isGround=other.handle===lab.ground?.handle||other.handle===lab.terrain?.handle;
      let impulse=0;lab.world.contactPair(p.collider,other,m=>{for(let j=0;j<m.numContacts();j++)impulse+=Math.max(0,m.contactImpulse(j));});
      if(isGround&&impulse>0)ground=true;
      if(!isGround&&impulse>10){const idx=lab.staticColliders.findIndex(col=>col.handle===other.handle),old=blockers.get(idx);
       if(!old||impulse>old.impulse)blockers.set(idx,{tick:i,log:k,idx,tag:TIMBER.blocks[idx]?.tag??null,point:other.translation(),impulse});
      }
     });
    }
    lab.resolveDestruction();lab.destruction.drainEffects();
    if([30,60,90,120,180,240,360].includes(i))trace.push({tick:i,logs:logs.map((p,k)=>{const q=p.body.translation(),vel=p.body.linvel();return {log:k,...lane(q),position:q,speed:Math.hypot(vel.x,vel.z),travel:Math.hypot(q.x-initial[k].x,q.z-initial[k].z)};})});
   }
   console.log('TRAP_RUNOUT_AFTER',JSON.stringify({trial,seed:42,toe,peak,blockers:[...blockers.values()].sort((a,b)=>b.impulse-a.impulse),trace}));
   assert.ok(ground,'actual terrain solver contact');assert.ok(Math.max(...peak)>7.1,'at least one log reaches beyond old blocker runout (old peak ~6.6m)');
   assert.ok([...blockers.values()].every(b=>b.tag!=='landmark-rock'||b.impulse<350),'no major impact against scenery rocks in rolling lane');
   assert.ok(logs.every(p=>lab.props.includes(p)&&Object.values(p.body.translation()).every(Number.isFinite)));
   traces.push(peak);
  }
  for(let i=0;i<5;i++)assert.ok(Math.abs(traces[0][i]-traces[1][i])<.05,'same seed reset repeats runout');
 }finally{lab.dispose();}
});
