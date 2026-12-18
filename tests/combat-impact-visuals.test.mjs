import test from 'node:test';
import assert from 'node:assert/strict';
import {forEachImpactRing} from '../src/combat-impact-visuals.ts';
const hit=(x,power=8,extra={})=>({point:{x,y:0,z:0},power,...extra});
const rings=(frame,last)=>{const a=[];forEachImpactRing(frame,last,h=>a.push(h));return a;};
test('impact rings preserve the last ordinary hit and add at most two separate effects',()=>{
 const last=hit(0),repeat=hit(.10,70),first=hit(1,21),second=hit(2,14,{springFx:true}),weak=hit(3,5);
 assert.deepEqual(rings([repeat,first,second,weak,last],last),[first,second,last]);
 assert.deepEqual(rings([last],last),[last]);
});
test('dedicated electrical and powder contacts never replay as normal rings',()=>{
 const ordinary=hit(2),electric=hit(0,40,{electric:true}),powder=hit(1,30,{sound:'powder'});
 assert.deepEqual(rings([powder,ordinary,electric],electric),[ordinary]);
 assert.deepEqual(rings([electric,powder],powder),[]);
});

test('two actual punches on different victims stay visible even in a close clinch',()=>{
 const first={point:{x:.08,y:1,z:0},power:13,sound:'body',victim:1,directPunch:true};
 const second={point:{x:.13,y:1,z:0},power:15,sound:'body',victim:0,directPunch:true};
 const scrape={point:{x:.09,y:1,z:0},power:8,sound:'body',victim:1};
 const out=[];
 forEachImpactRing([scrape,first,second],second,h=>out.push(h));
 assert.deepEqual(out,[first,second]);
});
