import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {TIMBER} from '../src/arena-layout.ts';
import {coplanarBoxGeometry} from '../src/coplanar-boxes.ts';
import {timberBoardFinish} from '../src/timber-board-finish.ts';
test('the Timber board finish changes color only on the current fort mesh',()=>{
 const base=coplanarBoxGeometry(TIMBER.decor),next=coplanarBoxGeometry(TIMBER.decor,timberBoardFinish);
 try{
  for(const name of ['position','normal'])assert.deepEqual(next.getAttribute(name).array,base.getAttribute(name).array);
  const a=base.getAttribute('color').array,b=next.getAttribute('color').array;
  assert.equal(b.length,a.length);
  assert.ok(b.some((v,i)=>Math.abs(v-a[i])>.008));
  assert.ok(b.every((v,i)=>Number.isFinite(v)&&v>=0&&Math.abs(v-a[i])<.15));
 }finally{base.dispose();next.dispose();}
});
test('lumber side and end grain read differently, while iron, rock, and painted props preserve their base color',()=>{
 const base=new THREE.Color(0xa57346);
 const beam={shape:'box',size:{x:2,y:.35,z:.35},p:{x:.4,y:2,z:5},color:0xa57346};
 const side=timberBoardFinish(beam,base,2,1),end=timberBoardFinish(beam,base,0,1);
 assert.ok(end.r>side.r+.015);
 assert.deepEqual(timberBoardFinish(beam,base,2,1),side);
 assert.equal(timberBoardFinish({...beam,color:0x60412b},base,0,1),base);
 assert.equal(timberBoardFinish({...beam,color:0x92908a},base,0,1),base);
 assert.equal(timberBoardFinish({...beam,shape:'cylinder'},base,0,1),base);
});
