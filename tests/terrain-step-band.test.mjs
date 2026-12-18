import test from 'node:test';
import assert from 'node:assert/strict';
import {pathDistance,terrainPathBand} from '../src/reference-paths.ts';
test('the local dirt and gravel bands match every exact segment distance',()=>{
 const bands=new Set();
 const compare=(x,z)=>{
  const d=pathDistance(x,z),expected=d<1.17?'dirt':d<1.77?'gravel':'grass';
  assert.equal(terrainPathBand(x,z),expected);
  bands.add(expected);
 };
 for(let x=-28;x<=28;x+=.153)for(let z=-27;z<=27;z+=.177)compare(x,z);
 for(const z of [-12.5,-11,-10,-9,-8.5])for(const x of [1.17,1.77,-1.17,-1.77])for(const eps of [-1e-10,0,1e-10])compare(x+eps,z);
 for(const p of [[-50,-50],[64,9],[-78,0]])compare(...p);
 assert.deepEqual(bands,new Set(['dirt','gravel','grass']));
});
