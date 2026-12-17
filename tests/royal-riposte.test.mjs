import test from 'node:test';
import assert from 'node:assert/strict';
import {RoyalRiposte,RIPOSTE_WINDOW_TICKS,RIPOSTE_COOLDOWN_TICKS,RIPOSTE_BONUS_CAP} from '../src/royal-riposte.ts';
const f=()=>({r:new RoyalRiposte(),rig:{},sword:{}});
test('parry opens a fixed 150-tick window, only a later real accepted hit consumes it',()=>{
 const {r,rig,sword}=f();
 assert.deepEqual(r.status(rig,sword,10),{active:false,remainingTicks:0,cooldownTicks:0});
 assert.equal(r.rewardParry(rig,sword,10,1),true);
 assert.equal(r.status(rig,sword,10).remainingTicks,RIPOSTE_WINDOW_TICKS);
 assert.deepEqual(r.consumeHit(rig,sword,10,20),{bonus:0,consumed:false});
 assert.deepEqual(r.consumeHit(rig,sword,11,0),{bonus:0,consumed:false});
 assert.deepEqual(r.consumeHit(rig,sword,12,20),{bonus:4,consumed:true});
 assert.deepEqual(r.consumeHit(rig,sword,13,20),{bonus:0,consumed:false});
 assert.equal(r.status(rig,sword,13).cooldownTicks,477);
});
test('window expires exactly at boundary and the next valid parry requires full cooldown',()=>{
 const {r,rig,sword}=f();assert.ok(r.rewardParry(rig,sword,100,1));
 assert.equal(r.status(rig,sword,249).active,true);
 assert.equal(r.status(rig,sword,250).active,false);
 assert.equal(r.consumeHit(rig,sword,250,10).consumed,false);
 assert.equal(r.rewardParry(rig,sword,579,2),false);
 assert.equal(r.rewardParry(rig,sword,580,2),false,'cannot replay cooldown parry');
 assert.equal(r.rewardParry(rig,sword,100+RIPOSTE_COOLDOWN_TICKS,3),true);
 assert.equal(r.consumeHit(rig,sword,581,200).bonus,RIPOSTE_BONUS_CAP);
});
test('no stack, refresh, duplicate event or backward-tick replay',()=>{
 const {r,rig,sword}=f();assert.ok(r.rewardParry(rig,sword,20,7));
 assert.equal(r.rewardParry(rig,sword,21,7),false);
 assert.equal(r.rewardParry(rig,sword,22,8),false);
 assert.equal(r.status(rig,sword,22).remainingTicks,148);
 assert.equal(r.consumeHit(rig,sword,21,20).consumed,false);
 assert.equal(r.rewardParry(rig,sword,19,9),false);
 assert.equal(r.consumeHit(rig,sword,23,20).consumed,true);
});
test('disarm or death cancels the reward without clearing cooldown; new rig identity cannot inherit it',()=>{
 const {r,rig,sword}=f(),replacement={},otherSword={};
 assert.ok(r.rewardParry(rig,sword,0,1));
 assert.equal(r.consumeHit(replacement,sword,1,20).consumed,false);
 assert.equal(r.consumeHit(rig,otherSword,1,20).consumed,false);
 r.cancel(rig,2);
 assert.equal(r.consumeHit(rig,sword,3,20).consumed,false);
 assert.equal(r.rewardParry(rig,otherSword,4,2),false);
 assert.equal(r.rewardParry(replacement,otherSword,5,3),true);
 assert.equal(r.consumeHit(replacement,otherSword,6,20).bonus,4);
 r.reset();
 assert.equal(r.status(replacement,otherSword,0).active,false);
 assert.equal(r.rewardParry(replacement,otherSword,0,1),true);
});
test('invalid inputs never consume or amplify damage',()=>{
 const {r,rig,sword}=f();
 for(const tick of [-1,NaN,Infinity,.5,Number.MAX_SAFE_INTEGER])assert.equal(r.rewardParry(rig,sword,tick,1),false);
 assert.equal(r.rewardParry(rig,sword,10,-1),false);assert.ok(r.rewardParry(rig,sword,10,1));
 for(const base of [-1,0,NaN,Infinity])assert.deepEqual(r.consumeHit(rig,sword,11,base),{bonus:0,consumed:false});
 assert.equal(r.consumeHit(rig,sword,11,2.5).bonus,.5);
});
