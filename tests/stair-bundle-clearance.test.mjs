import test from 'node:test';
import assert from 'node:assert/strict';
import {TIMBER} from '../src/arena-layout.ts';
import {TIMBER_BUNDLES,timberCentres,timberPoint,timberRope} from '../src/reference-timber.ts';
import {GALLERY_GRADES,gradeStart} from '../src/reference-galleries.ts';
import {terrainHeight} from '../src/timber-terrain.ts';
const segmentDistance=(x,z,a,b)=>{const dx=b.x-a.x,dz=b.z-a.z,t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz)));return Math.hypot(x-a.x-t*dx,z-a.z-t*dz);};
function stairClearance(bundle,g){
 const centres=timberCentres(bundle),a=gradeStart(g),b=g.low;
 // Dense sample of each conservative cylinder plan rectangle; rail lies
 // inside the grade width. Include the rope thickness at its extremity.
 let min=Infinity;
 for(const p of centres)for(let i=0;i<=48;i++)for(let j=0;j<=16;j++){
  const q=timberPoint(bundle,p.u+(j/8-1)*(bundle.r+.028),p.y,(i/48-.5)*(bundle.length+.06));
  min=Math.min(min,segmentDistance(q.x,q.z,a,b)-g.width/2);
 }return min;
}
test('stored rear logs and rope clear the left staircase, retain matching colliders and terrain support',()=>{
 const b=TIMBER_BUNDLES.find(b=>b.count===3),g=GALLERY_GRADES.find(g=>g.name==='left stair');
 assert.ok(b&&g);const old={...b,x:-6.7,z:-5.1};
 const oldClear=stairClearance(old,g),clear=stairClearance(b,g);
 console.log('STAIR_BUNDLE_CLEARANCE',JSON.stringify({oldClear,clear,bundle:b}));
 assert.ok(oldClear<0,'old three-log bundle intrudes into stair plan envelope');
 assert.ok(clear>.30,'relocated bundle clears stair and rail with margin');
 const centres=timberCentres(b);assert.equal(centres.length,3);
 for(const p of centres){
  const at=timberPoint(b,p.u,p.y),d=TIMBER.decor.find(d=>d.solid?.tag==='stored-log'&&Math.hypot(d.p.x-at.x,d.p.y-at.y,d.p.z-at.z)<1e-8);
  assert.ok(d,'rendered cylinder at terrain-aware center');
  assert.ok(TIMBER.blocks.some(k=>k.tag==='stored-log'&&Math.hypot(k.p.x-at.x,k.p.y-at.y,k.p.z-at.z)<1e-8),'matching physical cylinder');
 }
 for(const p of centres.slice(0,2)){let max=-Infinity;for(let i=0;i<=12;i++){const q=timberPoint(b,p.u,p.y,b.length*(i/12-.5));max=Math.max(max,terrainHeight(q.x,q.z));}assert.ok(Math.abs(p.y-b.r-max+.018)<1e-8);}
 for(const t of [-b.length*.32,b.length*.32])assert.ok(timberRope(b,t).every(p=>Number.isFinite(p.x+p.y+p.z)));
});
