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
 assert.equal(placementStatus(l,'plain',v(11.9,0,0)),null);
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

test('repeated crate placement stacks intact hollow crates without interpenetration',()=>{
 const l=new RagdollLab();try{
 l.reset('standing',42,true);const p=v(0,0,0),crates=[];
 for(let i=0;i<4;i++){const base=resolvePlacement(l,'crate',p),pos=placementPosition('crate',base,0);crates.push(l.spawnProp('crate',pos));assert.ok(Math.abs(pos.y-(.405+i*.820))<.003);}
 for(let k=0;k<180;k++)l.step();
 const heights=crates.map(c=>c.body.translation().y);
 console.log('SPAWN_STACK',JSON.stringify(heights));
 assert.ok(heights[3]>2.5);assert.ok(heights.every((y,i)=>i===0||y-heights[i-1]>.6));
 }finally{l.dispose();}
});
test('repeated fighter placement on one point finds nearby positions and does not overlap rig centres',()=>{
 const l=new RagdollLab();try{
 l.reset('standing',42,true);const p=v(0,0,0),spots=[];
 for(let i=0;i<12;i++){
  const base=resolvePlacement(l,'plain',p);assert.ok(base&&base.y===0);assert.ok(Math.hypot(base.x,base.z)<3);
  assert.ok(spots.every(q=>Math.hypot(q.x-base.x,q.z-base.z)>.65));spots.push(base);
  const unit=l.addDummyAt(base,0,42,i%2?'red':'blue');l.spreadSpawn(unit);
 }
 const maxSpeed=Math.max(...l.parts.map(p=>{const q=p.body.linvel();return Math.hypot(q.x,q.y,q.z);}));
 console.log('SPAWN_CROWD',JSON.stringify({spots:spots.length,maxSpeed}));assert.ok(maxSpeed<1);
 for(let i=0;i<120;i++)l.step();assert.ok(l.currentGap<.15);
 }finally{l.dispose();}
});
test('placement on static fort structures and beyond map edges is allowed',()=>{
 const l=new RagdollLab();try{l.reset('standing',42,true,'timber');assert.ok(resolvePlacement(l,'crate',v(10.5,0,0)).y>2);assert.ok(resolvePlacement(l,'plain',v(8.15,0,-8.5)).y>2);assert.deepEqual(resolvePlacement(l,'crate',v(15,0,0)),v(15,0,0));}finally{l.dispose();}
});
