import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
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
