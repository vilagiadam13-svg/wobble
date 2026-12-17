import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalizeConfig,encodeConfig,decodeConfig,renderPixelRatio,isRenderQuality} from '../src/sandbox-config.ts';
test('resolution preference is whitelisted and survives v1 roundtrip',()=>{
 for(const q of ['100','75','50']){
  assert.ok(isRenderQuality(q));
  assert.deepEqual(decodeConfig(encodeConfig({'render-quality':q,shadows:true})),{'render-quality':q,shadows:true});
 }
 for(const q of [null,undefined,75,'0','101','0.75','75%',' 75 ',{},true]) {
  assert.equal(isRenderQuality(q),false);
  assert.deepEqual(normalizeConfig({'render-quality':q,shadows:false}),{shadows:false});
 }
 assert.deepEqual(decodeConfig('{"format":"wobble-config","version":1,"settings":{"arena":"grid"}}'),{arena:'grid'});
});
test('native cap unchanged; render scale applies after DPR cap',()=>{
 for(const coarse of [true,false])for(const dpr of [.8,1,1.25,2,3]){
  const native=Math.min(dpr,coarse?1:1.5);
  for(const q of ['100','75','50'])assert.equal(renderPixelRatio(q,dpr,coarse),native*Number(q)/100);
 }
 for(const dpr of [0,-1,NaN,Infinity])assert.equal(renderPixelRatio('50',dpr,false),.5);
});
