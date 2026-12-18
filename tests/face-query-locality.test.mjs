import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v,sub,rotate,inv} from '../src/ragdoll.ts';
import {FIXED_DT} from '../src/clock.ts';
import {beginDeathFace,faceExpression} from '../src/personality.ts';
await RAPIER.init();
// Frozen implementation from live bc12530a. Do not call the candidate
// from this oracle, or simplify its floating-point operation ordering.
function original(lab){
 for(const [i,f] of lab.faces){if(lab.limpUnits.has(i)){beginDeathFace(f);f.death.age=Math.min(f.style.deathDuration,f.death.age+FIXED_DT);continue;}f.age+=FIXED_DT;const h=lab.get('head',i),p=h.body.translation();let best=64,nearest=null;
  for(const [j,g] of lab.units.entries()){if(i===j||lab.limpUnits.has(j))continue;const other=g.get('head');if(!other)continue;const d=sub(other.body.translation(),p),n=d.x*d.x+d.y*d.y+d.z*d.z;if(n<best){best=n;nearest=other;}}
  let x=0,y=0;if(nearest){const d=rotate(sub(nearest.body.translation(),p),inv(h.body.rotation()));const n=Math.max(.35,Math.hypot(d.x,d.z));x=Math.max(-.92,Math.min(.92,d.x/n));y=Math.max(-.8,Math.min(.8,d.y/n));}
  f.x+=(x-f.x)*.11;f.y+=(y-f.y)*.11;
 }
}
const copy=faces=>new Map([...faces].map(([i,f])=>[i,structuredClone(f)]));
const state=faces=>[...faces].map(([i,f])=>[i,structuredClone(f),faceExpression(f)]);
function compare(lab){
 const start=copy(lab.faces),own=lab.faces,bodyCalls=[];
 let reads=0;
 for(const rig of lab.units){const h=rig.get('head');if(!h)continue;const b=h.body,fn=b.translation;bodyCalls.push([b,fn]);b.translation=function(){reads++;return fn.call(this);};}
 try{
  lab.faces=copy(start);original(lab);const expected=state(lab.faces),baseline=reads;
  lab.faces=own;reads=0;lab.updateFaces();const actual=state(lab.faces),candidate=reads;
  assert.deepEqual(actual,expected,'cosmetic expressions must remain bit-exact');
  const living=lab.units.filter((r,i)=>r.has('head')&&!lab.limpUnits.has(i)).length;
  assert.equal(candidate,0,'reuse the synchronized head poses without WASM translation reads');
  if(living>1)assert.ok(candidate<baseline);
  return {baseline,candidate,living};
 }finally{lab.faces=own;for(const [b,fn] of bodyCalls)b.translation=fn;}
}
for(const arena of ['grid','timber'])test('face query locality preserves moving and mixed crowd expressions in '+arena,()=>{
 const l=new RagdollLab();try{
 l.reset('standing',42,true,arena);const ids=[];
 for(let i=0;i<15;i++){const x=(i%5-2)*1.6,z=(Math.floor(i/5)-1)*1.6-3;ids.push(l.addDummyAt(v(x,l.groundHeight(x,z),z),i*.2,42+i,i%2?'red':'blue'));}
 assert.ok(ids.every(i=>i!==null));
 const active=compare(l);assert.equal(active.living,15);
 for(const id of ids.slice(7))l.makeLimp(id);
 const mixed=compare(l);assert.equal(mixed.living,7);
 for(let i=0;i<30;i++){l.step();if(i%3===0)compare(l);}
 l.removeDummy(ids[2]);l.removeDummy(ids[10]);compare(l);
 const newId=l.addDummyAt(v(-3,l.groundHeight(-3,-8),-8),0,241);assert.notEqual(newId,null);compare(l);
 l.reset('standing',42,true,arena);assert.deepEqual(compare(l),{baseline:0,candidate:0,living:0});
 console.log('FACE_QUERY_LOCALITY',JSON.stringify({arena,active,mixed}));
 }finally{l.dispose();}
});
