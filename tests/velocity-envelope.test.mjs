import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v,mul} from '../src/ragdoll.ts';
await RAPIER.init();

const original=(p,max,reset)=>{
 const n=Math.hypot(p.x,p.y,p.z);
 return !Number.isFinite(n)||n>max?[Number.isFinite(n)?mul(p,reset/n):v(0,0,0),false]:null;
};

test('hard velocity envelope preserves exact threshold, exceptional floats and sleep exclusions',()=>{
 let seed=221;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const fixtures=[];
 for(let i=0;i<1200;i++){
  const r=i%2?40:140;const vector=()=>v((rand()*2-1)*r,(rand()*2-1)*r,(rand()*2-1)*r);
  fixtures.push([vector(),vector()]);
 }
 fixtures.push(
  [v(32,-32,32),v(100,-100,100)],
  [v(60,-0,0),v(-180,0,0)],
  [v(60+1e-10,0,0),v(-180-1e-10,0,0)],
  [v(0,-36,-48),v(108,144,0)],
  [v(60-1e-10,0,0),v(180-1e-10,0,0)],
  [v(NaN,0,1),v(Infinity,0,0)],
  [v(-Infinity,0,NaN),v(NaN,Infinity,-Infinity)],
  [v(Number.MAX_VALUE,Number.MAX_VALUE,Number.MAX_VALUE),v(Number.MIN_VALUE,-0,1)],
  [v(99,99,99),v(999,999,999)], // sleeping: no reads or writes
  [v(99,99,99),v(999,999,999)] // deliberately sinking: no calls at all
 );
 let sleepingReads=0,sinkingReads=0;
 const actual=fixtures.map(()=>({lin:null,ang:null}));
 const parts=fixtures.map(([lin,ang],unit)=>({unit,body:{
  isSleeping(){if(unit===fixtures.length-1)sinkingReads++;return unit===fixtures.length-2;},
  linvel(){if(unit===fixtures.length-2)sleepingReads++;return lin;},
  angvel(){if(unit===fixtures.length-2)sleepingReads++;return ang;},
  setLinvel(...args){actual[unit].lin=args;},
  setAngvel(...args){actual[unit].ang=args;}
 }}));
 RagdollLab.prototype.capRigVelocity.call({parts,sinkingUnits:new Set([fixtures.length-1])});
 for(let i=0;i<fixtures.length-2;i++){
  const [lin,ang]=fixtures[i];assert.deepEqual(actual[i],{lin:original(lin,60,30),ang:original(ang,180,75)});
 }
 assert.deepEqual(actual.slice(-2),[{lin:null,ang:null},{lin:null,ang:null}]);
 assert.equal(sleepingReads,0);assert.equal(sinkingReads,0);
});

test('the actual Rapier body still keeps ordinary velocity and clamps a divergent velocity',()=>{
 const l=new RagdollLab();
 try{
  l.reset('standing',42);
  const a=l.get('pelvis').body,b=l.get('torso').body;
  a.setLinvel(v(7,-3,6),true);a.setAngvel(v(-60,45,20),true);
  b.setLinvel(v(80,60,0),true);b.setAngvel(v(-160,0,120),true);
  l.capRigVelocity();
  assert.deepEqual({...a.linvel()},v(7,-3,6));
  assert.deepEqual({...a.angvel()},v(-60,45,20));
  assert.deepEqual({...b.linvel()},v(24,18,0));
  assert.deepEqual({...b.angvel()},v(-60,0,45));
 }finally{l.dispose();}
});
