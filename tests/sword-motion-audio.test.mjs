import test from 'node:test';
import assert from 'node:assert/strict';
import {solvedSwordMotion} from '../src/sword-motion-audio.ts';
import {v} from '../src/ragdoll.ts';
const q={x:0,y:0,z:0,w:1},pose=p=>({p,q});
test('only actual bounded blade travel yields a positional swish, not rest, jitter or teleport',()=>{
 const old=pose(v(0,0,0));
 for(const y of [0,.001,.04,.35,1,NaN])assert.equal(solvedSwordMotion(old,pose(v(0,y,0))),null);
 const active=solvedSwordMotion(old,pose(v(.1,0,0)));assert.equal(active.speed,6);
 assert.deepEqual(active.point,v(.1,.63,0));
 const tipped=solvedSwordMotion(old,{p:v(0,0,0),q:{x:0,y:0,z:Math.sin(.12),w:Math.cos(.12)}});
 assert.ok(tipped&&tipped.speed>8&&tipped.point.x<-.14);
});
