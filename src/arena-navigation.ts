import {v,rotate,type V,type Q,type RagdollLab} from './ragdoll.ts';
import {galleryRoute} from './gallery-navigation.ts';
import {clearSnapshotSegment} from './obstacle-segment-index.ts';
import {TIMBER,TIMBER_HALF,arenaHalf} from './arena-layout.ts';
import {CROSSINGS,BRIDGE_WIDTH,creekCenter,creekWidthScale} from './timber-terrain.ts';
export type Obstacle={x:number;z:number;r:number;unit?:number};
type NavigationCounters={steerCalls:number;arenaBuilds:number;corpseBuilds:number;pathSearches:number;obstacleTests:number;routeGridBuilds:number;routeGridHits:number;routeEdgeChecks:number;routeEdgeHits:number};
const navigationCounters:NavigationCounters={steerCalls:0,arenaBuilds:0,corpseBuilds:0,pathSearches:0,obstacleTests:0,routeGridBuilds:0,routeGridHits:0,routeEdgeChecks:0,routeEdgeHits:0};
let profileNavigation=false;
export function setNavigationProfiling(enabled:boolean){profileNavigation=enabled;for(const k of Object.keys(navigationCounters) as (keyof NavigationCounters)[])navigationCounters[k]=0;}
export function readNavigationProfiling(){return {...navigationCounters};}
const distance=(a:V,b:V)=>Math.hypot(a.x-b.x,a.z-b.z);
const clamp=(a:number,l:number,h:number)=>Math.max(l,Math.min(h,a));
// A prone body is a local stepping obstacle, not a wall in the route
// planner. Tall portions/piles still block routes. Use real local ground.
function corpseTop(p:RagdollLab['parts'][number],y:number,rotation?:Q,verticalAxis?:V){
 const s=p.def.size;
 if(p.def.form==='ball')return y+s.x/2;
 const q=rotation??p.body.rotation();
 if(p.def.form==='capsule'){
  const axis=verticalAxis??rotate(v(0,1,0),q);
  return y+s.x/2+Math.abs(axis.y)*(s.y-s.x)/2;
 }
 const a=rotate(v(s.x/2,0,0),q),b=rotate(v(0,s.y/2,0),q),c=rotate(v(0,0,s.z/2),q);
 return y+Math.abs(a.y)+Math.abs(b.y)+Math.abs(c.y);
}
export function corpseObstacles(lab:RagdollLab,unit=-1,blockingOnly=false,yardOnly=false):Obstacle[]{
 if(profileNavigation)navigationCounters.corpseBuilds++;
 const result:Obstacle[]=[];
 for(const i of lab.limpUnits){if(i===unit||lab.sinkingUnits.has(i))continue;const rig=lab.units[i];if(!rig)continue;
  for(const p of rig.values()){
   if(!/head|torso|pelvis|thigh|shin/.test(p.def.name))continue;
   const q=p.body.translation(),s=p.def.size;
   const floor=lab.supportHeight(q.x,q.z,q.y+.12);
   if(q.y-floor>1.3||q.y-floor<-.3)continue;
   if(yardOnly&&lab.arena==='timber'&&floor-lab.groundHeight(q.x,q.z)>2.35)continue;
   // Read a non-spherical pose once; reuse it for height and radius in
   // this synchronous query only. Nothing is cached across solver steps.
   const rotation=p.def.form==='ball'?undefined:p.body.rotation();
   const axis=rotation?rotate(v(0,1,0),rotation):undefined;
   if(blockingOnly&&corpseTop(p,q.y,rotation,axis)-floor<=.58)continue;
   const r=p.def.form==='ball'?s.x/2:p.def.form==='capsule'?s.x/2+Math.hypot(axis!.x,axis!.z)*(s.y-s.x)/2:Math.hypot(s.x,s.z)/2+s.y/2*Math.hypot(axis!.x,axis!.z);
   result.push({x:q.x,z:q.z,r:r+.28,unit:i});
  }
 }return result;
}
type SteppingPart=RagdollLab['parts'][number];
type SteppingPose={point:V;top?:number;floor?:number};
type SteppingPhase={world:RagdollLab['world'];tick:number;poses:Map<SteppingPart,SteppingPose>};
const steppingPhases=new WeakMap<RagdollLab,SteppingPhase>();
// Share only within the contiguous controller pass, before any body
// is solved or moved. Normal standalone calls always take fresh poses.
export function withCorpseStepGeometry<T>(lab:RagdollLab,reads:()=>T):T{
 if(!lab.limpUnits.size)return reads();
 const previous=steppingPhases.get(lab);
 if(previous?.world===lab.world&&previous.tick===lab.simulationTick)return reads();
 steppingPhases.set(lab,{world:lab.world,tick:lab.simulationTick,poses:new Map()});
 try{return reads();}finally{if(previous)steppingPhases.set(lab,previous);else steppingPhases.delete(lab);}
}
export function lowObstacleHeightAhead(lab:RagdollLab,unit:number,start:V,dir:V,walkerFloor?:number){
 const phase=steppingPhases.get(lab),poses=phase?.world===lab.world&&phase.tick===lab.simulationTick?phase.poses:undefined;
 let height=0;
 for(const i of lab.limpUnits){if(i===unit||lab.sinkingUnits.has(i))continue;for(const p of lab.units[i]?.values()??[]){
  let known=poses?.get(p);
  const q=known?.point??p.body.translation();
  if(poses&&!known){known={point:q};poses.set(p,known);}
  const dx=q.x-start.x,dz=q.z-start.z,along=dx*dir.x+dz*dir.z,side=Math.abs(dx*dir.z-dz*dir.x);
  // Only locally reachable parts can affect this step. Test the original
  // strict corridor first; do not query distant terrain/shape geometry.
  if(!(along>-.12&&along<.95&&side<.46))continue;
  let top=known?.top,floor=known?.floor;
  if(top===undefined){
   floor=lab.supportHeight(q.x,q.z,q.y+.12);top=corpseTop(p,q.y)-floor;
   if(known){known.top=top;known.floor=floor;}
  }
  if(top<.10||top>.58)continue;
  // XZ overlap is not an obstacle when the body is on another level.
  // Leave over one metre for the steepest usable local slope within
  // this short probe, and preserve the original same-floor shape test.
  if(walkerFloor!==undefined&&floor!==undefined&&Math.abs(floor-walkerFloor)>1.10)continue;
  height=Math.max(height,top);
 }}return height;
}
export function lowObstacleAhead(lab:RagdollLab,unit:number,start:V,dir:V,walkerFloor?:number){
 return lowObstacleHeightAhead(lab,unit,start,dir,walkerFloor)>0;
}
// The gallery graph handles walking on top. Ground A* should not turn
// a roof-height floor into a wall; supports and steep deck/ramp transitions
// still physically and navigationally block the yard.
function highGalleryFloor(lab:RagdollLab,b:(typeof TIMBER.blocks)[number]){
 if(!b.walkable||b.size.y>.32||Math.abs(b.q.x)+Math.abs(b.q.z)>.001||b.p.y-b.size.y/2<2.8)return false;
 const bottom=b.p.y-b.size.y/2;
 for(const x of [-.5,0,.5])for(const z of [-.5,0,.5]){
  const o=rotate(v(b.size.x*x,0,b.size.z*z),b.q);
  if(bottom-lab.groundHeight(b.p.x+o.x,b.p.z+o.z)<2.57)return false;
 }
 return true;
}
function buildStaticArenaObstacles(lab:RagdollLab):Obstacle[]{
 const result:Obstacle[]=[];
 if(lab.arena==='timber'&&lab.staticColliders.length)for(const b of TIMBER.blocks){
  if(b.bridge||b.navIgnore||highGalleryFloor(lab,b))continue;
  if(b.shape==='cylinder'&&Math.abs(b.q.x)<.001&&Math.abs(b.q.z)<.001){result.push({x:b.p.x,z:b.p.z,r:b.size.x/2+.32});continue;}
  const longX=b.size.x>b.size.z,long=Math.max(b.size.x,b.size.z),short=Math.min(b.size.x,b.size.z),n=Math.max(1,Math.ceil(long/Math.max(short,.9)));
  for(let i=0;i<n;i++){const d=(i+.5)*long/n-long/2,o=rotate(v(longX?d:0,0,longX?0:d),b.q);result.push({x:b.p.x+o.x,z:b.p.z+o.z,r:Math.hypot(short/2,long/n/2)+.32});}
 }
 if(lab.arena==='timber'&&lab.staticColliders.length){
  for(let x=-19.5;x<=19.5;x+=1){
   if(CROSSINGS.some(c=>Math.abs(x-c)<BRIDGE_WIDTH/2+.24))continue;
   for(let dz=-1.85;dz<=1.85;dz+=.92)result.push({x,z:creekCenter(x)+dz*creekWidthScale(x),r:.78});
  }
 }
 return result;
}
function buildPropObstacles(lab:RagdollLab):Obstacle[]{
 const result:Obstacle[]=[];
 for(const p of lab.props){
  const pos=p.body.translation(),size=p.def.size;
  if(pos.y>2.2+size.y/2||pos.y<-.5)continue;
  const r=p.def.form==='cylinder'?Math.max(size.x/2,Math.abs(rotate(v(0,1,0),p.body.rotation()).y)<.8?size.y/2:0):Math.hypot(size.x,size.z)/2;
  result.push({x:pos.x,z:pos.z,r:r+.40});
 }
 return result;
}
export function arenaObstacles(lab:RagdollLab):Obstacle[]{
 if(profileNavigation)navigationCounters.arenaBuilds++;
 return [...buildStaticArenaObstacles(lab),...buildPropObstacles(lab)];
}
type ObstacleCache={world:RagdollLab['world'];arena:string;tick:number;fixed:Obstacle[];all:Obstacle[]};
const obstacleCaches=new WeakMap<RagdollLab,ObstacleCache>();
function navigationObstacles(lab:RagdollLab):Obstacle[]{
 const tick=lab.simulationTick;let cache=obstacleCaches.get(lab);
 if(!cache||cache.world!==lab.world||cache.arena!==lab.arena){
  if(profileNavigation)navigationCounters.arenaBuilds++;
  const fixed=buildStaticArenaObstacles(lab),dynamic=[...buildPropObstacles(lab),...corpseObstacles(lab,-1,true,true)];
  cache={world:lab.world,arena:lab.arena,tick,fixed,all:[...fixed,...dynamic]};obstacleCaches.set(lab,cache);
 }else if(tick-cache.tick>=6){
  const dynamic=[...buildPropObstacles(lab),...corpseObstacles(lab,-1,true,true)];
  cache.all=[...cache.fixed,...dynamic];cache.tick=tick;
 }
 return cache.all;
}
export function clearSegment(a:V,b:V,obstacles:Obstacle[]){
 if(profileNavigation)navigationCounters.obstacleTests+=obstacles.length;
 const dx=b.x-a.x,dz=b.z-a.z,l=dx*dx+dz*dz,minX=Math.min(a.x,b.x),maxX=Math.max(a.x,b.x),minZ=Math.min(a.z,b.z),maxZ=Math.max(a.z,b.z);
 for(const o of obstacles){
  if(o.x+o.r<minX||o.x-o.r>maxX||o.z+o.r<minZ||o.z-o.r>maxZ)continue;
  const ax=a.x-o.x,az=a.z-o.z;
  if(ax*ax+az*az<o.r*o.r&&ax*dx+az*dz>=0)continue;
  const t=l>1e-8?clamp(((o.x-a.x)*dx+(o.z-a.z)*dz)/l,0,1):0;
  if((a.x+dx*t-o.x)**2+(a.z+dz*t-o.z)**2<o.r*o.r)return false;
 }
 return true;
}
function makeSegmentTester(obstacles:Obstacle[]){
 const cell=2.5,buckets=new Map<number,number[]>(),seen=new Uint32Array(obstacles.length);let stamp=0;
 const key=(x:number,z:number)=>(x+128)*512+(z+128);
 for(let i=0;i<obstacles.length;i++){
  const o=obstacles[i],x0=Math.floor((o.x-o.r)/cell),x1=Math.floor((o.x+o.r)/cell),z0=Math.floor((o.z-o.r)/cell),z1=Math.floor((o.z+o.r)/cell);
  for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){const k=key(x,z),list=buckets.get(k);if(list)list.push(i);else buckets.set(k,[i]);}
 }
 return (aX:number,aZ:number,bX:number,bZ:number)=>{
  const dx=bX-aX,dz=bZ-aZ,l=dx*dx+dz*dz,minX=Math.floor(Math.min(aX,bX)/cell),maxX=Math.floor(Math.max(aX,bX)/cell),minZ=Math.floor(Math.min(aZ,bZ)/cell),maxZ=Math.floor(Math.max(aZ,bZ)/cell);
  if(++stamp===0xffffffff){seen.fill(0);stamp=1;}
  for(let z=minZ;z<=maxZ;z++)for(let x=minX;x<=maxX;x++){
   const list=buckets.get(key(x,z));if(!list)continue;
   for(const i of list){
    if(seen[i]===stamp)continue;seen[i]=stamp;
    if(profileNavigation)navigationCounters.obstacleTests++;
    const o=obstacles[i],ax=aX-o.x,az=aZ-o.z;
    if(ax*ax+az*az<o.r*o.r&&ax*dx+az*dz>=0)continue;
    const t=l>1e-8?clamp(((o.x-aX)*dx+(o.z-aZ)*dz)/l,0,1):0;
    if((aX+dx*t-o.x)**2+(aZ+dz*t-o.z)**2<o.r*o.r)return false;
   }
  }
  return true;
 };
}
type HeapNode={node:number;g:number;f:number};
function heapPush(heap:HeapNode[],entry:HeapNode){
 let i=heap.length;heap.push(entry);
 while(i>0){const p=(i-1)>>1;if(heap[p].f<=entry.f)break;heap[i]=heap[p];i=p;}
 heap[i]=entry;
}
function heapPop(heap:HeapNode[]):HeapNode|undefined{
 if(!heap.length)return undefined;
 const first=heap[0],last=heap.pop()!;
 if(heap.length){let i=0;while(true){const l=i*2+1,r=l+1;if(l>=heap.length)break;const c=r<heap.length&&heap[r].f<heap[l].f?r:l;if(heap[c].f>=last.f)break;heap[i]=heap[c];i=c;}heap[i]=last;}
 return first;
}
const routeDirections=[[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[-1,1],[1,-1],[1,1]].map(([x,z])=>({x,z,length:Math.hypot(x,z)}));
type RouteScratch={cost:Float64Array;prev:Int32Array;closed:Uint8Array};
type RouteGrid={free:Uint8Array;clearIndexed:ReturnType<typeof makeSegmentTester>;edges?:Uint8Array};
const routeScratch=new Map<number,RouteScratch>();
const routeGrids=new WeakMap<Obstacle[],Map<number,RouteGrid>>();
function buildRouteGrid(obstacles:Obstacle[],step:number,side:number,lo:number):RouteGrid{
 if(profileNavigation)navigationCounters.routeGridBuilds++;
 const free=new Uint8Array(side*side);free.fill(1);
 const margin=0;
 for(const o of obstacles){
  const radius=o.r+margin,r2=radius*radius;
  const x0=clamp(Math.floor((o.x-radius-lo)/step),0,side-1),x1=clamp(Math.ceil((o.x+radius-lo)/step),0,side-1);
  const z0=clamp(Math.floor((o.z-radius-lo)/step),0,side-1),z1=clamp(Math.ceil((o.z+radius-lo)/step),0,side-1);
  for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){const dx=lo+x*step-o.x,dz=lo+z*step-o.z;if(dx*dx+dz*dz<r2)free[x+side*z]=0;}
 }
 const clearIndexed=makeSegmentTester(obstacles);
 return {free,clearIndexed};
}
function getRouteGrid(obstacles:Obstacle[],half:number,step:number,side:number,lo:number,reuseSnapshot:boolean):RouteGrid{
 if(!reuseSnapshot)return buildRouteGrid(obstacles,step,side,lo);
 // Only the private navigation snapshots are immutable for their lifetime.
 // Old snapshots become collectible; no extension of the six-tick refresh.
 let grids=routeGrids.get(obstacles);
 if(!grids){grids=new Map();routeGrids.set(obstacles,grids);}
 const previous=grids.get(half);
 if(previous){if(profileNavigation)navigationCounters.routeGridHits++;return previous;}
 const grid=buildRouteGrid(obstacles,step,side,lo);
 // Keep each direction independent: a segment may leave an obstacle
 // which it couldn't enter, even if its other endpoint is identical.
 if(obstacles.length>=96&&side<=80)grid.edges=new Uint8Array(side*side*routeDirections.length);
 grids.set(half,grid);return grid;
}
// Public callers get a fresh grid by default; opt in only with an immutable snapshot.
export function routeAround(start:V,goal:V,obstacles:Obstacle[],half=12,reuseSnapshot=false):V[]{
 if(profileNavigation)navigationCounters.pathSearches++;
 // The same exact circle predicate already serves the private steering check.
 // Reuse it for smoothing and entry/exit only for opted-in immutable snapshots.
 const clearRoute=(a:V,b:V)=>reuseSnapshot?clearCached(a,b,obstacles):clearSegment(a,b,obstacles);
 if(!obstacles.length||clearRoute(start,goal))return [goal];
 const step=half===12?.65:.60,side=half===12?33:Math.floor((half-1.2)*2/step)+1,lo=-(side-1)*step/2,N=side*side;
 const world=(i:number)=>lo+i*step;
 const pos=(i:number)=>v(world(i%side),0,world(Math.floor(i/side)));
 const nearest=(p:V)=>({x:clamp(Math.round((p.x-lo)/step),0,side-1),z:clamp(Math.round((p.z-lo)/step),0,side-1)});
 const {free,clearIndexed,edges}=getRouteGrid(obstacles,half,step,side,lo,reuseSnapshot);
 const choose=(p:V,fromStart=false)=>{
  const c=nearest(p);let best=-1,bestD=Infinity;
  for(let radius=0;radius<side;radius++){
   const x0=Math.max(0,c.x-radius),x1=Math.min(side-1,c.x+radius),z0=Math.max(0,c.z-radius),z1=Math.min(side-1,c.z+radius);
   for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
    if(radius>0&&Math.max(Math.abs(x-c.x),Math.abs(z-c.z))!==radius)continue;
    const i=x+side*z;if(!free[i])continue;
    const qX=world(x),qZ=world(z),dx=qX-p.x,dz=qZ-p.z,d=dx*dx+dz*dz;if(d>=bestD)continue;
    if(fromStart&&!clearIndexed(p.x,p.z,qX,qZ))continue;
    best=i;bestD=d;
   }
   if(best>=0)return best;
  }
  return -1;
 };
 const from=choose(start,true),to=choose(goal);if(from<0||to<0)return [];
 const toX=to%side,toZ=Math.floor(to/side);
 const heuristic=(i:number)=>{const dx=Math.abs(i%side-toX),dz=Math.abs(Math.floor(i/side)-toZ),lo=Math.min(dx,dz),hi=Math.max(dx,dz);return step*(hi+(Math.SQRT2-1)*lo);};
 // Live arena grids have just two dimensions. Their synchronous A*
 // searches can reuse the same numeric buffers, never returned paths.
 // External/mutable query inputs keep private scratch.
 const reuseScratch=reuseSnapshot&&(half===12||half===TIMBER_HALF);
 const scratch=(reuseScratch?routeScratch.get(side):undefined)??{cost:new Float64Array(N),prev:new Int32Array(N),closed:new Uint8Array(N)};
 if(reuseScratch)routeScratch.delete(side);
 const {cost,prev,closed}=scratch,open:HeapNode[]=[];
 cost.fill(Infinity);prev.fill(-1);closed.fill(0);
 cost[from]=0;heapPush(open,{node:from,g:0,f:heuristic(from)});
 while(open.length){
  const entry=heapPop(open)!;const node=entry.node;if(closed[node]||entry.g>cost[node]+1e-9)continue;
  if(node===to)break;closed[node]=1;const x=node%side,z=Math.floor(node/side);
  for(let dir=0;dir<routeDirections.length;dir++){
   const {x:dx,z:dz,length}=routeDirections[dir];
   const X=x+dx,Z=z+dz;if(X<0||X>=side||Z<0||Z>=side)continue;
   const i=X+side*Z;if(!free[i]||closed[i])continue;
   if(dx&&dz&&(!free[x+dx+side*z]||!free[x+side*(z+dz)]))continue;
   const key=node*routeDirections.length+dir,remembered=edges?.[key]??0;
   let clear:boolean;
   if(remembered){
    if(profileNavigation)navigationCounters.routeEdgeHits++;
    clear=remembered===1;
   }else{
    if(profileNavigation)navigationCounters.routeEdgeChecks++;
    clear=clearIndexed(world(x),world(z),world(X),world(Z));
    if(edges)edges[key]=clear?1:2;
   }
   if(!clear)continue;
   const g=cost[node]+step*length;
   if(g<cost[i]){cost[i]=g;prev[i]=node;heapPush(open,{node:i,g,f:g+heuristic(i)});}
  }
 }
 if(!Number.isFinite(cost[to])){if(reuseScratch)routeScratch.set(side,scratch);return [];}
 const path:V[]=[];for(let i=to;i!==-1;i=prev[i])path.push(pos(i));
 if(reuseScratch)routeScratch.set(side,scratch);
 path.reverse();
 if(clearRoute(path[path.length-1],goal))path.push(goal);
 const smooth:V[]=[];let current=start,index=0;
 while(index<path.length){
  let j=path.length-1;while(j>index&&!clearRoute(current,path[j]))j--;
  const p=path[j];if(distance(current,p)>.04)smooth.push(p);current=p;index=j+1;
 }
 return smooth;
}
const countSnapshotTests=(n:number)=>{navigationCounters.obstacleTests+=n;};
// Small snapshots are cheaper to scan directly; use indexing only for dense maps.
const clearCached=(a:V,b:V,obstacles:Obstacle[])=>obstacles.length<96?clearSegment(a,b,obstacles):clearSnapshotSegment(a,b,obstacles,profileNavigation?countSnapshotTests:undefined);
export class ArenaNavigation{
 private path:V[]=[];private goal:V|null=null;private refresh=0;private followingGallery=false;private exitKeep:{goal:V;waypoint:V;anchor:V;idling:number;locked:boolean}|null=null;
 reset(){this.path=[];this.goal=null;this.refresh=0;this.followingGallery=false;this.exitKeep=null;}
 steer(lab:RagdollLab,start:V,goal:V,dt:number,unit=-1,steadyExit=false){
  if(profileNavigation)navigationCounters.steerCalls++;
  if(lab.arena==='timber'&&lab.staticColliders.length&&(goal.y>.45||this.followingGallery||start.y-lab.groundHeight(start.x,start.z)>1.55)){
   const floor=lab.supportHeight(start.x,start.z,start.y-.45);
   const keep=steadyExit&&goal.y<=.45,old=this.exitKeep;
   const sameGoal=!!(keep&&old&&old.goal.x===goal.x&&old.goal.y===goal.y&&old.goal.z===goal.z);
   // Normal cornering stays untouched. A loaded walker has to remain
   // inside one small patch for more than a full stride before it can
   // ignore a backwards request on the same supported landing.
   const stalled=sameGoal&&old&&distance(start,old.anchor)<.67;
   const locked=sameGoal&&!!old?.locked;
   const prior=old&&(locked||stalled&&old.idling>=1.20)?old.waypoint:null;
   const route=galleryRoute(v(start.x,floor,start.z),goal,this.followingGallery,prior,locked);
   this.followingGallery=!!route?.onDeck;
   if(keep&&route?.onDeck){
    const staysLocked=!!route.heldExit||locked&&route.waypoint===prior;
    if(stalled){old.waypoint=route.waypoint;old.idling=Math.min(2,old.idling+dt);old.locked=staysLocked;}
    else this.exitKeep={goal:{...goal},waypoint:route.waypoint,anchor:{...start},idling:0,locked:staysLocked};
   }else this.exitKeep=null;
   if(route?.onDeck){this.path=[];this.goal=null;this.refresh=0;return route.waypoint;}
   if(route)goal=route.waypoint;
  }
  const obstacles=navigationObstacles(lab);
  if(!obstacles.length||clearCached(start,goal,obstacles)){this.reset();return goal;}
  this.refresh-=dt;
  if(this.refresh<=0||!this.goal||distance(this.goal,goal)>.8){this.path=routeAround(start,goal,obstacles,arenaHalf(lab.arena),true);this.goal={...goal};this.refresh=.4;}
  while(this.path.length>1&&distance(start,this.path[0])<.95&&clearCached(start,this.path[1],obstacles))this.path.shift();
  if(!this.path.length){
   const inside=obstacles.filter(o=>distance(start,v(o.x,0,o.z))<o.r);
   if(!inside.length)return null;
   const penetration=(p:V)=>inside.reduce((sum,o)=>sum+Math.max(0,o.r-distance(p,v(o.x,0,o.z)))**2,0);
   const initial=penetration(start);let best:V|null=null,score=Infinity;
   for(const radius of [.35,.65,1.05])for(let i=0;i<24;i++){
    const a=i*Math.PI/12,p=v(start.x+Math.sin(a)*radius,0,start.z+Math.cos(a)*radius);
    if(Math.abs(p.x)>arenaHalf(lab.arena)-.5||Math.abs(p.z)>arenaHalf(lab.arena)-.5)continue;
    if(obstacles.some(o=>!inside.includes(o)&&!clearSegment(start,p,[o])))continue;
    const cost=penetration(p);if(cost>=initial-.0001)continue;
    const value=cost*12+distance(p,goal)*.12+radius*.12;
    if(value<score){score=value;best=p;}
   }
   return best;
  }
  return this.path[0];
 }
}
