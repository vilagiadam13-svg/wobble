import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,MAX_DUMMIES,v,rotate} from '../src/ragdoll.ts';
import {TIMBER} from '../src/arena-layout.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {CATALOG,placementStatus,placementPosition,capacity,resolvePlacement,cursorSurface} from '../src/sandbox-catalog.ts';
import {SandboxPreview} from '../src/sandbox-preview.ts';
import {normalizeConfig,encodeConfig,decodeConfig,CONFIG_KEY} from '../src/sandbox-config.ts';
await RAPIER.init();
test('config retains explicit false toggles and values through export and import',()=>{
 const settings={'spawn-team':'blue',shadows:true,'remove-corpses':false,'physical-damage':false,ffa:false,gravity:'7.25',solver:'8',preset:'side',speed:.5,advanced:true};
 assert.deepEqual(decodeConfig(encodeConfig(settings)),settings);
 assert.deepEqual(normalizeConfig({shadows:false,gravity:'999',bad:true}),{shadows:false,gravity:'20'});
 assert.throws(()=>decodeConfig('{"format":"other"}'));assert.equal(CONFIG_KEY,'wobble.lab.preferences.v1');
});
test('empty arena supports exact placements, rotation and explicit overlap rejection',()=>{
 const l=new RagdollLab();try{
 l.reset('standing',42,true);assert.equal(l.dummyCount,0);
 const m=new BoxingMatch(l,true);m.capturePhysics();l.step();m.afterStep();
 const p=v(2,0,-3);assert.equal(placementStatus(l,'plain',p),null);
 const i=l.addDummyAt(p,Math.PI/2,42);m.addFighter(i);
 const pelvis=l.get('pelvis',i).body;assert.ok(Math.abs(pelvis.translation().x-2)<.01&&Math.abs(pelvis.translation().z+3)<.01);
 assert.ok(rotate(v(0,0,1),pelvis.rotation()).x>.99);
 assert.equal(placementStatus(l,'crate',p),'Blocked at cursor');assert.equal(resolvePlacement(l,'crate',p),null);
 const top=cursorSurface(l,v(p.x,8,p.z),v(0,-1,0),20);assert.ok(top&&top.y>2);assert.equal(top.x,p.x);assert.equal(top.z,p.z);assert.ok(resolvePlacement(l,'crate',top).y>2);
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
test('all catalog previews can be built and hidden without physics bodies',()=>{
 const preview=new SandboxPreview();assert.equal(new Set(CATALOG.map(e=>e.kind)).size,CATALOG.length);assert.equal(CATALOG.filter(e=>e.kind==='footman').length,1);assert.equal(CATALOG.filter(e=>e.kind==='ram').length,0);assert.equal(CATALOG.filter(e=>e.kind==='bowman').length,1);assert.equal(CATALOG.filter(e=>e.kind==='powder').length,1);
 for(const e of CATALOG){preview.show(e.kind,v(2,0,3),Math.PI/2,true);assert.equal(preview.root.visible,true);assert.equal(preview.root.position.x,2);assert.equal(preview.root.rotation.y,Math.PI/2);}
 preview.show(null,null,0,false);assert.equal(preview.root.visible,false);
});
test('the catalog offers one short gameplay explanation per choice',()=>{
 for(const item of CATALOG)assert.ok(item.hint.trim()===item.hint&&item.hint.length>=20&&item.hint.length<=110,item.label);
 assert.equal(new Set(CATALOG.map(item=>item.hint)).size,CATALOG.length);
});
test('catalog limits prevent overspawning',()=>{
 const l=new RagdollLab();try{l.reset('standing',42,true);for(let i=0;i<MAX_DUMMIES;i++)assert.notEqual(l.addDummyAt(v(i%8*2.6-9.1,0,Math.floor(i/8)*2.6-4)),null);
 assert.equal(capacity(l,'plain'),false);assert.equal(placementStatus(l,'plain',v(0,0,0)),'Entity limit reached');
 }finally{l.dispose();}
});

test('repeated crate placement stacks intact hollow crates without interpenetration',()=>{
 const l=new RagdollLab();try{
 l.reset('standing',42,true);const p=v(0,0,0),crates=[];
 for(let i=0;i<4;i++){const hit=cursorSurface(l,v(p.x,8,p.z),v(0,-1,0),20);assert.ok(hit);const base=resolvePlacement(l,'crate',hit),pos=placementPosition('crate',base,0);crates.push(l.spawnProp('crate',pos));assert.equal(base.x,p.x);assert.equal(base.z,p.z);assert.ok(Math.abs(pos.y-(.405+i*.820))<.015);}
 for(let k=0;k<180;k++)l.step();
 const heights=crates.map(c=>c.body.translation().y);
 console.log('SPAWN_STACK',JSON.stringify(heights));
 assert.ok(heights[3]>2.5);assert.ok(heights.every((y,i)=>i===0||y-heights[i-1]>.6));
 }finally{l.dispose();}
});
test('fighter placement preserves every selected anchor and rejects an occupied ground point without shifting',()=>{
 const l=new RagdollLab();try{
 l.reset('standing',42,true);const spots=[];
 for(let i=0;i<12;i++){
  const p=v((i%4-1.5)*1.8,0,(Math.floor(i/4)-1)*1.8);
  const base=resolvePlacement(l,'plain',p);assert.deepEqual(base,p);
  assert.ok(spots.every(q=>Math.hypot(q.x-base.x,q.z-base.z)>.65));spots.push(base);
  const unit=l.addDummyAt(base,0,42,i%2?'red':'blue');
  const actual=l.get('pelvis',unit).body.translation();assert.ok(Math.hypot(actual.x-p.x,actual.z-p.z)<.001);
  assert.equal(placementStatus(l,'plain',p),'Blocked at cursor');assert.equal(resolvePlacement(l,'plain',p),null);
 }
 const maxSpeed=Math.max(...l.parts.map(p=>{const q=p.body.linvel();return Math.hypot(q.x,q.y,q.z);}));
 assert.ok(maxSpeed<1);
 for(let i=0;i<120;i++)l.step();assert.ok(l.currentGap<.15);
 }finally{l.dispose();}
});
test('cursor ray selects real static surfaces rather than raising a nearby ground anchor to a roof',()=>{
 const l=new RagdollLab();try{
 l.reset('standing',42,true,'timber');
 const ray=(x,z)=>cursorSurface(l,v(x,30,z),v(0,-1,0),60);
 const roofBlock=TIMBER.blocks.find(b=>b.tag==='tower-roof');assert.ok(roofBlock);
 const roof=ray(roofBlock.p.x,roofBlock.p.z);assert.ok(roof&&roof.y>2,'actual roof ray hit');
 assert.equal(roof.x,roofBlock.p.x);assert.equal(roof.z,roofBlock.p.z);
 const yard=ray(0,0);assert.ok(yard&&Math.abs(yard.y-l.groundHeight(0,0))<.05);
 const ground=v(roofBlock.p.x,l.groundHeight(roofBlock.p.x,roofBlock.p.z),roofBlock.p.z);
 const result=resolvePlacement(l,'plain',ground);assert.ok(!result||result.y<ground.y+.15,'ground request must never jump to roof');
 assert.equal(cursorSurface(l,v(0,30,0),v(0,1,0),10),null);
 const clear=resolvePlacement(l,'plain',yard);assert.ok(clear);assert.equal(clear.x,yard.x);assert.equal(clear.z,yard.z);
 }finally{l.dispose();}
});
