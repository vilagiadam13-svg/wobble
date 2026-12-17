import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v,add,rotate} from '../src/ragdoll.ts';
import {LOG_TRAP,TIMBER,logTrapPoint} from '../src/arena-layout.ts';
import {trapBlastEligible,TRAP_BLAST_RADIUS,TRAP_BLAST_TOE} from '../src/arena-destruction.ts';
import {BoxingMatch} from '../src/boxing.ts';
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

const identity={x:0,y:0,z:0,w:1};
const location=(along,side=0)=>logTrapPoint(v(LOG_TRAP.p.x+side,0,LOG_TRAP.p.z+along));
const forward=(speed,y=0)=>v(s*speed,y,c*speed);
function groundHits(lab,logs,before){
 const hits=[];
 for(const [k,p] of logs.entries())for(const surface of new Set([lab.ground,lab.terrain])){
  if(!surface)continue;
  lab.world.contactPair(p.collider,surface,(man,flip)=>{
   for(let j=0;j<man.numContacts();j++){
    const impulse=Math.max(0,man.contactImpulse(j)),local=flip?man.localContactPoint1(j):man.localContactPoint2(j);
    if(impulse<=0||!local)continue;
    const point=add(surface.translation(),rotate(local,surface.rotation())),velocity=before[k];
    hits.push({p,point,velocity,impulse,eligible:trapBlastEligible(point,velocity,impulse)});
   }
  });
 }
 return hits;
}
const vecDiff=(a,b)=>v(a.x-b.x,a.y-b.y,a.z-b.z);
const norm=p=>Math.hypot(p.x,p.y,p.z);
const counts=lab=>{let bodies=0,colliders=0;lab.world.forEachRigidBody(()=>bodies++);lab.world.forEachCollider(()=>colliders++);return {bodies,colliders,props:lab.props.length};};
test('trap zone rejects weak, backward, slow, off-lane and invalid contacts',()=>{
 const center=location(TRAP_BLAST_TOE+1),speed=forward(3);
 assert.ok(trapBlastEligible(center,speed,40));
 for(const [p,vel,j] of [[location(TRAP_BLAST_TOE-.5),speed,40],[location(TRAP_BLAST_TOE+4),speed,40],[location(TRAP_BLAST_TOE+1,4),speed,40],[center,forward(.5),40],[center,forward(-4),40],[center,speed,19.99],[center,v(NaN,0,0),40]])assert.equal(trapBlastEligible(p,vel,j),false);
});
test('a natural release activates exactly one real blast and bounded coherent nearby motion',()=>{
 const lab=new RagdollLab();try{
  lab.reset('standing',42,true,'timber');
  const logRefs=lab.props.filter(p=>p.def.name==='Log'),handles=logRefs.map(p=>p.body.handle);
  const eventHistory=[];
  for(let i=0;i<120;i++){lab.step();lab.resolveDestruction();eventHistory.push(...lab.destruction.drainEffects());}
  assert.equal(lab.destruction.blastTriggered,false);assert.equal(eventHistory.filter(e=>e.kind==='blast').length,0);
  assert.equal(lab.destruction.releaseLogs(lab),true);assert.equal(lab.destruction.releaseLogs(lab),false);
  let triggered=null;
  for(let i=1;i<=360;i++){
   const pre=logRefs.map(p=>p.body.linvel());lab.step();
   const candidate=groundHits(lab,logRefs,pre).filter(h=>h.eligible).sort((a,b)=>b.impulse-a.impulse)[0];
   if(candidate&&!lab.destruction.blastTriggered&&!triggered){
    // Arrange target fixtures after the solver contact, before production
    // resolution. They cannot change the naturally reached trigger tick.
    const point=candidate.point;
    const at=(d,z=0)=>v(point.x+c*d+s*z,0,point.z-s*d+c*z);
    const near=at(2.0),far=at(TRAP_BLAST_RADIUS+4),heldAt=at(-2.2);
    const spawn=p=>lab.addDummyAt(v(p.x,lab.groundHeight(p.x,p.z),p.z),0,42);
    const a=spawn(near),b=spawn(far),h=spawn(heldAt);
    assert.ok([a,b,h].every(id=>id!==null));
    const m=new BoxingMatch(lab,true),hp=[...m.health];
    const nearProp=at(1.7,-.6),farProp=at(8,1);
    const prop=lab.spawnProp('crate',v(nearProp.x,lab.groundHeight(nearProp.x,nearProp.z)+.5,nearProp.z));
    const distantProp=lab.spawnProp('block',v(farProp.x,lab.groundHeight(farProp.x,farProp.z)+.5,farProp.z));
    assert.ok(prop&&distantProp);
    const held=lab.get('torso',h),before=new Map([...lab.parts,...lab.props].map(p=>[p,p.body.linvel()]));
    const countBefore=counts(lab);
    lab.resolveDestruction(held);
    const events=lab.destruction.drainEffects(),blasts=events.filter(e=>e.kind==='blast');
    eventHistory.push(...events);
    assert.equal(blasts.length,1);const blast=blasts[0];
    assert.deepEqual(blast.point,point);assert.deepEqual(blast.velocity,candidate.velocity);assert.equal(blast.strength,1);
    const deltas=id=>[...lab.units[id].values()].map(p=>vecDiff(p.body.linvel(),before.get(p)));
    const da=deltas(a),db=deltas(b),dh=deltas(h),dp=vecDiff(prop.body.linvel(),before.get(prop)),df=vecDiff(distantProp.body.linvel(),before.get(distantProp));
    const pelvis=lab.get('pelvis',a).body.translation(),away=v(pelvis.x-point.x,0,pelvis.z-point.z);
    assert.ok(norm(da[0])>.2&&da[0].y>.1&&da[0].x*away.x+da[0].z*away.z>0,'near rig receives radial lift');
    assert.ok(da.every(d=>norm(d)<=Math.hypot(5.8,3.2)+.001&&norm(vecDiff(d,da[0]))<.001),'one coherent mass-apportioned budget per rig');
    assert.ok(db.every(d=>norm(d)<.0001)&&dh.every(d=>norm(d)<.0001),'far and held rigs unaffected');
    assert.ok(norm(dp)>.1&&norm(dp)<=Math.hypot(3.4,2.1)+.001&&norm(df)<.0001);
    assert.ok(logRefs.every(p=>norm(vecDiff(p.body.linvel(),before.get(p)))<.0001),'blast never changes trap log momentum');
    assert.deepEqual(m.health,hp,'no scripted HP');
    assert.deepEqual(counts(lab),countBefore,'blast creates no rigid bodies or debris');
    triggered={tick:i,point,impulse:candidate.impulse,velocity:candidate.velocity,nearDelta:da[0],farDelta:db[0],heldDelta:dh[0],propDelta:dp,counts:countBefore};
    // Remove controlled fixtures so later natural motion cannot affect
    // duplicate-event or log-identity assertions.
    for(const id of [a,b,h])lab.removeDummy(id);
    lab.removeProp(prop);lab.removeProp(distantProp);
   }else{lab.resolveDestruction();eventHistory.push(...lab.destruction.drainEffects());}
  }
  console.log('TRAP_BLAST_ACTUAL',JSON.stringify({seed:42,triggered,blasts:eventHistory.filter(e=>e.kind==='blast').length,slams:eventHistory.filter(e=>e.kind==='slam').length,rolls:eventHistory.filter(e=>e.kind==='roll').length}));
  assert.ok(triggered,'natural release must produce an eligible downstream solver contact');
  assert.equal(lab.destruction.blastTriggered,true);assert.equal(eventHistory.filter(e=>e.kind==='blast').length,1);
  assert.ok(logRefs.every((p,i)=>lab.props.includes(p)&&p.body.handle===handles[i]&&Math.abs(p.body.mass()-250)<.01&&Object.values(p.body.translation()).every(Number.isFinite)));
  lab.reset('standing',42,true,'timber');assert.equal(lab.destruction.blastTriggered,false);assert.equal(lab.destruction.logsReleased,false);assert.equal(lab.destruction.drainEffects().length,0);
  assert.equal(lab.destruction.releaseLogs(lab),true);let repeated=0;
  for(let i=0;i<480;i++){lab.step();lab.resolveDestruction();repeated+=lab.destruction.drainEffects().filter(e=>e.kind==='blast').length;}
  assert.equal(repeated,1,'reset rearms a single trigger');
 }finally{lab.dispose();}
});
for(const mode of ['unregistered log','slow registered log','outside zone'])test('actual terrain contact does not trigger: '+mode,()=>{
 const lab=new RagdollLab();try{
  lab.reset('standing',42,true,'timber');tick(lab,120);
  const logs=lab.props.filter(p=>p.def.name==='Log');
  assert.equal(lab.destruction.releaseLogs(lab),true);
  // Controlled initial fixture: keep the other four/five real logs still,
  // then prove the intended candidate makes a real terrain contact.
  for(const p of logs)p.body.setBodyType(RAPIER.RigidBodyType.Fixed,true);
  const pos=mode==='outside zone'?v(0,0,-4):location(TRAP_BLAST_TOE+1.6);
  pos.y=lab.groundHeight(pos.x,pos.z)+.8;
  const p=mode==='unregistered log'?lab.spawnCustomProp('Log','cylinder',v(.78,3.3,.78),250,0x98633c,pos,{x:0,y:0,z:Math.SQRT1_2,w:Math.SQRT1_2}):logs[0];
  assert.ok(p);
  p.body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
  p.body.setTranslation(pos,true);p.body.setRotation({x:0,y:0,z:Math.SQRT1_2,w:Math.SQRT1_2},true);
  p.body.setLinvel(forward(mode==='slow registered log'?0:3,-4),true);p.body.setAngvel(v(0,0,0),true);
  lab.world.propagateModifiedBodyPositionsToColliders();
  let hit=null;
  for(let i=1;i<=40;i++){
   const before=[p.body.linvel()];lab.step();
   const contacts=groundHits(lab,[p],before).filter(h=>h.impulse>=20);
   hit=contacts.sort((a,b)=>b.impulse-a.impulse)[0]??null;
   lab.resolveDestruction();assert.equal(lab.destruction.drainEffects().filter(e=>e.kind==='blast').length,0);
   if(hit)break;
  }
  assert.ok(hit,'negative control must produce actual solver contact');
  console.log('TRAP_BLAST_CONTROL',JSON.stringify({mode,point:hit.point,velocity:hit.velocity,impulse:hit.impulse,eligible:hit.eligible}));
  assert.equal(hit.eligible,mode==='unregistered log');assert.equal(lab.destruction.blastTriggered,false);
 }finally{lab.dispose();}
});
