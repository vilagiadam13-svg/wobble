import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {makeCreekFinish} from '../src/creek-finish.ts';
import {waterMeshData,WATER_Y} from '../src/timber-terrain.ts';

test('creek finish changes only the visual water material while preserving the original bank topology',()=>{
 const {vertices,indices}=waterMeshData(),g=new THREE.BufferGeometry();
 g.setAttribute('position',new THREE.BufferAttribute(vertices.slice(),3));g.setIndex(new THREE.BufferAttribute(indices.slice(),1));
 const finish=makeCreekFinish(g);
 assert.deepEqual(g.getAttribute('position').array,vertices);assert.deepEqual(g.index.array,indices);
 assert.ok(g.getAttribute('creekBank').array.every((side,i)=>side===(i%2===0?-1:1)));
 assert.ok(vertices.every((v,i)=>i%3!==1||Math.abs(v-WATER_Y)<1e-6));
 assert.equal(finish.material.opacity,.84);assert.equal(finish.material.depthWrite,false);assert.equal(finish.material.transparent,true);
 const shader={uniforms:{},vertexShader:'#include <common>\n#include <begin_vertex>',fragmentShader:'#include <common>\n#include <color_fragment>'};
 finish.material.onBeforeCompile(shader);
 assert.match(shader.vertexShader,/attribute float creekBank/);assert.match(shader.fragmentShader,/creekPhase/);
 finish.atTime(1000);assert.equal(shader.uniforms.creekPhase.value,.75);
 finish.atTime(2000);assert.equal(shader.uniforms.creekPhase.value,1.5);
 g.dispose();finish.material.dispose();
});
