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
