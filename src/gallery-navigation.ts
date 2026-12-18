import {GALLERY_GRADES,gradeStart} from './reference-galleries.ts';
import type {V} from './ragdoll.ts';
const d=(a:V,b:V)=>Math.hypot(a.x-b.x,a.z-b.z);
const mix=(a:V,b:V,t:number):V=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t});
type Edge={a:number;b:number;width:number};
const nodes:V[]=[],edges:Edge[]=[];
function node(p:V){const i=nodes.findIndex(q=>d(q,p)<.01&&Math.abs(q.y-p.y)<.01);if(i>=0)return i;nodes.push(p);return nodes.length-1;}
function edge(a:V,b:V,width:number){edges.push({a:node(a),b:node(b),width});}
const p=(x:number,y:number,z:number)=>({x,y,z});
edge(p(-7.3,3.25,-12.1),p(-11,3.25,-9.6),2.65);
edge(p(-11,3.25,-9.6),p(-14.65,3.25,-10.6),2.65);
edge(p(-17,2.7,2.1),p(-14,2.7,3.8),2.25);
edge(p(7.3,3.25,-12.1),p(11.9,3.25,-9.3),2.65);
edge(p(11.9,3.25,-9.3),p(15.7,3.25,-5.7),2.65);
edge(p(15.7,3.25,-5.7),p(16.1,3.25,-3.9),2.65);
const portals:number[]=[];
for(const g of GALLERY_GRADES){
 const s=gradeStart(g);edge(g.high,s,g.width);edge(s,g.low,g.width);
 if(g.low.y===0){const n=d(g.low,g.high),exit=p(g.low.x+(g.low.x-g.high.x)/n*1.1,0,g.low.z+(g.low.z-g.high.z)/n*1.1);edge(g.low,exit,g.width);portals.push(node(exit));}
}
const rightStair=GALLERY_GRADES.find(g=>g.name==='right stair');
const rightLanding=rightStair?nodes.find(n=>d(n,rightStair.high)<.01&&Math.abs(n.y-rightStair.high.y)<.01):null;
type Projection={edge:Edge;t:number;point:V;distance:number};
function project(pos:V):Projection|null{
 let best:Projection|null=null,score=Infinity;
 for(const e of edges){const a=nodes[e.a],b=nodes[e.b],dx=b.x-a.x,dz=b.z-a.z,t=Math.max(0,Math.min(1,((pos.x-a.x)*dx+(pos.z-a.z)*dz)/(dx*dx+dz*dz))),q=mix(a,b,t),dist=d(pos,q),height=Math.abs(pos.y-q.y);
  if(dist>e.width/2+.24||height>.48)continue;
  const cost=dist+height*2;if(cost<score){score=cost;best={edge:e,t,point:q,distance:dist};}
 }
 return best;
}
// Small static graph; precompute node-to-node paths once.
const count=nodes.length,weights=Array.from({length:count},(_,i)=>Array.from({length:count},(_,j)=>i===j?0:Infinity)),next=Array.from({length:count},()=>Array<number>(count).fill(-1));
for(const e of edges){weights[e.a][e.b]=weights[e.b][e.a]=d(nodes[e.a],nodes[e.b]);next[e.a][e.b]=e.b;next[e.b][e.a]=e.a;}
for(let k=0;k<count;k++)for(let i=0;i<count;i++)for(let j=0;j<count;j++)if(weights[i][k]+weights[k][j]<weights[i][j]){weights[i][j]=weights[i][k]+weights[k][j];next[i][j]=next[i][k];}
function nodePath(a:number,b:number){const result=[nodes[a]];while(a!==b){a=next[a][b];if(a<0)return [];result.push(nodes[a]);}return result;}
function endpoints(s:Projection){return [s.edge.a,s.edge.b].map(n=>({n,cost:d(s.point,nodes[n])}));}
function between(a:Projection,b:Projection):V[]{
 let best=Infinity,result:V[]=[];
 if(a.edge===b.edge){best=d(a.point,b.point);result=[b.point];}
 for(const s of endpoints(a))for(const t of endpoints(b)){const cost=s.cost+weights[s.n][t.n]+t.cost;if(cost<best){best=cost;result=[...nodePath(s.n,t.n),b.point];}}
 return result;
}
function portalFor(s:Projection){let best=Infinity,result=-1;for(const e of endpoints(s))for(const n of portals){const cost=e.cost+weights[e.n][n];if(cost<best){best=cost;result=n;}}return result;}
function exitPath(s:Projection,n:number){let best=Infinity,result:V[]=[];for(const e of endpoints(s)){const cost=e.cost+weights[e.n][n];if(cost<best){best=cost;result=nodePath(e.n,n);}}return result;}
// A heavy footman can briefly step back across the ordinary waypoint
// radius while turning on the flat landing. Only keep the already-chosen
// next landing node when both nodes are adjacent on the same supported run.
function holdExitCorner(start:V,prior:V|null,back:V,exit:number,locked:boolean){
 if(back!==rightLanding||!prior||prior===back||(!locked&&d(start,back)>1.02)||Math.abs(prior.y-back.y)>.05)return false;
 const a=nodes.indexOf(back),b=nodes.indexOf(prior);
 if(a<0||b<0||next[a][exit]!==b)return false;
 const run=Math.hypot(prior.x-back.x,prior.z-back.z);
 if(run<.10)return false;
 const ux=(prior.x-back.x)/run,uz=(prior.z-back.z)/run,dx=start.x-back.x,dz=start.z-back.z;
 const along=dx*ux+dz*uz;
 return along>-.42&&along<run&&Math.abs(dx*uz-dz*ux)<.66&&Math.abs(start.y-back.y)<.18;
}
export type GalleryRoute={waypoint:V;onDeck:boolean;heldExit?:true};
// Height is the support plane, not the pelvis centre. Ground A* remains
// responsible for approaching an entrance and travelling between structures.
export function galleryRoute(start:V,goal:V,following=false,priorExit:V|null=null,locked=false):GalleryRoute|null{
 const a=project(start),b=goal.y>.45?project(goal):null;
 if(!a&&!b)return null;
 const enter=b?portalFor(b):-1,exit=a?portalFor(a):-1;
 const onDeck=!!a&&(start.y>.40||following||!!b&&enter===exit);
 if(onDeck&&a){
  const path=b?between(a,b):[];
  if(path.length){
   // Correct lateral drift before a turn; never shortcut across a gap.
   if(a.distance>.68&&d(start,a.point)>.3)return {waypoint:a.point,onDeck:true};
   for(const q of path)if(d(start,q)>.78)return {waypoint:q,onDeck:true};
   return {waypoint:goal,onDeck:true};
  }
  if(exit>=0&&d(start,nodes[exit])>.40){const route=exitPath(a,exit);for(const q of route)if(d(start,q)>.78)return holdExitCorner(start,priorExit,q,exit,locked)?{waypoint:priorExit!,onDeck:true,heldExit:true}:{waypoint:q,onDeck:true};}
 }
 if(b&&enter>=0)return {waypoint:nodes[enter],onDeck:false};
 return null;
}
