import test from 'node:test';
import assert from 'node:assert/strict';
import {WobbleAudio} from '../src/wobble-audio.ts';

test('a live AudioParam keeps its existing glide until the exact target or ramp changes',()=>{
 const audio=new WobbleAudio(),both=[[],[]],params=both.map(a=>({setTargetAtTime(...args){a.push(args);}}));
 const [gain,second]=params;
 audio.mixTarget(gain,.2,0,.18);
 for(let i=1;i<80;i++)audio.mixTarget(gain,.2,i/60,.18);
 audio.mixTarget(gain,.2,1.5,.20);
 audio.mixTarget(gain,.3,1.6,.20);
 audio.mixTarget(gain,.3,1.65,.20);
 audio.mixTarget(gain,.2,1.7,.18);
 audio.mixTarget(second,.2,1.7,.18);
 assert.deepEqual(both,[[[.2,0,.18],[.2,1.5,.20],[.3,1.6,.20],[.2,1.7,.18]],[[.2,1.7,.18]]]);
});

test('a committed Ram shield catch keeps its metal recording even when a body hit used the common lane',async()=>{
 const {WobbleAudio}=await import('../src/wobble-audio.ts');
 const a=new WobbleAudio(),point={x:0,y:1,z:0},heard=[];
 a.enabled=true;a.ctx={state:'running',currentTime:10};
 // Only replace the playback endpoint here. The actual browser audit
 // verifies decoded source playback on a real solved shield contact.
 a.play=(cue,gain,rank)=>{heard.push({cue,gain,rank});return true;};
 a.impact(point,55,'body');
 a.impact(point,18,'ram-block');
 a.impact(point,18,'ram-block');
 a.impact(point,18,'shield');
 a.impact(point,26,'ram-hit');
 assert.deepEqual(heard.map(x=>x.cue),['body','shield','ram-hit']);
 assert.deepEqual(heard[1],{cue:'shield',gain:.62,rank:4});
 a.ctx.currentTime+=.060;a.impact(point,18,'ram-block');
 assert.equal(heard.filter(x=>x.cue==='shield').length,2);
});

test('muting during bank startup invalidates the first enable without blocking a deliberate retry',async()=>{
 const audio=new WobbleAudio(),queue=[];
 audio.ctx={state:'running',currentTime:1,resume:async()=>{}};
 audio.syncSpatialListener=()=>{};
 audio.fixed.prime=()=>new Promise(resolve=>queue.push(resolve));
 let starts=0;audio.startAmbience=()=>{starts++;};
 const pending=audio.enable();
 await Promise.resolve();
 assert.equal(queue.length,1);
 audio.mute();
 const retry=audio.enable();
 await Promise.resolve();
 assert.equal(queue.length,2);
 queue[0](true);
 assert.equal(await pending,false);
 assert.equal(audio.requested,false);assert.equal(starts,0);
 queue[1](true);
 assert.equal(await retry,true);
 assert.equal(audio.active,true);assert.equal(starts,1);
});
