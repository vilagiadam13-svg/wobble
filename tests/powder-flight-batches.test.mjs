import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {PowderJugglerCombat,TOY_CAP} from '../src/powder-juggler.ts';
import {PowderVisuals,makePowderWarningTexture,powderWarningDiameter} from '../src/powder-visual.ts';
await RAPIER.init();
test('Powder opaque flight draws stay bounded and warning halos reset separately',()=>{
 const lab=new RagdollLab();
 try{
  lab.reset('standing',42,true,'grid');const combat=new PowderJugglerCombat(lab),visual=new PowderVisuals();
  for(let i=0;i<TOY_CAP;i++){const t=combat.launch(i,v(i-6,1,0),v(0,0,0));assert.ok(t);t.warned=i%2===0;}
  visual.sync(lab,combat,1);
  const flight=visual.root.children[1],halo=visual.root.children[2];
  assert.equal(flight.children.length,4);assert.ok(flight.children.every(m=>m.isInstancedMesh&&m.count===TOY_CAP));
  assert.equal(halo.children.filter(g=>g.children[0].visible).length,TOY_CAP/2);
  visual.sync(lab,new PowderJugglerCombat(lab),1);
  assert.ok(flight.children.every(m=>m.count===0));assert.equal(halo.children.length,0);
 }finally{lab.dispose();}
});

test('Powder countdown has a clear center and shrinks on the existing final 22 ticks',()=>{
 const map=makePowderWarningTexture(),{data,width,height}=map.image,at=(x,y)=>data[(y*width+x)*4+3];
 assert.equal(width,48);assert.equal(height,48);assert.equal(at(24,24),0);assert.equal(at(0,0),0);
 assert.ok(at(42,24)>200,'opaque amber rim, not a filled flash');
 for(const fuse of [56,84]){
  const radii=Array.from({length:22},(_,n)=>powderWarningDiameter(fuse-22+n,fuse,1));
  assert.equal(radii[0],.70);assert.ok(radii.at(-1)<.45);
  assert.ok(radii.every((r,i)=>i===0||r<radii[i-1]));
  assert.ok(powderWarningDiameter(fuse-10,fuse,0)>powderWarningDiameter(fuse-10,fuse,1));
 }
 map.dispose();
});
