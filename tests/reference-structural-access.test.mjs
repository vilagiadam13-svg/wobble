import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {TIMBER_BUNDLES,timberCentres,timberRope,timberPoint} from '../src/reference-timber.ts';
import {terrainHeight} from '../src/timber-terrain.ts';
import {GALLERY_GRADES,gradePoint} from '../src/reference-galleries.ts';
import {TIMBER} from '../src/arena-layout.ts';
await RAPIER.init();
test('actual physical rails leave open passages between towers and their galleries',()=>{
 const l=new RagdollLab();try{
 l.reset('standing',42,true,'timber');
 for(const [a,b,y] of [[[-7.3,-12.1],[-11,-9.6],3.25],[[7.3,-12.1],[11.9,-9.3],3.25],[[-17,2.1],[-14,3.8],2.7],[[16.1,-3.9],[15.7,-5.7],3.25]]){
  const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz),dir=v(dx/len,0,dz/len);
  for(const offset of [-.35,0,.35])for(const h of [.44,1.02]){
   const ray=new RAPIER.Ray(v(a[0]+dz/len*offset,y+h,a[1]-dx/len*offset),dir);
   for(let i=0;i<TIMBER.blocks.length;i++)if(['tower-rail','gallery-rail','gallery-rail-post'].includes(TIMBER.blocks[i].tag)){
    const hit=l.staticColliders[i].castRay(ray,len,true);assert.ok(hit<0,JSON.stringify({a,b,offset,h,tag:TIMBER.blocks[i].tag,hit}));
   }
  }
 }
 }finally{l.dispose();}
});
test('gate and structural beams have physical shapes without altering the log trap',()=>{
 for(const [tag,n] of [['gate-post',2],['gate-cap',2],['gate-lintel',1],['shed-beam',2],['crane-beam',1],['crane-brace',1]]){
  assert.equal(TIMBER.blocks.filter(b=>b.tag===tag).length,n);
 }
});

test('stored timber has eighteen individual cylinder colliders and no phantom solid packing box',()=>{
 const l=new RagdollLab();try{
 l.reset('standing',42,true,'timber');
 const logs=TIMBER.blocks.filter(b=>b.tag==='stored-log');
 assert.equal(logs.length,18);
 for(const b of logs){const i=TIMBER.blocks.indexOf(b);assert.equal(l.staticColliders[i].shapeType(),RAPIER.ShapeType.Cylinder);assert.ok(TIMBER.decor.some(d=>d.p===b.p&&d.size===b.size&&d.q===b.q));}
 }finally{l.dispose();}
});

test('wood bundles touch terrain, upper logs touch both lower logs, and ropes wrap the outside',()=>{
 for(const b of TIMBER_BUNDLES){
  const centres=timberCentres(b),n=b.count===3?2:3;
  for(const c of centres.slice(0,n)){
   let gap=Infinity;for(let i=0;i<=12;i++){const p=timberPoint(b,c.u,c.y,i*b.length/12-b.length/2);gap=Math.min(gap,p.y-b.r-terrainHeight(p.x,p.z));}
   assert.ok(Math.abs(gap+.018)<.00001);
  }
  for(let i=n;i<centres.length;i++)for(const p of [centres[i-n],centres[i-n+1]])assert.ok(Math.abs(Math.hypot(p.u-centres[i].u,p.y-centres[i].y)-2*b.r)<.00001);
  const rope=timberRope(b,0);
  for(let i=0;i<rope.length;i++){
   const a=rope[i],q=rope[(i+1)%rope.length],u1=b.axis==='z'?a.x-b.x:a.z-b.z,u2=b.axis==='z'?q.x-b.x:q.z-b.z;
   for(const c of centres){
    const dx=u2-u1,dy=q.y-a.y,t=Math.max(0,Math.min(1,((c.u-u1)*dx+(c.y-a.y)*dy)/(dx*dx+dy*dy)));
    assert.ok(Math.hypot(u1+t*dx-c.u,a.y+t*dy-c.y)>=b.r+.012,'rope segment cannot cross timber');
   }
  }
 }
});

test('small structural details have physical shapes, without obstructing the approved bridge deck',()=>{
 const l=new RagdollLab();try{
 l.reset('standing',42,true,'timber');
 for(const [tag,n] of [['tower-brace',16],['bridge-beam',4],['stump-root',24],['waterfall-shelf',1]]){
  const blocks=TIMBER.blocks.filter(b=>b.tag===tag);assert.equal(blocks.length,n);
  for(const b of blocks){const i=TIMBER.blocks.indexOf(b);assert.equal(l.staticColliders[i].shapeType(),RAPIER.ShapeType.Cuboid);assert.ok(TIMBER.decor.some(d=>d.p===b.p&&d.size===b.size&&d.q===b.q));}
 }
 }finally{l.dispose();}
});

test('all six level gallery centreline corridors clear non-walkable colliders at body scale',()=>{
 const l=new RagdollLab();try{
 l.reset('standing',42,true,'timber');
 const routes=[['left rear',[-7.3,3.25,-12.1],[-11,3.25,-9.6]],['left upper',[-11,3.25,-9.6],[-14.65,3.25,-10.6]],['left lookout',[-17,2.7,2.1],[-14,2.7,3.8]],['right rear',[7.3,3.25,-12.1],[11.9,3.25,-9.3]],['right upper',[11.9,3.25,-9.3],[15.7,3.25,-5.7]],['right lookout',[15.7,3.25,-5.7],[16.1,3.25,-3.9]]];
 const probe=new RAPIER.Capsule(.58,.27),rot={x:0,y:0,z:0,w:1};
 for(const [name,a,b] of routes)for(let i=0;i<=30;i++){
  const t=i/30,x=a[0]+(b[0]-a[0])*t,z=a[2]+(b[2]-a[2])*t,y=a[1]+(b[1]-a[1])*t,h=l.supportHeight(x,z,y+.2),p=v(x,Math.max(h,y)+1,z);
  for(const [j,c] of l.staticColliders.entries()){
   if(TIMBER.blocks[j].walkable)continue;
   const hit=c.contactShape(probe,p,rot,0);assert.ok(!hit||hit.distance>=-.025,JSON.stringify({name,i,j,penetration:hit?.distance}));
  }
 }
 }finally{l.dispose();}
});

test('four inclined gallery transitions match physical ray heights and clear three body lanes',()=>{
 const l=new RagdollLab();try{
 l.reset('standing',42,true,'timber');
 const probe=new RAPIER.Capsule(.58,.27),rot={x:0,y:0,z:0,w:1};
 for(const g of GALLERY_GRADES){
  const dx=g.low.x-g.high.x,dz=g.low.z-g.high.z,run=Math.hypot(dx,dz);
  assert.ok(Math.atan2(g.high.y-g.low.y,run-g.flat)<=42*Math.PI/180);
  for(const offset of [-.35,0,.35]){
   let previous=null;
   for(let i=0;i<=200;i++){
    const p=gradePoint(g,i/200),x=p.x+dz/run*offset,z=p.z-dx/run*offset,ray=new RAPIER.Ray(v(x,g.high.y+1,z),v(0,-1,0));
    let hit=l.ground.castRay(ray,12,true);if(hit<0)hit=Infinity;
    for(const [j,c] of l.staticColliders.entries())if(TIMBER.blocks[j].walkable){const d=c.castRay(ray,12,true);if(d>=0)hit=Math.min(hit,d);}
    const y=g.high.y+1-hit;
    assert.ok(Math.abs(y-p.y)<.065,JSON.stringify({name:g.name,i,offset,actual:y,expected:p.y}));
    if(previous!==null)assert.ok(Math.abs(y-previous)<.06,'no discontinuous step at a joint');
    previous=y;
    if(i%5!==0)continue;
    for(const [j,c] of l.staticColliders.entries()){
     if(TIMBER.blocks[j].walkable)continue;
     const h=c.contactShape(probe,v(x,y+1,z),rot,0);assert.ok(!h||h.distance>=-.025,JSON.stringify({name:g.name,i,offset,j,penetration:h?.distance}));
    }
   }
  }
 }
 }finally{l.dispose();}
});
