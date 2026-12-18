import type {ArenaDecoration} from './arena-layout.ts';
import type {V} from './ragdoll.ts';

const CELL_SIZE=2;
const key=(x:number,z:number)=>Math.floor(x/CELL_SIZE)+','+Math.floor(z/CELL_SIZE);
type Entry={p:V;radius:number};
export function timberBrushContains(plants:readonly ArenaDecoration[]){
 const cells=new Map<string,Entry[]>();
 for(const plant of plants){
  const p=plant.p,radius=.55+Math.max(plant.size.x,plant.size.z)*.35,entry={p,radius};
  const loX=Math.floor((p.x-radius)/CELL_SIZE),hiX=Math.floor((p.x+radius)/CELL_SIZE);
  const loZ=Math.floor((p.z-radius)/CELL_SIZE),hiZ=Math.floor((p.z+radius)/CELL_SIZE);
  for(let x=loX;x<=hiX;x++)for(let z=loZ;z<=hiZ;z++){
   const k=x+','+z,list=cells.get(k);
   if(list)list.push(entry);else cells.set(k,[entry]);
  }
 }
 return (point:V)=>cells.get(key(point.x,point.z))?.some(d=>Math.abs(d.p.y-point.y)<.6&&Math.hypot(d.p.x-point.x,d.p.z-point.z)<d.radius)??false;
}
