import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {applySeed} from '../src/grab.ts';
await RAPIER.init();

function withLab(run){const lab=new RagdollLab();try{lab.reset();run(lab);}finally{lab.dispose();}}
function step(lab,controller,count,options={}){for(let i=0;i<count;i++){controller.step(options);lab.step();}}
function assertFinite(lab){for(const p of lab.parts){const t=p.body.translation(),q=p.body.rotation(),w=p.body.angvel();assert.ok([t.x,t.y,t.z,q.x,q.y,q.z,q.w,w.x,w.y,w.z].every(Number.isFinite),p.def.name+' remained finite');}}

test('active controller is torque-driven and does not add anchors or bodies',()=>withLab(lab=>{
 const count=lab.parts.length,world=lab.world,c=new ActiveRagdollController(lab);
 step(lab,c,180);
 assert.equal(lab.parts.length,count);
 assert.equal(lab.world,world);
 assert.ok(['balancing','fallen','recovering'].includes(c.state));
 assertFinite(lab);
}));

test('mouse-held fallen dummy fights the pull but delays stand-up until release',()=>withLab(lab=>{
 const c=new ActiveRagdollController(lab);
 lab.get('pelvis').body.setTranslation(v(0,.52,0),true);
 lab.get('torso').body.setTranslation(v(0,.62,0),true);
 for(let i=0;i<45;i++)c.step({grabbed:true});
 assert.notEqual(c.state,'recovering');
 for(let i=0;i<60;i++)c.step({grabbed:false});
 assert.equal(c.state,'recovering');
 assertFinite(lab);
}));

test('recovery can be disabled while the dummy remains fallen',()=>withLab(lab=>{
 const c=new ActiveRagdollController(lab);
 lab.get('pelvis').body.setTranslation(v(0,.52,0),true);
 lab.get('torso').body.setTranslation(v(0,.62,0),true);
 for(let i=0;i<120;i++)c.step({recoveryEnabled:false});
 assert.equal(c.state,'fallen');
}));

test('controller can be switched to passive mode',()=>withLab(lab=>{
 const c=new ActiveRagdollController(lab);
 c.step({enabled:false});
 assert.equal(c.state,'passive');
 c.step({enabled:true});
 assert.equal(c.state,'balancing');
}));

test('six active controllers remain finite in one shared world',()=>withLab(lab=>{
 const controllers=[new ActiveRagdollController(lab,0)];
 for(let i=1;i<6;i++){assert.equal(lab.addDummy(),i);applySeed(lab,100+i,i);controllers.push(new ActiveRagdollController(lab,i));}
 for(let i=0;i<240;i++){for(const c of controllers)c.step({strength:.8});lab.step();}
 assert.equal(lab.parts.length,90);
 assertFinite(lab);
}));
