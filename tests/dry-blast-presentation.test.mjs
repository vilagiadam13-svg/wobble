import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {recordings} from '../src/recorded-audio.ts';
import {LogTrapBlastFX} from '../src/log-trap-blast-fx.ts';

test('short, independent log and Powder body samples have a bounded decoded archive',()=>{
 const asset=readFileSync(new URL('../audio/log-blast.wav',import.meta.url));
 assert.equal(existsSync(new URL('../scripts/build-log-blast-audio.py',import.meta.url)),false);
 assert.equal(existsSync(new URL('../audio/log-blast.mp3',import.meta.url)),false);
 assert.equal(asset.subarray(0,4).toString(),'RIFF');
 assert.equal(asset.readUInt32LE(24),48000);
 const provenance=JSON.parse(readFileSync(new URL('../audio/LOG-BLAST-SOURCES.json',import.meta.url),'utf8'));
 assert.equal(createHash('sha256').update(asset).digest('hex'),provenance.sha256);
 assert.ok(asset.length<380000);
 assert.ok(provenance.sources.every(x=>x.type==='recorded field audio'&&x.license.endsWith('/zero/1.0/')));
 const log=recordings['log-blast'],powder=recordings['powder-thump'];
 assert.equal(log.length,3);assert.equal(powder.length,1);
 assert.ok(log.every(t=>t.duration>=.46&&t.duration<=.56));
 assert.ok(powder.every(t=>t.bank==='powder-blast'&&t.start===0&&t.duration===.50));
 assert.ok(recordings.blast.every(t=>t.bank!=='log-blast'),'retained optional legacy fallback only');
});
test('the replacement impact and quiet fuse each use one licensed uninterrupted recording',()=>{
 const data=JSON.parse(readFileSync(new URL('../audio/POWDER-CLEAN-SOURCES.json',import.meta.url),'utf8'));
 assert.equal(data.provenance.length,3);
 for(const p of data.provenance){
  const asset=readFileSync(new URL('../'+p.file,import.meta.url));
  assert.equal(createHash('sha256').update(asset).digest('hex'),p.outputHash);
  assert.match(p.license,/creativecommons.org/);
  assert.equal(asset.readUInt32LE(24),48000);
  assert.equal(asset.readUInt16LE(22),1);
  assert.equal(recordings[p.cue][0].id,p.take.id);
 }
 assert.equal(recordings['powder-warning'][0].bank,'powder-fuse');
 assert.equal(recordings['powder-backup'][0].bank,'powder-blast-backup');
});

test('Powder has a noticeably smaller visible core than the untouched Timber burst',()=>{
 const burst={kind:'blast',point:{x:0,y:.3,z:0},strength:1,velocity:{x:0,y:0,z:0}};
 const flat=()=>0,log=new LogTrapBlastFX(false,flat),powder=new LogTrapBlastFX(true,flat);
 const metric=fx=>{
  assert.ok(fx.emit(burst));
  fx.update(.115);
  const c=fx.pools.core.slots.filter(p=>p.alive);
  return {peak:Math.max(...c.map(p=>Math.hypot(p.p.x,p.p.z)+p.radius)),n:c.length,draws:Object.values(fx.counts).filter(Boolean).length};
 };
 const old=metric(log),small=metric(powder);
 assert.equal(old.n,18);
 assert.ok(small.n<old.n);
 assert.ok(small.peak<old.peak*.68,JSON.stringify({old,small}));
 assert.ok(small.draws<=old.draws);
});
