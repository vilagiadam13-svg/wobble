import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v,add,rotate,sub,inv,mul} from '../src/ragdoll.ts';
import {TIMBER} from '../src/arena-layout.ts';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {GALLERY_GRADES,gradePoint} from '../src/reference-galleries.ts';
import {StaticSupportIndex} from '../src/static-support-index.ts';
await RAPIER.init();

// Frozen pre-index production narrow phase, kept independent of the
// runtime implementation so this remains a meaningful regression test.
function originalSupport(lab,x,z,maxY=Infinity){
 let h=lab.groundHeight(x,z);
 if(lab.arena!=='timber')return h;
 for(const b of TIMBER.blocks){
  if(!b.walkable)continue;
  const normal=rotate(v(0,1,0),b.q),top=add(b.p,mul(normal,b.size.y/2));
  if(normal.y<.5)continue;
  const y=top.y-(normal.x*(x-top.x)+normal.z*(z-top.z))/normal.y;
  if(y>maxY+.001||y<h)continue;
  const local=rotate(sub(v(x,y,z),b.p),inv(b.q));
  if(Math.abs(local.x)<=b.size.x/2+.001&&Math.abs(local.z)<=b.size.z/2+.001)h=y;
 }
 return h;
}
function queries(lab){
 const out=[];
 let seed=42;const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 for(let i=0;i<12000;i++){const x=rnd()*44-22,z=rnd()*44-22,maxY=i%5===0?Infinity:rnd()*6-1;out.push([x,z,maxY]);}
 // Exact top-face corners and edges, including the 1mm local tolerance,
 // plus both sides of the height cutoff. Exercise overlapping galleries,
 // stairs, bridges and ramp surfaces at their actual transformed points.
 for(const b of TIMBER.blocks.filter(b=>b.walkable)){
  for(const a of [-1,0,1])for(const c of [-1,0,1])for(const e of [-.00101,-.001,-.00099,0,.00099,.001,.00101]){
   const p=add(b.p,rotate(v(a*(b.size.x/2+e),b.size.y/2,c*(b.size.z/2+e)),b.q));
   for(const maxY of [p.y-.00101,p.y-.001,p.y-.00099,p.y+.01,Infinity])out.push([p.x,p.z,maxY]);
  }
 }
 for(let x=-22;x<=22;x+=2)for(let z=-22;z<=22;z+=2)for(const d of [-1e-8,0,1e-8])out.push([x+d,z-d,Infinity]);
 return out;
}
test('static index exactly preserves actual support-height results at every sampled query',()=>{
 const l=new RagdollLab();try{
  l.reset('standing',42,true,'timber');
  const index=new StaticSupportIndex(TIMBER.blocks),q=queries(l);
  const old=q.map(([x,z,y])=>originalSupport(l,x,z,y));
  const next=q.map(([x,z,y])=>index.height(x,z,y,l.groundHeight(x,z)));
  for(let i=0;i<q.length;i++){assert.ok(Object.is(old[i],next[i]),'exact numerical parity at '+JSON.stringify(q[i])+' '+old[i]+' vs '+next[i]);assert.ok(Object.is(old[i],l.supportHeight(...q[i])),'runtime supportHeight parity');}
  let total=0,max=0;for(const [x,z] of q){const count=index.candidateCount(x,z);total+=count;max=Math.max(max,count);}
  const average=total/q.length;assert.ok(average<index.faceCount*.35,'conservative index excludes most irrelevant faces');
  // Alternating timed batches on the same host. Measurements are
  // informative, not timing-based test assertions or client FPS claims.
  const timings=[];let checksum=0;
  for(let repeat=0;repeat<5;repeat++){
   const methods=repeat%2?['indexed','original']:['original','indexed'];
   const t={};for(const method of methods){const start=performance.now();let sum=0;
    for(const [x,z,y] of q)sum+=method==='original'?originalSupport(l,x,z,y):l.supportHeight(x,z,y);
    t[method]=performance.now()-start;checksum+=sum;
   }timings.push(t);
  }
  console.log('STATIC_SUPPORT_INDEX',JSON.stringify({queries:q.length,faceCount:index.faceCount,averageCandidates:average,maxCandidates:max,exactMatches:q.length,timings,checksum}));
  assert.ok(Number.isFinite(checksum));
 }finally{l.dispose();}
});
test('index preserves source ordering and maximum-height cutoff for overlapping and tilted faces',()=>{
 const b=(y,q={x:0,y:0,z:0,w:1})=>({p:v(-2,y,2),size:v(2,.2,2),q,walkable:true});
 const blocks=[b(1),b(3),b(2),b(2.5,{x:Math.sin(.2),y:0,z:0,w:Math.cos(.2)}),{...b(10),walkable:false}];
 const index=new StaticSupportIndex(blocks);
 assert.equal(index.height(-2,2,Infinity,-.4),3.1);
 assert.equal(index.height(-2,2,2.4,-.4),2.1);
 assert.equal(index.height(-2,2,-1,.4),.4,'ground semantics unchanged');
 assert.equal(index.height(100,100,Infinity,-.5),-.5);
 assert.equal(index.faceCount,4);
});

test('indexed support queries preserve every real controller trajectory and physical transform',()=>{
 const index=new StaticSupportIndex(TIMBER.blocks),g=GALLERY_GRADES.find(g=>g.low.y===0),a=gradePoint(g,1),b=gradePoint(g,0);
 const routes=[
  {name:'natural uphill',start:v(-15,.008552852120109072,1),goal:v(-15,.3677113382298456,-2),yaw:Math.PI,seed:42,ticks:240},
  {name:'natural downhill',start:v(-15,.3677113382298456,-2),goal:v(-15,.008552852120109072,1),yaw:2*Math.PI,seed:167,ticks:360},
  {name:'gallery up',start:a,goal:b,yaw:Math.atan2(b.x-a.x,b.z-a.z),seed:42,ticks:900},
  {name:'gallery down',start:b,goal:a,yaw:Math.atan2(a.x-b.x,a.z-b.z),seed:167,ticks:900}
 ];
 const results=[];
 for(const route of routes){
  const original=new RagdollLab(),indexed=new RagdollLab();
  try{
   let queries=0,candidates=0,sourceMs=0,indexMs=0;
   const source=(x,z,maxY)=>originalSupport(original,x,z,maxY),runtime=indexed.supportHeight.bind(indexed);
   original.supportHeight=(x,z,maxY=Infinity)=>{const t=performance.now(),h=source(x,z,maxY);sourceMs+=performance.now()-t;return h;};
   indexed.supportHeight=(x,z,maxY=Infinity)=>{queries++;candidates+=index.candidateCount(x,z);const t=performance.now(),h=runtime(x,z,maxY);indexMs+=performance.now()-t;return h;};
   original.reset('standing',42,true,'timber');indexed.reset('standing',42,true,'timber');
   const left=original.addDummyAt(route.start,route.yaw,route.seed),right=indexed.addDummyAt(route.start,route.yaw,route.seed);
   assert.equal(left,right);const A=new ActiveRagdollController(original,left),B=new ActiveRagdollController(indexed,right);
   let maxPosition=0,maxRotation=0;
   for(let i=0;i<route.ticks;i++){
    A.step({goal:route.goal,idle:true});original.step();
    B.step({goal:route.goal,idle:true});indexed.step();
    assert.equal(A.state,B.state,route.name+' state at '+i);
    for(const [name,p] of original.units[left]){
     const q=indexed.get(name,right),t=p.body.translation(),u=q.body.translation(),r=p.body.rotation(),s=q.body.rotation();
     maxPosition=Math.max(maxPosition,Math.abs(t.x-u.x),Math.abs(t.y-u.y),Math.abs(t.z-u.z));
     maxRotation=Math.max(maxRotation,Math.abs(r.x-s.x),Math.abs(r.y-s.y),Math.abs(r.z-s.z),Math.abs(r.w-s.w));
     assert.deepEqual(t,u,route.name+' '+name+' position at '+i);
     assert.deepEqual(r,s,route.name+' '+name+' rotation at '+i);
    }
   }
   assert.equal(original.integrityRepairs,indexed.integrityRepairs);assert.ok(queries>0);
   results.push({route:route.name,ticks:route.ticks,queries,candidates,averageCandidates:candidates/queries,sourceMs,indexMs,maxPosition,maxRotation,repairs:indexed.integrityRepairs,pelvis:indexed.get('pelvis',right).body.translation()});
  }finally{original.dispose();indexed.dispose();}
 }
 console.log('STATIC_SUPPORT_TRAJECTORY',JSON.stringify(results));
});
