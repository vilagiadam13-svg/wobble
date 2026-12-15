import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,MAX_DUMMIES,v} from '../src/ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {MouseGrab} from '../src/grab.ts';
await RAPIER.init();
const tick=(lab,m)=>{m.manualStep();m.capturePhysics();lab.step();m.afterStep();};

test('independent weapons spawn without a dummy and preserve their manual function',()=>{
 const l=new RagdollLab();try{
 l.reset('standing');l.setGravity(0);const m=new BoxingMatch(l,true);
 const b=m.spawnLoose('thunder',v(-3,2,0)),f=m.spawnLoose('fist',v(3,2,0));
 assert.ok(b&&f);assert.ok(b.owner>=MAX_DUMMIES&&f.owner>=MAX_DUMMIES&&b.owner!==f.owner);
 assert.equal(b.joint,null);assert.equal(f.joint,null);assert.equal(l.dummyCount,1);
 assert.equal(b.discharge(true),true);assert.equal(f.fire(f.axis,true),true);
 let extension=0;for(let i=0;i<240;i++){tick(l,m);extension=Math.max(extension,f.extension);}
 assert.ok(extension>.9);assert.ok(f.extension<.15);assert.ok(b.charged);
 assert.ok(l.removeDummy(0));assert.equal(l.weapons.size,1);assert.equal(l.fists.size,1);
 l.reset('standing');assert.equal(l.weapons.size,0);assert.equal(l.fists.size,0);
 }finally{l.dispose();}
});

test('movable crate makes a real damaging collision with a fighter',()=>{
 const l=new RagdollLab();try{
 l.reset('standing');l.setGravity(0);const m=new BoxingMatch(l,true),p=l.get('torso').body.translation();
 const c=l.spawnProp('crate',v(p.x-1.6,p.y,p.z));assert.ok(c);
 c.body.setLinvel(v(7,0,0),true);
 for(let i=0;i<45;i++)tick(l,m);
 console.log('PROP_IMPACT',JSON.stringify({health:m.health,hits:m.physicalHits}));assert.ok(m.health[0]<100);assert.ok(m.physicalHits>0);
 }finally{l.dispose();}
});

test('crate, barrel and heavy block are grabbable dynamic bodies, with reset cleanup',()=>{
 const l=new RagdollLab();try{
 l.reset('standing');const c=l.spawnProp('crate'),b=l.spawnProp('barrel'),h=l.spawnProp('block');
 assert.ok(c&&b&&h);assert.equal(l.props.length,3);assert.equal(b.def.form,'cylinder');assert.ok(h.body.mass()>c.body.mass());
 const g=new MouseGrab(),p=c.body.translation();g.begin(c,p);g.move(v(p.x,3,p.z));
 for(let k=0;k<120;k++){g.step();l.step();}
 assert.ok(c.body.translation().y>2.3);g.release();
 l.reset('standing');assert.equal(l.props.length,0);
 }finally{l.dispose();}
});
