import test from 'node:test';
import assert from 'node:assert/strict';
import {KnightParryEffects} from '../src/knight-parry-effects.ts';

test('Knight parry uses one short camera-independent batch and clears it on reset',()=>{
 const fx=new KnightParryEffects(),p={x:1,y:2,z:3},n={x:0,y:0,z:1};
 assert.equal(fx.mesh.visible,false);assert.equal(fx.mesh.material.depthWrite,false);assert.equal(fx.mesh.material.forceSinglePass,true);
 assert.equal(fx.emit({...p,y:NaN},n),false);
 assert.equal(fx.emit(p,n),true);
 fx.sync(0);
 assert.equal(fx.activeCount,1);assert.equal(fx.mesh.visible,true);
 const g=fx.mesh.geometry;
 assert.equal(g.drawRange.count,18);assert.ok(g.attributes.position.array.slice(0,54).every(Number.isFinite));
 assert.ok(g.attributes.position.getZ(0)>p.z,'actual shield normal lifts the slender shards clear of the surface');
 const alpha=g.attributes.color.getW(0);
 fx.sync(.075);
 assert.ok(g.attributes.color.getW(0)>0&&g.attributes.color.getW(0)<alpha);
 for(let i=0;i<20;i++)fx.emit(p,{x:0,y:0,z:0});
 fx.sync(0);assert.equal(fx.activeCount,5);assert.equal(g.drawRange.count,90);
 assert.ok(g.attributes.position.array.every(Number.isFinite));
 fx.sync(.20);assert.equal(fx.activeCount,0);assert.equal(g.drawRange.count,0);assert.equal(fx.mesh.visible,false);
 fx.emit(p,n);fx.sync(0);fx.clear();assert.equal(fx.mesh.visible,false);assert.equal(fx.activeCount,0);
});
