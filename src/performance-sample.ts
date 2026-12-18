import {FIXED_DT} from './clock.ts';

type Snapshot={ticks:number;droppedSeconds:number};
export type PerformanceSummary={
 elapsedMs:number;frames:number;fps:number;frameP95:number;
 ticks:number;tickP95:number|null;simulatedSeconds:number;droppedSeconds:number;
};
const p95=(xs:number[])=>xs.sort((a,b)=>a-b)[Math.ceil(xs.length*.95)-1];
// Debug measurement only. Application frames still drive the original
// fixed-step clock; the first observed frame establishes the baseline.
export class PerformanceSample{
 private started:{now:number;clock:Snapshot}|null=null;
 private last=0;
 private done=false;
 private frames:number[]=[];
 private steps:number[]=[];
 private readonly duration:number;
 constructor(duration=10_000){this.duration=duration;}
 tick(ms:number){if(this.started&&!this.done&&Number.isFinite(ms)&&ms>=0)this.steps.push(ms);}
 frame(now:number,clock:Snapshot):PerformanceSummary|null{
  if(this.done||!Number.isFinite(now))return null;
  if(!this.started){this.started={now,clock:{ticks:clock.ticks,droppedSeconds:clock.droppedSeconds}};this.last=now;return null;}
  if(now<=this.last)return null;
  const elapsedMs=now-this.started.now;
  this.frames.push(now-this.last);this.last=now;
  if(elapsedMs<this.duration)return null;
  this.done=true;
  const ticks=clock.ticks-this.started.clock.ticks;
  return {elapsedMs,frames:this.frames.length,fps:1000*this.frames.length/elapsedMs,
   frameP95:p95(this.frames),ticks,tickP95:this.steps.length?p95(this.steps):null,
   simulatedSeconds:ticks*FIXED_DT,droppedSeconds:Math.max(0,clock.droppedSeconds-this.started.clock.droppedSeconds)};
 }
}
