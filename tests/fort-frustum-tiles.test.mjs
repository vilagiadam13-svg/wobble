import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {makeTimberFort} from '../src/arena-map-model.ts';

test('close no-shadow views share fort vertices and only update the visible index selection when needed',()=>{
 const fort=makeTimberFort();
 const camera=new THREE.PerspectiveCamera(38,1.42,.05,150);
 const draw=({eye,target,shadow=false})=>{
  camera.position.set(...eye);camera.lookAt(...target);camera.updateMatrixWorld(true);
  fort.tiles.sync(camera,shadow);
 };
 const far={eye:[-1.05,28.33,57.96],target:[.02,-.40,3.72]};
 const close={eye:[16,5.4,-5.7],target:[14,3,-7.3]};
 const subset=fort.tiles.mesh;
 assert.equal(fort.group.children.length,3);
 draw(far);assert.equal(subset.geometry.index,null);assert.ok(fort.mesh.visible&&!subset.visible);
 draw(close);assert.ok(subset.visible&&!fort.mesh.visible&&fort.tiles.activeTiles>0);
 assert.equal(subset.parent,fort.group);
 const index=subset.geometry.index,v=index.version;
 assert.equal(subset.geometry.getAttribute('position'),fort.mesh.geometry.getAttribute('position'));
 assert.equal(subset.material,fort.mesh.material);
 assert.ok(fort.mesh.geometry.getAttribute('position').count-subset.geometry.drawRange.count>35000);
 draw(close);assert.equal(index.version,v);
 draw({...close,shadow:true});assert.ok(fort.mesh.visible&&fort.mesh.castShadow&&!subset.visible);
 draw(close);assert.equal(index.version,v);assert.ok(subset.visible);
 draw(far);assert.ok(fort.mesh.visible&&!subset.visible);assert.equal(index.version,v);
});
