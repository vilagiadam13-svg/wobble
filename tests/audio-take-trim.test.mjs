import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {recordings} from '../src/recorded-audio.ts';
import {takeTrimGain} from '../src/audio-take-trim.ts';
const {rows}=JSON.parse(readFileSync(new URL('../audio/TAKE-MIX-CALIBRATION.json',import.meta.url)));
const percentile=(v,p)=>[...v].sort((a,b)=>a-b)[Math.floor((v.length-1)*p)];
const spread=v=>percentile(v,.9)-percentile(v,.1);

test('gate, gear, steps and rock variants get bounded trim without squashing the mix',()=>{
 for(const cue of ['gate','gear','footstep-grass','rock']){
  const clips=recordings[cue],family=rows.filter(v=>v.cue===cue);
  assert.deepEqual(family.map(v=>v.id),clips.map(t=>t.id));
  const before=family.map(r=>r.rmsDb),after=family.map(r=>{
   const gain=takeTrimGain(r.id),db=20*Math.log10(gain);
   assert.ok(Math.abs(db-r.trimDb)<1e-8);
   assert.ok(db>=-3.001&&db<=4.501&&r.peakDb+db<=-4.999);
   return r.rmsDb+db;
  });
  assert.ok(spread(after)<=spread(before)*.70,JSON.stringify({cue,before:spread(before),after:spread(after)}));
 }
 for(const cue of ['hurt','arrow-release','thunder-strike','powder-thump','stream']){
  for(const t of recordings[cue])assert.equal(takeTrimGain(t.id),1);
 }
 assert.equal(takeTrimGain('constructor'),1);
});
