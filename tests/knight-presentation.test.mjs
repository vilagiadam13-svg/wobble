import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {RagdollView,updateHealthBar} from '../src/ragdoll-view.ts';
function bar(){return {group:new THREE.Group(),fill:new THREE.Mesh(new THREE.PlaneGeometry(.72,.1),new THREE.MeshBasicMaterial())};}
function check(b,visible,fraction){
 assert.equal(b.group.visible,visible);assert.ok(Math.abs(b.fill.scale.x-fraction)<1e-10);
 assert.ok(Math.abs(b.fill.position.x+.36*(1-fraction))<1e-10);
 assert.ok(Math.abs(b.fill.position.x-.36*b.fill.scale.x+.36)<1e-10,'left edge remains fixed');
}
test('health bars show full and proportional real HP capacity without mutating authoritative values',()=>{
 const bars=[bar(),bar(),bar(),bar()];const view=Object.create(RagdollView.prototype);view.bars=bars;
 const hp=Object.freeze([140,70,100,50]),max=Object.freeze([140,140,100,100]);
 view.setHealth(hp,max);check(bars[0],true,1);check(bars[1],true,.5);check(bars[2],true,1);check(bars[3],true,.5);
 assert.deepEqual(hp,[140,70,100,50]);assert.deepEqual(max,[140,140,100,100]);
 view.setHealth([105,100,0,-1],max);check(bars[0],true,.75);check(bars[1],true,100/140);check(bars[2],false,0);check(bars[3],false,0);
 view.setHealth(null,null);for(const b of bars)check(b,false,0);
 // Removed/reused slots do not retain old capacity or stale visible fill.
 view.setHealth([100,-1,50],[100,-1,100]);check(bars[0],true,1);check(bars[1],false,0);check(bars[2],true,.5);check(bars[3],false,0);
});
test('legacy call and malformed presentation inputs stay finite and bounded',()=>{
 const b=bar();
 for(const [hp,max,show,n] of [[50,undefined,true,.5],[150,100,true,1],[140,140,true,1],[100,0,true,1],[50,NaN,true,.5],[Infinity,140,false,0],[NaN,140,false,0],[undefined,140,false,0],[-1,140,false,0],[0,140,false,0]]){
  updateHealthBar(b,hp,max);check(b,show,n);
 }
});
