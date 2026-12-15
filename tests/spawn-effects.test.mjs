import test from 'node:test';
import assert from 'node:assert/strict';
import {SpawnEffects} from '../src/spawn-effects.ts';
test('spawn effects remain bounded and disappear without any physics objects',()=>{
 const fx=new SpawnEffects();
 for(let i=0;i<32;i++)fx.emit({x:0,y:0,z:0},.8,0xd55444);
 fx.update(.016);assert.ok(fx.mesh.count>0&&fx.mesh.count<=128);
 for(let i=0;i<40;i++)fx.update(1/60);
 assert.equal(fx.mesh.count,0);
 fx.emit({x:0,y:2,z:0},.6,0x367dd5);fx.update(.016);assert.ok(fx.mesh.count>0);fx.clear();assert.equal(fx.mesh.count,0);
});