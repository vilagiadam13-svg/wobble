import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {minePoint} from '../src/arena-layout.ts';
import {TimberAudioCover} from '../src/timber-audio-cover.ts';
import {WobbleAudio} from '../src/wobble-audio.ts';
await RAPIER.init();

test('the actual gate and mine wall muffle through sound, not near-face impacts or open yard',()=>{
 const lab=new RagdollLab(),cover=new TimberAudioCover();
 try{
  lab.reset('standing',42,true,'timber');lab.step();
  const ear=v(0,1.6,-15.5);
  assert.deepEqual(cover.query(lab,ear,v(0,1.6,-12.7)),{gain:.70,lowpass:2950});
  assert.equal(cover.query(lab,ear,v(0,1.6,-18.3)),undefined);
  assert.equal(cover.query(lab,v(0,1.6,-10),v(0,1.6,-13.37)),undefined);
  const a=minePoint(0,1.25,0),b=minePoint(3.0,1.25,.04);
  const rock=cover.query(lab,a,b);
  assert.ok(rock&&rock.gain<=.70);
  assert.equal(cover.query(lab,v(-6,1.5,2),v(-1,1.5,2)),undefined);
  lab.reset('standing',42,true,'grid');lab.step();
  assert.equal(cover.query(lab,ear,v(0,1.6,-12.7)),undefined);
  lab.reset('standing',42,true,'timber');lab.step();
  assert.deepEqual(cover.query(lab,ear,v(0,1.6,-12.7)),{gain:.70,lowpass:2950});
 }finally{lab.dispose();}
});

test('architecture audio checks are bounded and never spent on footsteps or ambience',()=>{
 const audio=new WobbleAudio(),ear=v(0,2,0),point=v(0,2,8);
 audio.ctx={currentTime:1};audio.arena='timber';audio.ear=ear;
 let calls=0;
 audio.setCoverProbe((a,b)=>{assert.equal(a,ear);assert.equal(b,point);calls++;return {gain:.7,lowpass:3000};});
 for(const bus of ['foley','ambience'])assert.equal(audio.probeCover(point,8,bus),undefined);
 assert.equal(audio.probeCover(point,25,'steel'),undefined);
 for(let i=0;i<5;i++)audio.probeCover(point,8,'steel');
 assert.equal(calls,3);
 audio.ctx.currentTime+=.04;
 assert.ok(audio.probeCover(point,8,'voice'));
 assert.equal(calls,4);
 audio.arena='grid';
 assert.equal(audio.probeCover(point,8,'voice'),undefined);
});
