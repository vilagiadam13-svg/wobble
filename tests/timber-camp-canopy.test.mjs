import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {campCanopyHeight,makeCampCanopy} from '../src/timber-camp-canopy.ts';
import {LANDMARKS,TIMBER} from '../src/arena-layout.ts';
import {RagdollLab} from '../src/ragdoll.ts';
await RAPIER.init();

test('the cloth is one bounded mesh, with a matching underside and close-fitting emblem',()=>{
 const g=makeCampCanopy(LANDMARKS.camp);
 try{
  const p=g.getAttribute('position'),normal=g.getAttribute('normal'),color=g.getAttribute('color');
  assert.equal(p.count,normal.count);assert.equal(p.count,color.count);
  assert.ok(p.count/3<650&&p.count%3===0);
  let under=0,cloth=0,emblem=0;
  for(let i=0;i<p.count;i++){
   const x=p.getX(i)-LANDMARKS.camp.x,z=p.getZ(i)-LANDMARKS.camp.z;
   const gap=p.getY(i)-campCanopyHeight(x,z);
   assert.ok(Number.isFinite(gap)&&Math.abs(gap)<.012);
   if(normal.getY(i)<0)under++;else if(gap>.008)emblem++;else cloth++;
  }
  assert.ok(under>0&&cloth===under&&emblem>80);
 }finally{g.dispose();}
});

test('the fabric wraps the timber edges without adding an invisible collision roof',()=>{
 assert.ok(campCanopyHeight(0,.07)>3.20);
 assert.ok(campCanopyHeight(-1.0,1.43)>2.77);
 assert.equal(TIMBER.blocks.filter(b=>b.tag?.startsWith('camp-')).length,7);
 const lab=new RagdollLab();
 try{
  lab.reset('standing',42,true,'timber');lab.step();
  const camp=LANDMARKS.camp,p={x:camp.x+.9,y:3.8,z:camp.z+.62};
  const ray=new RAPIER.Ray(p,{x:0,y:-1,z:0});
  assert.equal(lab.world.castRay(ray,1.04,true),null);
 }finally{lab.dispose();}
});
