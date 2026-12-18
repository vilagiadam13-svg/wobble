import {evaluatePlacement} from './sandbox-catalog.ts';
import {v,type RagdollLab,type Team,type V} from './ragdoll.ts';

type DemoFighter='footman'|'bowman'|'fist'|'powder'|'thunder'|'ram';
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
