import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {RecordedAudio,recordings} from '../src/recorded-audio.ts';

const cues=['frost-hit','frost-freeze','frost-thaw'];

test('Frost uses distinct, attributable clean recorded transients with headroom',()=>{
 const manifest=JSON.parse(readFileSync(new URL('../audio/FROST-SOURCES.json',import.meta.url)));
 const data=readFileSync(new URL('../audio/frost.wav',import.meta.url));
 assert.equal(createHash('sha256').update(data).digest('hex'),manifest.sha256);
 assert.equal(data.toString('ascii',0,4),'RIFF');
 assert.equal(data.readUInt16LE(22),1,'a mono bank for stable world localization');
 assert.equal(data.readUInt32LE(24),44100);
 assert.equal(data.readUInt16LE(34),16);
 assert.equal(data.toString('ascii',36,40),'data');
 const snapshots=new Set();
 let edge=0;
 for(const cue of cues){
  assert.deepEqual(recordings[cue],manifest.index[cue]);
  for(const t of recordings[cue]){
   assert.ok(t.start>=edge+.16,'no neighboring sound leakage');
   edge=t.start+t.duration;
   const source=manifest.credits[manifest.takes[t.id].source];
   assert.match(source.source,/^https:\/\/freesound\.org\/people\//);
   assert.match(source.license,/^https:\/\/creativecommons\.org\/(publicdomain\/zero\/1\.0|licenses\/by\/4\.0)\/$/);
   assert.ok(source.by&&source.title&&source.hqPreviewSha256.length===64);
   const from=44+Math.round(44100*t.start)*2,to=44+Math.round(44100*edge)*2;
   assert.equal(data.readInt16LE(from),0);
   assert.equal(data.readInt16LE(to-2),0);
   let peak=0;for(let i=from;i<to;i+=2)peak=Math.max(peak,Math.abs(data.readInt16LE(i)));
   assert.ok(peak>.53*32767&&peak<.66*32767, 'no clipping or mastering to full scale');
   snapshots.add(createHash('sha256').update(data.subarray(from,to)).digest('hex'));
  }
 }
 assert.equal(snapshots.size,5,'no repeated or renamed take');
});

test('the Frost bank only primes in the prototype, and a missing bank never disables ordinary audio',async()=>{
 const load=(prototype)=>{
  const audio=new RecordedAudio(),calls=new Map();
  audio.load=async(_context,bank)=>{
   const count=1+(calls.get(bank)??0);calls.set(bank,count);
   return bank!=='frost'||count>1;
  };
  return (async()=>{assert.equal(await audio.prime({},prototype),true);await audio.warming;return calls;})();
 };
 assert.equal((await load(false)).get('frost'),undefined);
 assert.equal((await load(true)).get('frost'),2);
});
