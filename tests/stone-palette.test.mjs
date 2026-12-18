import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {bankScrubGeometry} from '../src/bank-scrub.ts';
import {HEAVY_STONE_FACETS,HEAVY_STONE_UNDERSIDE,isTimberStone,timberStoneColors} from '../src/stone-palette.ts';
import {unitRockGeometry,unitConeGeometry} from '../src/reference-rock.ts';
import {makeArenaProp} from '../src/arena-prop-models.ts';
import {makeCampCanopy} from '../src/timber-camp-canopy.ts';
import {makeTimberFort} from '../src/arena-map-model.ts';
import {TIMBER,LANDMARKS,mineLanternSpill} from '../src/arena-layout.ts';
import {timberBoardFinish} from '../src/timber-board-finish.ts';
import {coplanarBoxGeometry} from '../src/coplanar-boxes.ts';
const palette=[0x87908a,0x929b95,0x737e79,0xa3a9a0,0x818b87,0x6c7774];
const rgb=c=>Array.from(new Float32Array(new THREE.Color(c).toArray())).join(',');
const unique=a=>new Set(Array.from({length:a.length/3},(_,i)=>Array.from(a.slice(i*3,i*3+3)).join(',')));
test('heavy stone keeps its exact original facet and underside palette',()=>{
 assert.deepEqual([...HEAVY_STONE_FACETS],palette);
 assert.equal(HEAVY_STONE_UNDERSIDE,0x687470);
 const g=makeArenaProp('block').geometry;
 assert.deepEqual(unique(g.getAttribute('color').array),new Set([...palette,0x687470].map(rgb)));
});
test('stone finish uses six shared colours, deterministic flat triangles and no position or normal changes',()=>{
 const g=unitRockGeometry(),p=g.getAttribute('position').array.slice(),n=g.getAttribute('normal').array.slice();
 const a=timberStoneColors(g,0),b=timberStoneColors(g,0);
 assert.deepEqual(a,b);assert.notDeepEqual(a,timberStoneColors(g,1));
 assert.deepEqual(unique(a),new Set(palette.map(rgb)));
 for(let i=0;i<a.length;i+=9){assert.deepEqual(a.slice(i,i+3),a.slice(i+3,i+6));assert.deepEqual(a.slice(i,i+3),a.slice(i+6,i+9));}
 assert.deepEqual(g.getAttribute('position').array,p);assert.deepEqual(g.getAttribute('normal').array,n);g.dispose();
});
test('actual merged Timber geometry keeps its board finish and other non-stone materials; rocks use Heavy Stone colours',()=>{
 const {group}=makeTimberFort(),geometry=group.children[0].geometry,boxes=coplanarBoxGeometry(TIMBER.decor,timberBoardFinish);
 const positions=geometry.getAttribute('position').array,normals=geometry.getAttribute('normal').array,colors=geometry.getAttribute('color').array;
 let offset=boxes.getAttribute('position').count*3,stone=0,other=0,warmed=0;
 // The approved palette is unchanged outside the two bounded mine
 // lantern reflections. Within a pool, only the local color may change.
 const checkColors=(start,original)=>{
  for(let i=0;i<original.length;i+=3){
   const j=start+i;
   const actual=[colors[j],colors[j+1],colors[j+2]];
   const expected=[original[i],original[i+1],original[i+2]];
   if(actual.every((v,k)=>v===expected[k]))continue;
   const [x,y,z]=positions.subarray(j,j+3),weight=mineLanternSpill(x,z,y);
   assert.ok(weight>0&&y>=.02&&y<=3.32,`color change outside a lantern pool at ${x} ${y} ${z}`);
   assert.ok(actual[0]>expected[0],`lantern reflection should add warmth at ${x} ${y} ${z}`);
   warmed++;
  }
 };
 for(const [attr,a] of [['position',positions],['normal',normals]])assert.deepEqual(a.slice(0,offset),boxes.getAttribute(attr).array);
 checkColors(0,boxes.getAttribute('color').array);
 for(const d of TIMBER.decor){
  if(d.shape==='box')continue;
  const scrub=d.shape==='scrub'?bankScrubGeometry():null;
  let g=scrub?.g??(d.shape==='rock'?unitRockGeometry():d.shape==='cone'?unitConeGeometry(d.size.x):new THREE.CylinderGeometry(.5,.5,1,7));
  if(g.index){const n=g.toNonIndexed();g.dispose();g=n;}
  g.scale(d.size.x,d.size.y,d.size.z);g.applyQuaternion(new THREE.Quaternion(d.q.x,d.q.y,d.q.z,d.q.w));g.translate(d.p.x,d.p.y,d.p.z);
  const end=offset+g.getAttribute('position').array.length;
  assert.deepEqual(positions.slice(offset,end),g.getAttribute('position').array);
  assert.deepEqual(normals.slice(offset,end),g.getAttribute('normal').array);
  if(d.shape==='rock'&&[0x92908a,0x858680].includes(d.color)){
   assert.equal(isTimberStone(d),true);checkColors(offset,timberStoneColors(g,stone++));
  }else if(scrub){
   assert.equal(isTimberStone(d),false);
   const c=new THREE.Color(d.color);
   checkColors(offset,Float32Array.from(scrub.shades.flatMap(t=>[c.r*t,c.g*t,c.b*t])));
   assert.equal(scrub.shades.length,35*3);
  }else{assert.equal(isTimberStone(d),false);const c=new THREE.Color(d.color);checkColors(offset,Float32Array.from({length:end-offset},(_,i)=>i%3===0?c.r:i%3===1?c.g:c.b));other++;}
  offset=end;g.dispose();
 }
 const cloth=makeCampCanopy(LANDMARKS.camp);
 for(const [attr,a] of [['position',positions],['normal',normals],['color',colors]])assert.deepEqual(a.slice(offset),cloth.getAttribute(attr).array);
 assert.equal(offset+cloth.getAttribute('position').count*3,positions.length);
 assert.ok(stone>20&&other>0&&warmed>20);cloth.dispose();
 console.log('STONE_FINISH',JSON.stringify({stone,other,vertices:positions.length/3,draws:1}));
 boxes.dispose();geometry.dispose();
});
