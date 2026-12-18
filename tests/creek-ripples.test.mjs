import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {CreekRipples,CREEK_RIPPLE_CAP} from '../src/creek-ripples.ts';
import {WATER_Y} from '../src/timber-terrain.ts';

test('arrow ripples expand, fade, and release their whole idle draw',()=>{
 const fx=new CreekRipples(),m=fx.mesh,matrix=new THREE.Matrix4(),alpha=m.geometry.getAttribute('rippleOpacity');
 assert.equal(m.visible,false);fx.splash({x:1,y:99,z:3});fx.update(0);
 assert.equal(m.count,1);assert.equal(m.visible,true);
 m.getMatrixAt(0,matrix);const start=matrix.elements[0],gain=alpha.getX(0);
 assert.ok(Math.abs(matrix.elements[13]-WATER_Y-.009)<1e-6);
 assert.equal(matrix.elements[12],1);assert.equal(matrix.elements[14],3);
 fx.update(.13);m.getMatrixAt(0,matrix);
 assert.ok(matrix.elements[0]>start&&alpha.getX(0)<gain);
 for(let i=0;i<80;i++)fx.splash({x:i,y:WATER_Y,z:3});
 fx.update(0);assert.equal(m.count,CREEK_RIPPLE_CAP);
 fx.update(.5);assert.equal(m.count,0);assert.equal(m.visible,false);
 fx.splash({x:0,y:WATER_Y,z:0});fx.update(0);fx.clear();assert.equal(m.count,0);assert.equal(m.visible,false);
});
