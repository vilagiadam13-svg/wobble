import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {terrainHeight} from '../src/timber-terrain.ts';
import {LOG_TRAP,logCentres} from '../src/arena-layout.ts';
import {timberSlamStrength} from '../src/arena-destruction.ts';
import {TimberEffects,DUST_CAP,DIRT_CAP} from '../src/timber-effects.ts';
await RAPIER.init();
test('raised log stack is close to ramp crest and real ground contacts generate slam and rolling effects',()=>{
 const l=new RagdollLab();try{
 l.reset('standing',42,true,'timber');
 const centres=logCentres();
 assert.ok(centres[0].y>3.4);assert.ok(LOG_TRAP.stackOffset<-1.5);
 const events=[];
 const step=()=>{l.step();l.resolveDestruction();events.push(...l.destruction.drainEffects());};
 for(let i=0;i<120;i++)step();assert.equal(events.length,0);
 assert.ok(l.destruction.releaseLogs(l));
 let maxSpeed=0;
 for(let i=0;i<360;i++){step();for(const p of l.props.filter(p=>p.def.name==='Log')){const v=p.body.linvel();maxSpeed=Math.max(maxSpeed,Math.hypot(v.x,v.z));}}
 const slams=events.filter(e=>e.kind==='slam'),rolls=events.filter(e=>e.kind==='roll');
 console.log('TIMBER_FX',JSON.stringify({height:centres[0].y,maxSpeed,slams:slams.length,rolls:rolls.length,maxStrength:Math.max(0,...slams.map(e=>e.strength))}));
 assert.ok(slams.length>0);assert.ok(rolls.length>0);assert.ok(maxSpeed>3.5);
 assert.ok(events.every(e=>Math.abs(e.point.y-terrainHeight(e.point.x,e.point.z))<.12&&e.strength>=0&&e.strength<=1));
 }finally{l.dispose();}
});
test('ground effects reject resting contacts and scale with collision work',()=>{
 assert.equal(timberSlamStrength(300,.1),0);
 assert.equal(timberSlamStrength(10,4),0);
 assert.ok(timberSlamStrength(200,4)>timberSlamStrength(100,2));
 assert.equal(timberSlamStrength(3000,10),1);
});
test('visual debris is 3D, bounded, decays, and camera shake is capped',()=>{
 const fx=new TimberEffects(),camera=new THREE.Vector3(2,3,4),offset=new THREE.Vector3();
 for(let i=0;i<20;i++)fx.emit({kind:'slam',point:v(0,0,0),strength:1,velocity:v(0,0,5)},camera);
 fx.update(.016);assert.equal(fx.group.children.length,2);
 assert.ok(fx.dust.count>0&&fx.dust.count<=DUST_CAP&&fx.dirt.count>0&&fx.dirt.count<=DIRT_CAP);
 assert.ok(fx.shakeOffset(offset).length()<=.09);
 for(let i=0;i<90;i++)fx.update(1/60);
 assert.equal(fx.activeCount,0);assert.equal(fx.dust.count+fx.dirt.count,0);assert.ok(fx.shakeOffset(offset).length()<.001);
 fx.clear();assert.equal(fx.shakeOffset(offset).length(),0);
 fx.emit({kind:'roll',point:v(0,0,0),strength:.5,velocity:v(0,0,4)},camera);fx.update(.016);assert.equal(fx.shakeOffset(offset).length(),0);
});
