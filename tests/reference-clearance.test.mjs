import test from 'node:test';
import assert from 'node:assert/strict';
import {TIMBER,LANDMARKS,LOG_TRAP,logTrapPoint,TIMBER_PROP_LAYOUT} from '../src/arena-layout.ts';
import {WORKSHOP,CAMP,CRANE,RIGHT_STAIR_FOOT} from '../src/reference-anchors.ts';
import {BRIDGE_WIDTH,CROSSINGS,terrainHeight} from '../src/timber-terrain.ts';
import {REFERENCE_LAMPS} from '../src/reference-landmarks-detail.ts';
test('shed footprint and supports clear the western bridge approach and creek',()=>{
 // Deck approaches start at z=11.65; use roof projection and posts, not just a centre point.
 assert.ok(WORKSHOP.z+1.90<11.65);
 for(const dx of [-1.9,1.9])for(const dz of [-1.45,1.45]){
  const px=WORKSHOP.x+dx,pz=WORKSHOP.z+dz;
  assert.ok(terrainHeight(px,pz)>-.08);
  assert.ok(TIMBER.blocks.some(b=>Math.abs(b.p.x-px)<.001&&Math.abs(b.p.z-pz)<.001&&b.size.x===.27));
 }
});
test('right stair deck and trap deck no longer cross in plan',()=>{
 const a={x:15.7,z:-5.7},b=RIGHT_STAIR_FOOT,dx=b.x-a.x,dz=b.z-a.z,run=Math.hypot(dx,dz);
 const c=Math.cos(LOG_TRAP.yaw),s=Math.sin(LOG_TRAP.yaw);
 for(let i=0;i<=100;i++)for(const w of [-1.175,0,1.175]){
  const t=i/100,x=a.x+dx*t+dz/run*w,z=a.z+dz*t-dx/run*w;
  const px=x-LOG_TRAP.p.x,pz=z-LOG_TRAP.p.z,lx=px*c-pz*s,lz=px*s+pz*c;
  assert.ok(Math.abs(lx)>LOG_TRAP.width/2+.1||Math.abs(lz)>LOG_TRAP.length/2+.1);
 }
});
test('camp dressing and shed lamp follow their shared structural anchors',()=>{
 assert.ok(LANDMARKS.camp.z===CAMP.z&&LANDMARKS.crane.z===CRANE.z);
 const table=TIMBER.blocks.find(b=>b.p.x===CAMP.x&&b.p.z===CAMP.z-.50&&b.size.x===2.7);
 assert.ok(table);
 const lamp=REFERENCE_LAMPS.find(p=>p[0]===CAMP.x-.65);
 assert.ok(lamp&&Math.abs(lamp[2]-table.p.z)<.001);
 const shedLamp=REFERENCE_LAMPS.find(p=>p[0]===WORKSHOP.x-1.9);
 assert.ok(shedLamp&&Math.abs(shedLamp[2]-WORKSHOP.z-1.7)<.001);
 for(const p of TIMBER_PROP_LAYOUT)for(const dx of [-1.85,1.85])for(const dz of [-1.35,1.35]){
  assert.ok(Math.hypot(p.x-CAMP.x-dx,p.z-CAMP.z-dz)>.7,'camp props must not intersect post bases');
 }
});
test('waterfall shelf reaches the creek bed and wheel axle connects its bearings',()=>{
 const shelf=TIMBER.blocks.find(b=>b.tag==='waterfall-shelf'),wheel=TIMBER.blocks.find(b=>b.tag==='waterwheel'),axle=TIMBER.blocks.find(b=>b.tag==='wheel-axle');
 assert.ok(shelf&&wheel&&axle);assert.deepEqual(axle.p,wheel.p);assert.deepEqual(axle.q,wheel.q);
 for(let i=0;i<=6;i++)for(let j=0;j<=12;j++){
  const y=terrainHeight(shelf.p.x+(i/6-.5)*shelf.size.x,shelf.p.z+(j/12-.5)*shelf.size.z);
  assert.ok(shelf.p.y-shelf.size.y/2<y);
 }
 const bearings=TIMBER.blocks.filter(b=>b.tag==='wheel-bearing');assert.equal(bearings.length,2);
 for(const b of bearings){assert.equal(b.p.x,wheel.p.x);assert.equal(b.p.y,wheel.p.y);assert.ok(Math.abs(b.p.z-wheel.p.z)+b.size.z/2<=axle.size.y/2+.001);assert.ok(TIMBER.blocks.some(p=>p.p.x===b.p.x&&p.p.z===b.p.z&&Math.abs(p.p.y+p.size.y/2-b.p.y)<.001));}
});
test('camp canopy has connected eaves, ridge and rafters without making fabric solid',()=>{
 for(const tag of ['camp-eave','camp-ridge','camp-rafter'])assert.equal(TIMBER.blocks.filter(b=>b.tag===tag).length,tag==='camp-rafter'?4:tag==='camp-eave'?2:1);
 assert.ok(TIMBER.decor.filter(d=>d.color===0xa54e3e).every(d=>!d.solid));
});
