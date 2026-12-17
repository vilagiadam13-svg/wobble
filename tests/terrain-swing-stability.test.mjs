import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {surfaceFrame} from '../src/terrain-locomotion.ts';
import {arenaObstacles,clearSegment} from '../src/arena-navigation.ts';
await RAPIER.init();
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const dot=(a,b)=>a.x*b.x+a.z*b.z;
function chooseSlope(lab){
 const obstacles=arenaObstacles(lab),candidates=[];
 for(let z=-10;z<=12;z+=.5)for(let x=-16;x<=16;x+=.5)for(const yaw of [0,Math.PI/4,Math.PI/2,Math.PI*3/4]){
  const dir=v(Math.sin(yaw),0,Math.cos(yaw)),a=v(x,lab.groundHeight(x,z),z),b=v(x+dir.x*3,0,z+dir.z*3);b.y=lab.groundHeight(b.x,b.z);
  if(Math.abs(b.x)>17||b.z>12||b.z< -11||!clearSegment(a,b,obstacles))continue;
  const samples=Array.from({length:13},(_,i)=>{const x=a.x+(b.x-a.x)*i/12,z=a.z+(b.z-a.z)*i/12,y=lab.groundHeight(x,z),frame=surfaceFrame(lab,x,z,y+.12);return {x,y,z,frame};});
  if(samples.some(p=>Math.abs(p.frame.height-p.y)>.03||!p.frame.walkable))continue;
  const change=b.y-a.y,mean=samples.reduce((n,p)=>n+p.frame.slope,0)/samples.length;
  if(Math.abs(change)<.22)continue;candidates.push({a,b,yaw,mean,score:Math.abs(change)+mean*.45});
 }
 candidates.sort((a,b)=>b.score-a.score);assert.ok(candidates.length,'actual unobstructed slope route found');
 const {a,b,yaw,mean}=candidates[0];return a.y<b.y?{a,b,yaw,mean}:{a:b,b:a,yaw:yaw+Math.PI,mean};
}
function run(lab,start,goal,yaw,seed){
 lab.reset('standing',42,true,'timber');
 const id=lab.addDummyAt(start,yaw,seed),c=new ActiveRagdollController(lab,id),pelvis=lab.get('pelvis',id),feet=['left foot','right foot'].map(n=>lab.get(n,id));
 const direction=v((goal.x-start.x)/distance(start,goal),0,(goal.z-start.z)/distance(start,goal));
 let progress=0,replans=0,plans=0,flickers=0,taps=0,slip=0,stanceSamples=0,balanced=0,peakGap=0,previousStart=null,previousPhase=-1,previousIndex=-1,steps=0;
 const prior=feet.map(()=>({p:null,ground:false,stance:false,air:0})),trace=[];
 const began=performance.now();
 for(let i=0;i<1200;i++){
  c.step({goal,idle:true});const index=c.swingIndex,phase=c.swingPlanPhase,plan=c.swingStart;
  if(plan&&plan!==previousStart){plans++;if(phase===previousPhase)replans++;previousStart=plan;previousPhase=phase;}
  if(previousIndex>=0&&index<0&&c.walking&&c.stepPhase<.85)flickers++;
  previousIndex=index;
  lab.step();steps++;
  const p=pelvis.body.translation();progress=Math.max(progress,dot(v(p.x-start.x,0,p.z-start.z),direction));
  if(c.state==='balancing')balanced++;peakGap=Math.max(peakGap,lab.currentGap);
  for(let k=0;k<2;k++){
   const foot=feet[k],pos=foot.body.translation(),ground=c.contact(foot),stance=index!==k,s=prior[k];
   if(ground&&s.ground&&stance&&s.stance&&s.p){slip+=distance(pos,s.p);stanceSamples++;}
   if(!ground)s.air++;else{if(s.air>0&&s.air<5&&stance&&c.walking)taps++;s.air=0;}
   Object.assign(s,{p:pos,ground,stance});
  }
  if(i%60===0)trace.push({tick:i+1,p,state:c.state,index,phase,stepPhase:c.stepPhase,ground:prior.map(x=>x.ground),support:c.supportCount});
  if(distance(p,goal)<.9&&progress>distance(start,goal)-1.0)break;
 }
 return {seed,start,goal,yaw,steps,progress,balanced,plans,replans,flickers,taps,slip,stanceSamples,slipPerSecond:slip/Math.max(1,stanceSamples)*60,peakGap,repairs:lab.integrityRepairs,elapsed:performance.now()-began,trace};
}
test('real Timber slope walking records actual support slip and interrupted swing plans',()=>{
 const lab=new RagdollLab();try{
  lab.reset('standing',42,true,'timber');const slope=chooseSlope(lab),results=[];
  for(const seed of [42,167])for(const up of [true,false]){
   const a=up?slope.a:slope.b,b=up?slope.b:slope.a,yaw=slope.yaw+(up?0:Math.PI);
   results.push({...run(lab,a,b,yaw,seed),up});
  }
  console.log('TERRAIN_SWING_STABILITY',JSON.stringify({slope,results}));
  // Baseline reproduction: don't redefine the existing gallery/combat
  // gates or pretend that diagnostic output establishes improved gait.
  for(const x of results){assert.ok(Number.isFinite(x.slip)&&Number.isFinite(x.progress));assert.ok(x.steps>0&&x.stanceSamples>0);}
 }finally{lab.dispose();}
});
