// Preview-only static cosmetic batching proof. Never merge across a rigid-body mount
// or through a held weapon hierarchy. The original source costume remains available.
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
function signature(m){
 if(!m.isMeshStandardMaterial||m.transparent||m.opacity!==1||m.map||m.normalMap||m.roughnessMap||m.metalnessMap||m.emissiveMap||m.aoMap||m.alphaMap||m.bumpMap||m.displacementMap||m.envMap||m.alphaTest||m.clippingPlanes)return null;
 return JSON.stringify([m.side,m.roughness,m.metalness,m.flatShading,m.emissive.getHex(),m.emissiveIntensity,m.depthTest,m.depthWrite,m.toneMapped]);
}
function transformed(m){
 const source=m.geometry,g=source.index?source.toNonIndexed():source.clone(),p=g.getAttribute('position'),old=g.getAttribute('color'),colors=new Float32Array(p.count*3),c=m.material.color;
 for(let i=0;i<p.count;i++){
  colors[i*3]=c.r*(m.material.vertexColors&&old?old.getX(i):1);
  colors[i*3+1]=c.g*(m.material.vertexColors&&old?old.getY(i):1);
  colors[i*3+2]=c.b*(m.material.vertexColors&&old?old.getZ(i):1);
 }
 for(const key of Object.keys(g.attributes))if(!['position','normal'].includes(key))g.deleteAttribute(key);
 g.setAttribute('color',new THREE.BufferAttribute(colors,3));m.updateMatrix();g.applyMatrix4(m.matrix);return g;
}
export function batchCostume(model){
 let original=0,batches=0,removed=0;
 const source=[];const created=[];
 for(const [name,mount] of model.mounts){
  const groups=new Map();
  for(const mesh of mount.children){
   if(!mesh.isMesh||Array.isArray(mesh.material)||!mesh.visible||mesh.children.length||mesh.geometry.groups.length>1&&Array.isArray(mesh.material))continue;
   const key=signature(mesh.material);if(key===null)continue;const sig=key+'|'+mesh.castShadow+'|'+mesh.receiveShadow+'|'+mesh.renderOrder;
   const list=groups.get(sig)??[];list.push(mesh);groups.set(sig,list);
  }
  for(const list of groups.values()){
   if(list.length<2)continue;
   const gs=list.map(transformed),geo=mergeGeometries(gs,false);for(const g of gs)g.dispose();if(!geo)throw Error('incompatible costume geometry '+name);
   const first=list[0],mat=first.material.clone();mat.color.setHex(0xffffff);mat.vertexColors=true;
   const merged=new THREE.Mesh(geo,mat);merged.name='costume-batch:'+name+':'+batches;
   merged.castShadow=first.castShadow;merged.receiveShadow=first.receiveShadow;merged.renderOrder=first.renderOrder;
   // Reinsert in the original order at the first group's position.
   const index=mount.children.indexOf(first);for(const m of list){source.push({mount,mesh:m,index:mount.children.indexOf(m)});mount.remove(m);}
   mount.add(merged);mount.children.splice(mount.children.indexOf(merged),1);mount.children.splice(index,0,merged);
   created.push({mount,mesh:merged});original+=list.length;batches++;removed+=list.length-1;
  }
 }
 model.root.updateMatrixWorld(true);
 return {original,batches,removed,created,source};
}
