import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {SwordSweepEffects} from '../src/sword-sweep-effects.ts';

test('a short solved crosswise blade path produces only the exact swept outer blade ribbon',()=>{
 const fx=new SwordSweepEffects(),q=new THREE.Quaternion(),a={p:{x:1,y:2,z:3},q};
 assert.equal(fx.emit(a,a),false);
 assert.equal(fx.emit(a,{p:{...a.p,y:2.2},q}),false,'linear along-blade thrust is not given a broad slash');
 assert.equal(fx.emit(a,{p:{...a.p,x:4},q}),false,'large unrelated changes never leave a trail');
 assert.equal(fx.emit(a,{...a,p:{x:NaN,y:2,z:3}}),false);
 const b={p:{...a.p,x:1.10},q};
 assert.equal(fx.emit(a,b),true);fx.sync(0);
 assert.equal(fx.mesh.visible,true);assert.equal(fx.mesh.geometry.drawRange.count,6);
 const points=Array.from(fx.mesh.geometry.attributes.position.array.slice(0,18),x=>+x.toFixed(5));
 assert.deepEqual(points,[1,2.58,3,1,2.955,3,1.1,2.955,3,1,2.58,3,1.1,2.955,3,1.1,2.58,3]);
 assert.ok(fx.mesh.material.depthTest&&fx.mesh.material.forceSinglePass&&!fx.mesh.material.depthWrite);
 const alpha=fx.mesh.geometry.attributes.color.getW(2);
 fx.sync(.04);assert.ok(fx.mesh.geometry.attributes.color.getW(2)<alpha);
 fx.sync(.08);assert.equal(fx.activeCount,0);assert.equal(fx.mesh.visible,false);
 for(let i=0;i<30;i++)assert.equal(fx.emit(a,b),true);
 fx.sync(0);assert.equal(fx.activeCount,20);assert.equal(fx.mesh.geometry.drawRange.count,120);
 fx.clear();assert.equal(fx.activeCount,0);assert.equal(fx.mesh.geometry.drawRange.count,0);
});
