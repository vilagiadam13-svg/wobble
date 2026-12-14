export const FIXED_DT=1/60, MAX_STEPS=5;
export class FixedClock{
 accumulator=0;ticks=0;droppedSeconds=0;paused=false;speed=1;
 get alpha(){return this.paused?1:Math.max(0,Math.min(1,this.accumulator/FIXED_DT));}
 get seconds(){return this.ticks*FIXED_DT;}
 setPaused(p:boolean){if(p!==this.paused)this.accumulator=0;this.paused=p;}
 setSpeed(s:number){if(![.25,.5,1].includes(s))throw new RangeError('Unsupported speed');this.speed=s;}
 reset(){this.accumulator=0;this.ticks=0;this.droppedSeconds=0;}
 discardRemainder(){this.accumulator=0;}
 singleStep(f:()=>void){if(!this.paused)return false;f();this.ticks++;return true;}
 advance(dt:number,f:()=>void){if(this.paused||!Number.isFinite(dt)||dt<=0)return 0;const c=Math.min(dt,.25);this.droppedSeconds+=(dt-c)*this.speed;this.accumulator+=c*this.speed;let n=0;while(this.accumulator+1e-10>=FIXED_DT&&n<MAX_STEPS){f();this.ticks++;n++;this.accumulator=Math.max(0,this.accumulator-FIXED_DT);}if(this.accumulator+1e-10>=FIXED_DT){const d=Math.floor((this.accumulator+1e-10)/FIXED_DT)*FIXED_DT;this.accumulator=Math.max(0,this.accumulator-d);this.droppedSeconds+=d;}return n;}
}