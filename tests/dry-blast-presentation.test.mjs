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
 assert.equal(log.length,3);assert.equal(powder.length,3);
 assert.ok(log.every(t=>t.duration>=.46&&t.duration<=.56));
 assert.ok(powder.every(t=>t.duration>=.28&&t.duration<=.32));
 assert.ok(Math.max(...log.map(t=>t.start+t.duration))<Math.min(...powder.map(t=>t.start)));
 assert.ok(recordings.blast.every(t=>t.bank!=='log-blast'),'retained optional legacy fallback only');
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
