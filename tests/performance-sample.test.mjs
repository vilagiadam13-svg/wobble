import test from 'node:test';
import assert from 'node:assert/strict';
import {PerformanceSample} from '../src/performance-sample.ts';
import {FixedClock} from '../src/clock.ts';

test('performance measurement uses observed frame intervals and actual fixed steps',()=>{
 const clock=new FixedClock(),sample=new PerformanceSample(1000);
 // Pre-sample fixed steps and missed sim time aren't charged to the window.
 clock.advance(.3,()=>sample.tick(99));
 assert.equal(sample.frame(200,clock),null);
 let result=null,now=200;
 for(const ms of [...Array(18).fill(40),120,160]){
  now+=ms;clock.advance(ms/1000,()=>sample.tick(ms/10));
  result=sample.frame(now,clock);
 }
 assert.equal(result.elapsedMs,1000);assert.equal(result.frames,20);assert.equal(result.fps,20);
 assert.equal(result.frameP95,120);assert.equal(result.tickP95,16);
 assert.equal(result.ticks,53);assert.equal(result.simulatedSeconds,53/60);
 assert.ok(Math.abs(result.droppedSeconds-7/60)<1e-10);
 assert.equal(sample.frame(now+16,clock),null,'result only emitted once');
});
test('non-increasing timestamps are ignored and a window reports no tick estimate if none ran',()=>{
 const clock={ticks:3,droppedSeconds:0},sample=new PerformanceSample(100);
 assert.equal(sample.frame(NaN,clock),null);
 assert.equal(sample.frame(1,clock),null);
 assert.equal(sample.frame(0,clock),null);
 assert.equal(sample.frame(1,clock),null);
 const result=sample.frame(108,clock);
 assert.equal(result.frames,1);assert.equal(result.ticks,0);assert.equal(result.tickP95,null);assert.equal(result.elapsedMs,107);
});
