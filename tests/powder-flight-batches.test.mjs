import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {PowderJugglerCombat,TOY_CAP} from '../src/powder-juggler.ts';
import {PowderVisuals} from '../src/powder-visual.ts';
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
