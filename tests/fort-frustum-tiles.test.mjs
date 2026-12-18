import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {makeTimberFort} from '../src/arena-map-model.ts';
import {makeReferenceGround} from '../src/reference-ground.ts';
import {FortFrustumTiles} from '../src/fort-frustum-tiles.ts';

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
 draw({...close,shadow:true});assert.ok(fort.mesh.visible&&fort.mesh.castShadow&&subset.visible&&!subset.castShadow);
 const source=fort.mesh.geometry,fullDraw={...source.drawRange};
 const args=[null,null,camera,source,fort.mesh.material,null];
 fort.mesh.onBeforeShadow();assert.deepEqual(source.drawRange,fullDraw);
 fort.mesh.onBeforeRender(...args);assert.equal(source.drawRange.count,0);
 fort.mesh.onAfterRender(...args);assert.deepEqual(source.drawRange,fullDraw);
 fort.mesh.onBeforeRender(...args);fort.tiles.restoreColorRange();assert.deepEqual(source.drawRange,fullDraw);
 assert.equal(index.version,v);
 draw(close);assert.equal(index.version,v);assert.ok(subset.visible);
 draw(far);assert.ok(fort.mesh.visible&&!subset.visible);assert.equal(index.version,v);
});

test('shadows keep all fort casters but do not submit unseen receiver-only meadow',()=>{
 const ground=makeReferenceGround(),grass=ground.getObjectByName('batched-grass');
 const tiles=new FortFrustumTiles(grass,'meadow-probe',1400);
 const camera=new THREE.PerspectiveCamera(38,1.42,.05,150);
 camera.position.set(16,5.4,-5.7);camera.lookAt(14,3,-7.3);camera.updateMatrixWorld(true);
 assert.ok(grass.receiveShadow&&!grass.castShadow);
 tiles.sync(camera,true);
 assert.ok(!grass.visible&&tiles.mesh.visible&&tiles.mesh.receiveShadow&&!tiles.mesh.castShadow);
 const visible=tiles.mesh.geometry.drawRange.count;
 assert.ok(visible<grass.geometry.attributes.position.count-1400*3);
 assert.equal(tiles.mesh.geometry.attributes.position,grass.geometry.attributes.position);
 const upload=tiles.mesh.geometry.index.version;
 tiles.sync(camera,false);tiles.sync(camera,true);
 assert.equal(tiles.mesh.geometry.index.version,upload);
 grass.castShadow=true;
 tiles.sync(camera,true);
 assert.ok(grass.visible&&!tiles.mesh.visible,'changing the original to a caster restores the full shadow source');
});
