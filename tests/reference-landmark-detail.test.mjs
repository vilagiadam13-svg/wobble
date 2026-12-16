import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {TIMBER,TIMBER_PROP_LAYOUT} from '../src/arena-layout.ts';
import {referenceSmallLandmarks,REFERENCE_LAMPS} from '../src/reference-landmarks-detail.ts';
import {CROSSINGS,BRIDGE_WIDTH} from '../src/timber-terrain.ts';
import {makeTimberFort} from '../src/arena-map-model.ts';
test('reference detail placeholders are finite, batched and actually included in the fort',()=>{
 const detail=referenceSmallLandmarks();
 assert.ok(detail.length>170&&detail.length<600);
 assert.deepEqual(TIMBER.decor.slice(-detail.length),detail);
 for(const d of detail){assert.ok([...Object.values(d.p),...Object.values(d.size),...Object.values(d.q)].every(Number.isFinite));assert.ok(Object.values(d.size).every(x=>x>0));assert.ok(Math.abs(Math.hypot(...Object.values(d.q))-1)<.00001);}
 const fort=makeTimberFort();const mesh=fort.group.children[0];
 assert.ok(mesh.isMesh&&mesh.geometry.getAttribute('position').count>0);
 assert.ok(mesh.geometry.getAttribute('position').count<300000);
});
test('reference missing landmark classes have actual placeholder geometry',()=>{
 const d=referenceSmallLandmarks();
 for(const x of CROSSINGS)assert.equal(d.filter(p=>p.shape==='box'&&p.size.y===.86&&Math.abs(Math.abs(p.p.x-x)-(BRIDGE_WIDTH/2-.08))<.001).length,8);
 assert.equal(d.filter(p=>p.color===0xffbb4b).length,REFERENCE_LAMPS.length);
 assert.ok(d.some(p=>p.color===0xb74732),'mushrooms');
 assert.ok(d.some(p=>p.color===0x89949a),'axe');
 assert.ok(d.filter(p=>p.color===0xd6b17c).length>=4,'cut stumps');
 assert.ok(d.some(p=>p.color===0x70adb7&&p.p.x>18),'right cascade');
 assert.ok(d.some(p=>p.color===0xf5ebca),'flower placeholders');
 assert.equal(TIMBER_PROP_LAYOUT.filter(p=>p.kind==='crate').length,13);
 assert.equal(TIMBER_PROP_LAYOUT.filter(p=>p.kind==='barrel').length,9);
});
