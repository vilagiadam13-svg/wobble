import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,MAX_DUMMIES,v,rotate} from '../src/ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {CATALOG,placementStatus,placementPosition,capacity,resolvePlacement} from '../src/sandbox-catalog.ts';
import {SandboxPreview} from '../src/sandbox-preview.ts';
import {normalizeConfig,encodeConfig,decodeConfig,CONFIG_KEY} from '../src/sandbox-config.ts';
await RAPIER.init();
test('config retains explicit false toggles and values through export and import',()=>{
 const settings={'spawn-team':'blue',shadows:true,'remove-corpses':false,'physical-damage':false,ffa:false,gravity:'7.25',solver:'8',preset:'side',speed:.5,advanced:true};
 assert.deepEqual(decodeConfig(encodeConfig(settings)),settings);
 assert.deepEqual(normalizeConfig({shadows:false,gravity:'999',bad:true}),{shadows:false,gravity:'20'});
 assert.throws(()=>decodeConfig('{"format":"other"}'));assert.equal(CONFIG_KEY,'wobble.lab.preferences.v1');
});
test('empty arena supports exact placements, rotation and dynamic overlap placement',()=>{
 const l=new RagdollLab();try{
 l.reset('standing',42,true);assert.equal(l.dummyCount,0);
 const m=new BoxingMatch(l,true);m.capturePhysics();l.step();m.afterStep();
 const p=v(2,0,-3);assert.equal(placementStatus(l,'plain',p),null);
 const i=l.addDummyAt(p,Math.PI/2,42);m.addFighter(i);
 const pelvis=l.get('pelvis',i).body;assert.ok(Math.abs(pelvis.translation().x-2)<.01&&Math.abs(pelvis.translation().z+3)<.01);
 assert.ok(rotate(v(0,0,1),pelvis.rotation()).x>.99);
 assert.equal(placementStatus(l,'crate',p),null);assert.ok(resolvePlacement(l,'crate',p).y>2);
 assert.equal(placementStatus(l,'plain',v(11.9,0,0)),'Outside arena');
 const q=v(-3,0,2);assert.equal(placementStatus(l,'crate',q),null);
 const c=l.spawnProp('crate',placementPosition('crate',q,Math.PI/4),Math.PI/4);
 assert.ok(Math.abs(c.body.translation().y-.405)<.001);assert.ok(Math.abs(rotate(v(0,0,1),c.body.rotation()).x-Math.SQRT1_2)<.001);
 const b=m.spawnLoose('thunder',placementPosition('loose-bat',v(-5,0,-4),Math.PI/2),Math.PI/2);
 assert.ok(b.axis.x>.99);assert.equal(b.joint,null);
 const f=m.spawnLoose('fist',placementPosition('loose-fist',v(5,0,4),Math.PI/2),Math.PI/2);
 assert.ok(f.axis.x>.99);
 assert.equal(placementStatus(l,'crate',null),'Move cursor over arena');
 l.reset('standing',42,true);assert.equal(l.props.length,0);assert.equal(l.weapons.size,0);assert.equal(l.dummyCount,0);
 }finally{l.dispose();}
});
test('all eight catalog previews can be built and hidden without physics bodies',()=>{
 const preview=new SandboxPreview();assert.equal(CATALOG.length,8);
 for(const e of CATALOG){preview.show(e.kind,v(2,0,3),Math.PI/2,true);assert.equal(preview.root.visible,true);assert.equal(preview.root.position.x,2);assert.equal(preview.root.rotation.y,Math.PI/2);}
 preview.show(null,null,0,false);assert.equal(preview.root.visible,false);
});
test('catalog limits prevent overspawning',()=>{
 const l=new RagdollLab();try{l.reset('standing',42,true);for(let i=0;i<MAX_DUMMIES;i++)assert.notEqual(l.addDummyAt(v(i%8*2.6-9.1,0,Math.floor(i/8)*2.6-4)),null);
 assert.equal(capacity(l,'plain'),false);assert.equal(placementStatus(l,'plain',v(0,0,0)),'Entity limit reached');
 }finally{l.dispose();}
});
