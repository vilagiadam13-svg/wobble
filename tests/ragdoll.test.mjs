import test from 'node:test';import assert from 'node:assert/strict';import RAPIER from '@dimforge/rapier3d-compat';import {RagdollLab,MAX_DUMMIES,parts,joints,v,headTorsoGap,readNeckLimits,relativeHeadAngle} from '../src/ragdoll.ts';import {MouseGrab,applySeed,clearance} from '../src/grab.ts';await RAPIER.init();
const run=f=>{const l=new RagdollLab();try{l.reset();f(l);}finally{l.dispose();}};const tick=(l,n)=>{for(let i=0;i<n;i++)l.step();};const finite=l=>{for(const p of l.parts){assert.ok(Object.values(p.current.p).every(Number.isFinite));assert.ok(p.current.p.y>-.35);}};
test('rig topology',()=>{assert.equal(parts.length,15);assert.equal(joints.length,14);assert.equal(new Set(parts.map(p=>p.name)).size,15);});
test('neck contact and limits',()=>run(l=>{assert.equal(l.necks[0].joint.contactsEnabled(),true);assert.ok(readNeckLimits(l.necks[0].joint).every(Boolean));assert.ok(headTorsoGap(l.get('head'),l.get('torso'))>.04);}));
test('six independent ragdolls share one world, with independent necks',()=>run(l=>{for(let i=1;i<6;i++){assert.equal(l.addDummy(),i);applySeed(l,42+i,i);}assert.equal(l.parts.length,90);assert.equal(l.joints.length,84);assert.equal(l.necks.length,6);assert.equal(new Set(l.parts.map(p=>p.body.handle)).size,90);tick(l,240);finite(l);assert.ok(l.currentGap<.15);l.reset();assert.equal(l.parts.length,15);assert.equal(l.necks.length,1);}));
for(const mode of ['upright','side'])test(mode+' seeded falls retain head clearance',()=>run(l=>{l.reset(mode);applySeed(l,42);let worst=0;for(let i=0;i<600;i++){l.step();if(i>300)worst=Math.min(worst,headTorsoGap(l.get('head'),l.get('torso')));}finite(l);assert.ok(worst>-.025);assert.ok(l.currentGap<.06);}));
test('seed reproducibility',()=>run(l=>{const sample=s=>{l.reset();applySeed(l,s);tick(l,120);return l.parts.map(p=>p.current.p);};const a=sample(42);assert.deepEqual(a,sample(42));assert.notDeepEqual(a,sample(43));}));
test('shape clearance at top anchor prevents floor-directed target penetration',()=>run(l=>{for(const name of ['torso','head','left thigh','left foot']){const p=l.get(name),s=p.def.size,c=p.body.translation(),g=new MouseGrab();g.begin(p,v(c.x,c.y+s.y/2,c.z));g.move(v(c.x,0,c.z),v(0,1,0));assert.ok(g.points[1].y>=s.y+.034);g.release();}}));
test('physical floor drag and release',()=>run(l=>{const p=l.get('torso'),c=p.body.translation(),g=new MouseGrab();g.begin(p,v(c.x,c.y+.285,c.z));g.move(v(c.x,0,c.z),v(0,1,0));for(let i=0;i<180;i++){g.step();l.step();}g.release();tick(l,180);finite(l);assert.ok(l.currentGap<.1);assert.equal(g.points,null);}));

test('remove and reuse ragdoll slots without stale bodies or joints',()=>run(l=>{
 for(let i=1;i<MAX_DUMMIES;i++)assert.equal(l.addDummy('standing',true),i);
 assert.equal(l.addDummy(),null);assert.equal(l.parts.length,MAX_DUMMIES*15);
 for(let i=0;i<24;i++){const slot=i%MAX_DUMMIES;assert.ok(l.removeDummy(slot));assert.equal(l.dummyCount,MAX_DUMMIES-1);assert.equal(l.addDummy('standing',true),slot);assert.equal(l.joints.length,MAX_DUMMIES*14);assert.equal(l.necks.length,MAX_DUMMIES);tick(l,2);}
 assert.equal(new Set(l.parts.map(p=>p.body.handle)).size,MAX_DUMMIES*15);
}));
