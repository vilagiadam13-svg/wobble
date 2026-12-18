import test from 'node:test';
import assert from 'node:assert/strict';
import {SAMPLE_RATE,sampleKinds,synthWobble} from '../src/wobble-samples.ts';

function measure(samples){
 let peak=0,energy=0,active=0;
 for(const x of samples){assert.ok(Number.isFinite(x));peak=Math.max(peak,Math.abs(x));energy+=x*x;if(Math.abs(x)>.012)active++;}
 return {peak,rms:Math.sqrt(energy/samples.length),active};
}
test('all original effects are bounded, non-silent, deterministic clips with real variations',()=>{
 for(const kind of sampleKinds){
  const first=synthWobble(kind,0),second=synthWobble(kind,1),{peak,rms,active}=measure(first);
  assert.ok(peak>.25&&peak<.90,kind+' peak');assert.ok(rms>.026,kind+' audible energy');
  assert.ok(active>first.length*.035,kind+' audible duration');
  assert.deepEqual(first,synthWobble(kind,0),kind+' reproducible');
  assert.notDeepEqual(first,second,kind+' variation');
  if(kind!=='wind'){assert.equal(first[0],0,kind+' starts cleanly');assert.ok(Math.abs(first.at(-1))<.045,kind+' fades out');}
 }
});
test('Timber wind closes its loop without a sample jump and a bird call is not a continuous tone',()=>{
 const wind=synthWobble('wind'),bird=synthWobble('bird');
 assert.ok(wind.length>SAMPLE_RATE*7);
 assert.ok(Math.abs(wind[0]-wind.at(-1))<.055);
 assert.ok(bird.slice(0,320).every(x=>x===0));assert.ok(bird.slice(-400).every(x=>x===0));
 const voices=['idle','effort','hurt','cry'].map(k=>synthWobble(k).length);
 assert.equal(new Set(voices).size,4,'each performance has its own duration');
});
