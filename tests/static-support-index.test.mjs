import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v,add,rotate} from '../src/ragdoll.ts';
import {TIMBER} from '../src/arena-layout.ts';
import {StaticSupportIndex} from '../src/static-support-index.ts';
await RAPIER.init();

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
  const old=q.map(([x,z,y])=>l.supportHeight(x,z,y));
  const next=q.map(([x,z,y])=>index.height(x,z,y,l.groundHeight(x,z)));
  for(let i=0;i<q.length;i++)assert.ok(Object.is(old[i],next[i]),'exact numerical parity at '+JSON.stringify(q[i])+' '+old[i]+' vs '+next[i]);
  let total=0,max=0;for(const [x,z] of q){const count=index.candidateCount(x,z);total+=count;max=Math.max(max,count);}
  const average=total/q.length;assert.ok(average<index.faceCount*.35,'conservative index excludes most irrelevant faces');
  // Alternating timed batches on the same host. Measurements are
  // informative, not timing-based test assertions or client FPS claims.
  const timings=[];let checksum=0;
  for(let repeat=0;repeat<5;repeat++){
   const methods=repeat%2?['indexed','original']:['original','indexed'];
   const t={};for(const method of methods){const start=performance.now();let sum=0;
    for(const [x,z,y] of q)sum+=method==='original'?l.supportHeight(x,z,y):index.height(x,z,y,l.groundHeight(x,z));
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
