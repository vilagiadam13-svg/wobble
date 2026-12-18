import test from 'node:test';
import assert from 'node:assert/strict';
import {WobbleAudio} from '../src/wobble-audio.ts';
import {recordings} from '../src/recorded-audio.ts';
const point={x:0,y:1,z:0};

function fixture(){
 const audio=new WobbleAudio(), heard=[];
 audio.ctx={state:'running',currentTime:0};
 audio.enabled=true;
 audio.play=(kind,gain,rank,pos,performer)=>{heard.push({kind,gain,rank,pos,performer,time:audio.ctx.currentTime});return true;};
 const voice=(i,tick,enemy,approaching,windup=false,serial=0)=>{
  audio.ctx.currentTime=tick/60;
  audio.fighter(i,tick,enemy,windup,serial,point,false,false,approaching);
 };
 return {voice,audio,heard};
}
test('noticing a rival is silent; quiet chatter only follows an uninterrupted approach',()=>{
 const {voice,heard}=fixture();
 for(let t=0;t<=100;t+=3)voice(0,t,true,false);
 for(let t=102;t<=180;t+=3)voice(0,t,true,true);
 assert.equal(heard.length,0);
 // A stop or a windup interrupts the pending approach.
 voice(0,183,true,true,true,1);
 for(let t=186;t<=273;t+=3)voice(0,t,true,true);
 assert.ok(heard.every(e=>e.kind!=='idle'));
 for(let t=276;t<=430;t+=3)voice(0,t,true,true);
 const idle=heard.filter(e=>e.kind==='idle');assert.equal(idle.length,1);
 assert.equal(idle[0].gain,.23);assert.equal(idle[0].rank,0);
 assert.equal(idle[0].performer,'grounded');
 assert.ok(heard.every(e=>e.kind!=='cry'));
 for(let t=432;t<=790;t+=3)voice(0,t,true,true);
 assert.equal(heard.filter(e=>e.kind==='idle').length,1);
});
test('peaceful idle and actual effort and pain retain the same roster, not a sighting scream',()=>{
 const {voice,audio,heard}=fixture();
 for(let t=0;t<=2440;t+=3)voice(0,t,false,false);
 const idle=heard.find(x=>x.kind==='idle');assert.ok(idle);assert.equal(idle.gain,.28);
 for(let i=1;i<=12;i++)voice(0,2500+i*60,true,false,true,i);
 assert.ok(heard.some(x=>x.kind==='effort'&&x.performer===idle.performer&&x.gain===.61));
 audio.ctx.currentTime=85;audio.impact(point,6,'body',0,5100);
 assert.ok(heard.some(x=>x.kind==='hurt'&&x.performer===idle.performer));
 assert.equal(recordings.cry,undefined);
});
