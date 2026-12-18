import {LOG_TRAP,logTrapPoint} from './arena-layout.ts';
import {evaluatePlacement} from './sandbox-catalog.ts';
import {v,type RagdollLab,type Team,type V} from './ragdoll.ts';

type DemoFighter='plain'|'footman'|'bowman'|'frost-bowman'|'fist'|'powder'|'thunder';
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

// An opt-in prototype matchup against shields and short-range pressure.
// Reuse the validated demo anchors and seed so classic control and Frost
// rounds differ in one archer rather than randomizing the whole fight.
export function planFrostSkirmish(lab:RagdollLab):DemoPlacement[]|null{
 const classic=planDemoBattle(lab);
 return classic?.map(p=>p.kind==='bowman'?{...p,kind:'frost-bowman'}:p)??null;
}

// Owning opposite banks of the real log run gives the two shield lines
// a reason to exist. Neither side starts inside the rack or takes scripted
// damage. Positions stay fixed: a blocked slot refuses the entire lineup.
const rampartRoster:readonly [DemoFighter,Team,number,number][]=[
 ['footman','red',-1.65,5.25],['footman','red',-3.15,3.8],
 ['frost-bowman','red',-4.1,5.8],['fist','red',-3.3,7.8],
 ['footman','blue',1.65,5.5],['footman','blue',3.15,3.8],
 ['powder','blue',4.2,5.85],['thunder','blue',3.3,7.8],
];
export function planRampartBattle(lab:RagdollLab):DemoPlacement[]|null{
 if(lab.arena!=='timber'||lab.dummyCount!==0||lab.destruction.logsReleased)return null;
 const plan:DemoPlacement[]=[];
 for(const [kind,team,x,z] of rampartRoster){
  const at=logTrapPoint(v(LOG_TRAP.p.x+x,0,LOG_TRAP.p.z+z));
  const yaw=LOG_TRAP.yaw+(team==='red'?Math.PI/2:-Math.PI/2);
  const {point}=evaluatePlacement(lab,kind,v(at.x,lab.groundHeight(at.x,at.z),at.z),yaw);
  if(!point)return null;
  plan.push({kind,team,point,yaw,seed:7703+plan.length*73});
 }
 return plan;
}

// Fixed 8v8 positions chosen for both arenas, including the actual gaps
// between Timber scenery. No nearest-free relocation or user reset.
const crowdKinds:readonly DemoFighter[]=['footman','plain','thunder','fist','bowman','plain','powder','plain'];
const timberColumns:readonly [number,number][]=[[-7,7],[-4,8],[-6,7],[-7,7],[-7,7],[-7,7],[-7,8],[-7,7]];
export type CrowdTrialSize=16|20;
// Four additional clear anchors use the same positions and seeds as the
// 20-fighter renderer comparison. The existing 8v8 trial is unchanged.
const crowdExtra:readonly [Team,number,number][]=[['red',-10.6,-4.6],['blue',10.6,-4.6-2.3],['red',-10.6,2.5],['blue',10.6,2.5+2.3]];
export function planCrowdTrial(lab:RagdollLab,size:CrowdTrialSize=16):DemoPlacement[]|null{
 if(lab.dummyCount!==0)return null;
 const plan:DemoPlacement[]=[];
 for(let i=0;i<crowdKinds.length;i++)for(const [side,team] of (['red','blue'] as const).entries()){
  const kind=crowdKinds[i],x=lab.arena==='timber'?timberColumns[i][side]:side===0?-7:7,z=(i-3.5)*2.1+(side===0?-.35:.35);
  const yaw=side===0?Math.PI/2:-Math.PI/2;
  const {point}=evaluatePlacement(lab,kind,v(x,lab.groundHeight(x,z),z),yaw);
  if(!point)return null;
  plan.push({kind,team,point,yaw,seed:4219+plan.length*73});
 }
 if(size===20)for(const [team,x,z] of crowdExtra){
  const yaw=team==='red'?Math.PI/2:-Math.PI/2;
  const {point}=evaluatePlacement(lab,'plain',v(x,lab.groundHeight(x,z),z),yaw);
  if(!point)return null;
  plan.push({kind:'plain',team,point,yaw,seed:42+plan.length*997});
 }
 return plan;
}
