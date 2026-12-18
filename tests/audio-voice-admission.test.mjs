import test from 'node:test';
import assert from 'node:assert/strict';
import {acousticDistance,BUS_RULES,MAX_TRANSIENTS,voiceAdmission} from '../src/sound-mix.ts';

function baseline(playing,bus,score){
 const local=playing.map((v,i)=>({v,i})).filter(x=>x.v.bus===bus);
 const pool=local.length>=BUS_RULES[bus].limit?local:playing.length>=MAX_TRANSIENTS?playing.map((v,i)=>({v,i})):[];
 if(!pool.length)return -1;
 let least=pool[0];for(const k of pool)if(k.v.score<least.v.score)least=k;
 return score>least.v.score+.075?least.i:-2;
}
test('allocation-free admission keeps original bus priorities, thresholds and earliest ties',()=>{
 const buses=Object.keys(BUS_RULES);
 let state=42,cases=0;
 const next=n=>((state=(Math.imul(state,1664525)+1013904223)>>>0)>>>8)%n;
 const scores=[0,.075,.15,.25,.5,.5,.9,1,1.075,1.7,NaN,-Infinity,Infinity];
 for(let n=0;n<27;n++)for(const bus of buses)for(let shape=0;shape<4;shape++){
  const playing=Array.from({length:n},(_,i)=>({bus:shape===0?bus:shape===1?buses[i%buses.length]:buses[next(buses.length)],score:scores[next(scores.length)]}));
  for(const score of scores){
   cases++;
   assert.equal(voiceAdmission(playing,bus,score),baseline(playing,bus,score));
  }
 }
 assert.equal(cases,8424);
});
test('voice admission creates no mapped arrays at or below either cap',()=>{
 const playing=Array.from({length:MAX_TRANSIENTS},(_,i)=>({bus:i%2?'steel':'foley',score:.05+i*.02}));
 const unexpected=()=>assert.fail('the live voice list must not allocate a mapped or filtered copy');
 playing.map=playing.filter=unexpected;
 assert.equal(voiceAdmission(playing,'voice',1),0,'an open bus can replace the global quietest voice');
 assert.equal(voiceAdmission(playing,'steel',1),1,'a full bus competes only against itself');
 assert.equal(voiceAdmission(playing,'steel',.145),-2,'exact margin is not enough');
});
test('a recorded Powder burst retains its attack from the Timber overview with a bounded lane',()=>{
 assert.equal(BUS_RULES.burst.limit,2);
 const ordinary=acousticDistance(19,'prop'),burst=acousticDistance(19,'burst');
 assert.ok(burst.gain>ordinary.gain*1.65&&burst.lowpass>ordinary.lowpass);
 assert.ok(acousticDistance(76,'burst').gain<.01);
 const crowd=Array.from({length:MAX_TRANSIENTS},(_,i)=>({bus:i%2?'steel':'prop',score:.22+i*.035}));
 assert.equal(voiceAdmission(crowd,'burst',1.25),0);
 const peak=[{bus:'burst',score:1.55},{bus:'burst',score:1.66},...crowd.slice(2)];
 assert.equal(voiceAdmission(peak,'burst',1.40),-2);
 assert.equal(voiceAdmission(peak,'burst',1.72),0);
});
