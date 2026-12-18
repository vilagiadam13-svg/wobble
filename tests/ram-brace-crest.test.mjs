import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {footmanArmor} from '../src/footman-armor.ts';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {ramCrestMaterial,ramShieldGeometry} from '../src/ram-shield-model.ts';
await RAPIER.init();

test('the shield cue uses only existing horn triangles and independently controlled materials',()=>{
 const a=ramShieldGeometry('red'),b=ramShieldGeometry('blue'),p=a.attributes.position,c=a.attributes.ramCrest;
 assert.equal(c.count,p.count);assert.equal(c.count,b.attributes.ramCrest.count);
 assert.deepEqual(c.array,b.attributes.ramCrest.array);
 assert.ok(c.array.some(n=>n===0)&&c.array.some(n=>n===1));
 assert.equal(c.array[0],0);
 for(let i=0;i<c.count;i+=3){assert.equal(c.array[i],c.array[i+1]);assert.equal(c.array[i],c.array[i+2]);}
 const plain=new THREE.MeshStandardMaterial(),x=ramCrestMaterial(plain),y=ramCrestMaterial(plain);
 assert.equal(plain.emissive.getHex(),0);
 assert.notEqual(x.material,y.material);assert.notEqual(x.strength,y.strength);
 const pass=()=>({uniforms:{},vertexShader:'#include <common>\n#include <begin_vertex>',fragmentShader:'#include <common>\n#include <emissivemap_fragment>'});
 const px=pass(),py=pass();x.material.onBeforeCompile(px);y.material.onBeforeCompile(py);
 x.strength.value=.25;
 assert.equal(px.uniforms.ramCrestStrength.value,.25);assert.equal(py.uniforms.ramCrestStrength.value,0);
 assert.match(px.fragmentShader,/totalEmissiveRadiance\+=ramCrestTint\*ramCrestStrength\*vRamCrest/);
});

test('Ram brace is a read-only timestamp on the actual windup, gone when it launches',()=>{
 const lab=new RagdollLab();
 try{
  lab.reset('standing',42,true,'grid');
  const a=lab.addDummyAt(v(0,0,-1),0,42,'red'),b=lab.addDummyAt(v(0,0,1.10),Math.PI,167,'blue');
  const m=new BoxingMatch(lab,true),w=m.equipFootmanWeapons(a,true);
  assert.ok(w&&footmanArmor(lab).equip(a,true));
  const cs=[new ActiveRagdollController(lab,a),new ActiveRagdollController(lab,b)];
  let brace=0,launch=0;
  for(let i=0;i<580;i++){
   for(const c of cs)c.step({enabled:m.alive(c.unit),goal:m.goal(c.unit),combatTarget:m.target(c.unit),brawlPose:m.stance(c.unit)});
   m.beforeStep(cs);m.capturePhysics();lab.step();m.afterStep(cs);lab.resolveDestruction();
   if(w.ramBraceTick===lab.simulationTick){assert.equal(m.fighters[a].action,'windup');assert.ok(w.ramBraceProgress>=0&&w.ramBraceProgress<1);brace++;}
   if(w.ramLaunchTick===lab.simulationTick){assert.notEqual(w.ramBraceTick,lab.simulationTick);assert.ok(brace>0);launch++;break;}
  }
  assert.ok(brace>=15&&launch===1);assert.equal(lab.integrityRepairs,0);
 }finally{lab.dispose();}
});
