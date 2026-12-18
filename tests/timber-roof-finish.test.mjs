import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {unitConeGeometry} from '../src/reference-rock.ts';
import {makeTimberFort} from '../src/arena-map-model.ts';
import {timberRoofCoordinates} from '../src/timber-roof-finish.ts';

test('roof finish leaves the original four sloped sides and flat underside untouched',()=>{
 const source=unitConeGeometry(4),g=source.toNonIndexed(),p=g.getAttribute('position'),before=p.array.slice();
 timberRoofCoordinates(g,true);
 const uv=g.getAttribute('timberRoof');
 assert.equal(uv.count,p.count);assert.deepEqual(p.array,before);
 let sides=0,under=0;
 for(let i=0;i<uv.count;i+=3){
  const vertices=[i,i+1,i+2];
  const values=vertices.map(j=>uv.getY(j));
  if(values.every(y=>y===0))under++;
  else{
   sides++;assert.deepEqual(values.slice().sort(),[.5,.5,1.5]);
   assert.ok(vertices.every(j=>Number.isFinite(uv.getX(j))));
  }
 }
 assert.equal(sides,4);assert.equal(under,4);source.dispose();g.dispose();
});
test('only the actual four tower roof faces carry detail in the existing fort batch',()=>{
 const {mesh}=makeTimberFort(),g=mesh.geometry,uv=g.getAttribute('timberRoof');
 assert.equal(uv.count,g.getAttribute('position').count);
 assert.equal(uv.array.filter((x,i)=>i%2===1&&x!==0).length,4*4*3);
 assert.equal(mesh.castShadow,true);assert.equal(mesh.receiveShadow,true);
 assert.equal(mesh.material.customProgramCacheKey(),'wobble-timber-fort-roof-finish-1');
 const shader={vertexShader:'#include <common>\n#include <begin_vertex>',fragmentShader:'#include <common>\n#include <color_fragment>'};
 mesh.material.onBeforeCompile(shader);
 assert.match(shader.fragmentShader,/fwidth\(roofGrid\)/);
 assert.match(shader.fragmentShader,/vTimberRoof\.y>\.25/);
 assert.equal(g.index,null);
});
