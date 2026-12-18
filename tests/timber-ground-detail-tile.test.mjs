import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {timberGroundDetailBytes,makeTimberGroundMaterial} from '../src/timber-ground-finish.ts';
import {paintGround} from '../src/reference-ground.ts';
import {yardMeshData,terrainMeshData} from '../src/timber-terrain.ts';

test('Timber earth and turf use one deterministic tile without changing the existing ground mesh',()=>{
 const bytes=timberGroundDetailBytes();
 assert.equal(bytes.length,64*64*4);
 assert.deepEqual(timberGroundDetailBytes(),bytes);
 let low=255,high=0,bandsDiffer=0;
 for(let i=0;i<bytes.length;i+=4){
  low=Math.min(low,bytes[i],bytes[i+1]);high=Math.max(high,bytes[i],bytes[i+1]);
  bandsDiffer+=Number(Math.abs(bytes[i]-bytes[i+1])>5);
  assert.equal(bytes[i+3],255);
 }
 assert.ok(low>=32&&high<=224&&high-low>75);
 assert.ok(bandsDiffer>64*64*.7,'earth and grass vary independently');
 for(const mesh of [yardMeshData,terrainMeshData]){
  const {vertices,indices}=mesh(),g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.BufferAttribute(vertices.slice(),3));g.setIndex(new THREE.BufferAttribute(indices.slice(),1));
  assert.equal(paintGround(g),g);assert.deepEqual(g.attributes.position.array,vertices);assert.deepEqual(g.index.array,indices);
  const mix=g.attributes.timberTurf;assert.equal(mix.count,g.attributes.position.count);
  assert.ok(mix.array.every(n=>n>=0&&n<=1));
 }
 const stage=()=>({uniforms:{},vertexShader:'#include <common>\n#include <begin_vertex>',fragmentShader:'#include <common>\n#include <color_fragment>'});
 const a=stage(),b=stage();
 makeTimberGroundMaterial().onBeforeCompile(a);
 makeTimberGroundMaterial(THREE.DoubleSide,.98).onBeforeCompile(b);
 const tile=a.uniforms.timberGroundDetail.value;
 assert.equal(tile,b.uniforms.timberGroundDetail.value);
 assert.deepEqual(tile.image.data,bytes);
 assert.equal(tile.generateMipmaps,true);
 assert.equal(tile.minFilter,THREE.LinearMipmapLinearFilter);
 assert.equal(tile.wrapS,THREE.RepeatWrapping);assert.equal(tile.wrapT,THREE.RepeatWrapping);
});
