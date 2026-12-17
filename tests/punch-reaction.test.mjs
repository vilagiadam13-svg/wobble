import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v,add,sub,mul} from '../src/ragdoll.ts';
import {applyPunchReaction} from '../src/punch-reaction.ts';
await RAPIER.init();
const norm=a=>Math.hypot(a.x,a.y,a.z);
function withRig(fn){
 const l=new RagdollLab();
 try{l.reset('standing',42,true,'grid');const id=l.addDummyAt(v(0,0,0),0,42);
 const parts=[...l.units[id].values()];fn(l,id,parts);}
 finally{l.dispose();}
}
test('real Rapier body recoil conserves the requested net impulse and caps contact twist',()=>withRig((l,id,parts)=>{
 const head=l.get('head',id),before=parts.map(p=>({lin:p.body.linvel(),ang:p.body.angvel()}));
 const point=add(head.body.worldCom(),v(.11,.06,0)),r=applyPunchReaction(parts,head,point,v(0,0,1),20,35);
 assert.ok(r);assert.ok(r.linear.z>100&&norm(r.linear)<=150.001);
 const net=parts.reduce((sum,p,k)=>add(sum,mul(sub(p.body.linvel(),before[k].lin),p.body.mass())),v(0,0,0));
 assert.ok(norm(sub(net,r.linear))<.001);
 const k=parts.indexOf(head),delta=sub(head.body.angvel(),before[k].ang);
 assert.ok(norm(delta)>.1&&norm(delta)<=5.501);
 assert.ok(norm(sub(delta,r.targetDeltaOmega))<.002);
 for(const [i,p] of parts.entries())if(i!==k)assert.ok(norm(sub(p.body.angvel(),before[i].ang))<1e-6);
 assert.equal(l.integrityRepairs,0);
}));
test('centered hit has no invented head torque; invalid and weak inputs cause no changes',()=>withRig((l,id,parts)=>{
 const head=l.get('head',id),point=head.body.worldCom(),before=parts.map(p=>[p.body.linvel(),p.body.angvel()]);
 assert.equal(applyPunchReaction(parts,head,point,v(0,0,1),1.2,3),null);
 assert.equal(applyPunchReaction(parts,head,point,v(NaN,0,1),20,30),null);
 assert.equal(applyPunchReaction(parts,head,point,v(0,0,0),20,30),null);
 assert.equal(applyPunchReaction(parts,head,v(NaN,0,0),v(0,0,1),20,30),null);
 assert.deepEqual(parts.map(p=>[p.body.linvel(),p.body.angvel()]),before);
 const r=applyPunchReaction(parts,head,point,v(0,0,1),6,10);
 assert.ok(r&&norm(r.angular)<1e-8&&norm(head.body.angvel())<1e-6);
}));
test('extreme legitimate impulse remains bounded for torso, head and fatal strikes',()=>withRig((l,id,parts)=>{
 for(const name of ['head','torso']){
  const hit=l.get(name,id),omega=hit.body.angvel(),point=add(hit.body.worldCom(),v(0,.3,.2));
  const r=applyPunchReaction(parts,hit,point,v(1,0,0),1000,40,true);
  assert.ok(r&&norm(r.linear)<=150.001&&norm(sub(hit.body.angvel(),omega))<=(name==='head'?5.501:4.501));
 }
}));
