import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v,add,rotate} from '../src/ragdoll.ts';
import {LOG_TRAP,TIMBER,logTrapPoint} from '../src/arena-layout.ts';
await RAPIER.init();
const c=Math.cos(LOG_TRAP.yaw),s=Math.sin(LOG_TRAP.yaw);
const toe=LOG_TRAP.length/2*Math.cos(LOG_TRAP.angle)+.12*Math.sin(LOG_TRAP.angle);
const lane=p=>({along:(p.x-LOG_TRAP.p.x)*s+(p.z-LOG_TRAP.p.z)*c,side:(p.x-LOG_TRAP.p.x)*c-(p.z-LOG_TRAP.p.z)*s});
const eligible=(p,vel,impulse)=>{const a=lane(p);return a.along>=toe-.12&&a.along<=toe+3&&Math.abs(a.side)<=LOG_TRAP.width/2+.4&&vel.x*s+vel.z*c>=1.5&&impulse>=20;};
const tick=(lab,n)=>{for(let i=0;i<n;i++){lab.step();lab.resolveDestruction();lab.destruction.drainEffects();}};
test('real released trap logs: downstream terrain contacts and physical runout trace',()=>{
 const lab=new RagdollLab();try{
  lab.reset('standing',42,true,'timber');tick(lab,120);
  const logs=lab.props.filter(p=>p.def.name==='Log'),initial=logs.map(p=>p.body.translation());
  assert.equal(logs.length,5);assert.ok(logs.every(p=>Math.abs(p.body.mass()-250)<.01));
  assert.equal(lab.destruction.releaseLogs(lab),true);
  const trace=[],blockers=new Map(),groundContacts=[];let firstEligible=null,firstGround=null;
  for(let i=1;i<=360;i++){
   const before=logs.map(p=>p.body.linvel());lab.step();
   for(const [k,p] of logs.entries())lab.world.contactPairsWith(p.collider,other=>{
    if(!other.parent()?.isFixed())return;
    const ground=other.handle===lab.ground?.handle||other.handle===lab.terrain?.handle;
    let impulse=0;
    lab.world.contactPair(p.collider,other,(man,flip)=>{
     for(let j=0;j<man.numContacts();j++){
      const n=Math.max(0,man.contactImpulse(j));impulse+=n;
      if(!ground||n<=0)continue;
      const local=flip?man.localContactPoint1(j):man.localContactPoint2(j);
      if(!local)continue;
      const point=add(other.translation(),rotate(local,other.rotation()));
      const contact={tick:i,log:k,point,...lane(point),forward:before[k].x*s+before[k].z*c,impulse:n};
      firstGround??=contact;
      if(eligible(point,before[k],n)){firstEligible??=contact;if(groundContacts.length<8)groundContacts.push(contact);}
     }
    });
    if(!ground&&impulse>10){
     const idx=lab.staticColliders.findIndex(col=>col.handle===other.handle),b=TIMBER.blocks[idx];
     const key=String(idx),old=blockers.get(key);
     if(!old||impulse>old.impulse)blockers.set(key,{tick:i,log:k,idx,tag:b?.tag??null,point:other.translation(),impulse});
    }
   });
   lab.resolveDestruction();lab.destruction.drainEffects();
   if([30,60,90,120,180,240,360].includes(i))trace.push({tick:i,logs:logs.map((p,k)=>{const q=p.body.translation(),vel=p.body.linvel();return {log:k,position:q,...lane(q),speed:Math.hypot(vel.x,vel.z),travel:Math.hypot(q.x-initial[k].x,q.z-initial[k].z)};})});
  }
  console.log('TRAP_RUNOUT_BASELINE',JSON.stringify({seed:42,toe,firstGround,firstEligible,groundContacts,blockers:[...blockers.values()].sort((a,b)=>b.impulse-a.impulse).slice(0,12),trace}));
  assert.ok(firstGround,'released logs must actually contact terrain');
  assert.ok(trace.some(t=>t.logs.some(p=>p.travel>1)),'gravity-driven logs must move');
  assert.ok(logs.every(p=>lab.props.includes(p)&&Object.values(p.body.translation()).every(Number.isFinite)));
 }finally{lab.dispose();}
});
