import {evaluatePlacement} from './sandbox-catalog.ts';
import {v,type RagdollLab,type Team,type V} from './ragdoll.ts';

type DemoFighter='plain'|'footman'|'bowman'|'fist'|'powder'|'thunder'|'ram';
export type DemoPlacement={kind:DemoFighter;team:Team;point:V;yaw:number;seed:number};
const roster:readonly [DemoFighter,Team,number,number][]=[
 ['footman','red',0,-2.5],['bowman','red',-3.5,-4.7],['fist','red',3.5,-3.6],
 ['footman','blue',0,2.5],['powder','blue',3.5,4.7],['thunder','blue',-3.5,3.6],
];
// Planning reads only. An existing fighter or any occupied anchor aborts
// the whole preset instead of moving pieces, clearing the map, or changing prefs.
export function planDemoBattle(lab:RagdollLab):DemoPlacement[]|null{
 if(lab.dummyCount!==0)return null;
 const center=lab.arena==='timber'?-5.1:0;
 const plan:DemoPlacement[]=[];
 for(const [kind,team,defaultX,dz] of roster){
  const x=lab.arena==='timber'&&kind==='bowman'?-4.4:defaultX;
  const z=center+dz,yaw=team==='red'?0:Math.PI;
  const {point}=evaluatePlacement(lab,kind,v(x,lab.groundHeight(x,z),z),yaw);
  if(!point)return null;
  plan.push({kind,team,point,yaw,seed:4219+plan.length*73});
 }
 return plan;
}

// Fixed 8v8 positions chosen for both arenas, including the actual gaps
// between Timber scenery. No nearest-free relocation or user reset.
const crowdKinds:readonly DemoFighter[]=['footman','plain','thunder','fist','bowman','ram','powder','plain'];
const timberColumns:readonly [number,number][]=[[-7,7],[-4,8],[-6,7],[-7,7],[-7,7],[-7,7],[-7,8],[-7,7]];
export function planCrowdTrial(lab:RagdollLab):DemoPlacement[]|null{
 if(lab.dummyCount!==0)return null;
 const plan:DemoPlacement[]=[];
 for(let i=0;i<crowdKinds.length;i++)for(const [side,team] of (['red','blue'] as const).entries()){
  const kind=crowdKinds[i],x=lab.arena==='timber'?timberColumns[i][side]:side===0?-7:7,z=(i-3.5)*2.1+(side===0?-.35:.35);
  const yaw=side===0?Math.PI/2:-Math.PI/2;
  const {point}=evaluatePlacement(lab,kind,v(x,lab.groundHeight(x,z),z),yaw);
  if(!point)return null;
  plan.push({kind,team,point,yaw,seed:4219+plan.length*73});
 }
 return plan;
}
