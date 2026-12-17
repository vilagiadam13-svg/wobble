import test from 'node:test';
import assert from 'node:assert/strict';
import {ActiveVisualSlots} from '../src/active-visual-slots.ts';
test('only occupied and newly retired slots are visited, with identical final visibility to full scan',()=>{
 const slots=Array.from({length:64},()=>({visible:false,weapon:null}));
 const active=new ActiveVisualSlots(),items=new Map();let updates=0,hides=0;
 const sync=()=>{updates=hides=0;active.sync(slots,items,(s,w)=>{s.visible=true;s.weapon=w;updates++;},s=>{s.visible=false;hides++;});for(let i=0;i<64;i++){assert.equal(slots[i].visible,items.has(i));if(items.has(i))assert.equal(slots[i].weapon,items.get(i));}return [updates,hides];};
 assert.deepEqual(sync(),[0,0]);const a={id:1},b={id:2},c={id:3};
 items.set(63,a);items.set(2,b);assert.deepEqual(sync(),[2,0]);assert.deepEqual(sync(),[2,0]);
 items.delete(2);items.set(32,b);assert.deepEqual(sync(),[2,1]);
 items.set(63,c);assert.deepEqual(sync(),[2,0]);
 items.clear();assert.deepEqual(sync(),[0,2]);assert.deepEqual(sync(),[0,0]);
 items.set(2,a);assert.deepEqual(sync(),[1,0]);
});
test('out-of-range keys are ignored just as the old fixed-capacity scan',()=>{
 const active=new ActiveVisualSlots(),slots=[{}],items=new Map([[-1,'bad'],[0,'good'],[1,'bad'],[.5,'bad']]);const seen=[];
 active.sync(slots,items,(s,w)=>seen.push(w),()=>assert.fail('unexpected retirement'));assert.deepEqual(seen,['good']);
});
