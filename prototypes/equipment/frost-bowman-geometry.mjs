import * as THREE from 'three';
import {createBowman} from './bowman-geometry.mjs';
import {addFrostVikingHelmet} from './frost-viking-helmet.mjs';

// Viking winter kit: open forged helm, fur mantle, embroidered cloth and
// blued bow. Team fabric and original rig/grip remain recognizable.
export function createFrostBowman(team='blue',stance='extended'){
 const model=createBowman(team,stance),{root,mounts}=model;
 root.name='frost-bowman';
 const head=mounts.get('head');
 for(const item of [...head.children])if(item.name.startsWith('hood-')){head.remove(item);item.geometry.dispose();item.material.dispose();}
 addFrostVikingHelmet(head);
 const slate=new THREE.Color(0x5c8798),ice=new THREE.Color(0xd0e1dc),ink=new THREE.Color(0x2a4253),color=new THREE.Color();
 root.traverse(o=>{
  if(!o.isMesh||o.name.startsWith('body-')||o.name.includes('grip-thumb'))return;
  const n=o.name,wood=n.startsWith('bow-wood'),trim=n.startsWith('quiver-fletch')||n==='nocked-arrow-head';
  const cloth=/jerkin|armor|vest|mantle|skirt|leg-panel|sleeve|cowl/i.test(n);
  const target=wood?ink:trim?ice:cloth?ink:null;
  if(!target)return;
  const tints=o.material.vertexColors?o.geometry.getAttribute('color'):null;
  if(tints){
   for(let i=0;i<tints.count;i++){
    const light=Math.min(1,Math.max(0, .35*tints.getX(i)+.5*tints.getY(i)+.15*tints.getZ(i)));
    color.copy(target).lerp(slate,.20+light*.48);
    tints.setXYZ(i,color.r,color.g,color.b);
   }
   tints.needsUpdate=true;o.material.color.setHex(0xffffff);
  }else o.material.color.copy(target);
 });
 for(const side of ['left','right']){
  const shoe=mounts.get(side+' foot').getObjectByName(side+'-boot-shoe');
  const p=shoe.geometry.getAttribute('position');
  // The pointed stock upper exposed red toes in the in-game stance.
  // Widen the top front section into a reinforced winter toe with room
  // for the original, slightly varied foot collider and render mesh.
  for(let i=0;i<p.count;i++){
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
   const upper=THREE.MathUtils.smoothstep(y,-.045,.105);
   p.setXYZ(i,x*1.10,y*1.13+.020,z>0?z*1.08+upper*.104:z*1.04);
  }
  p.needsUpdate=true;shoe.geometry.computeVertexNormals();
 }
 const torso=mounts.get('torso');
 const winterCollar=new THREE.Group();winterCollar.name='winter-fur-mantle';torso.add(winterCollar);
 // Six low-poly wool tufts fold around the collar rather than adding
 // armor plates or a tall fin that would cover the face during draw.
 const wool=[0xd6e0d9,0xaec4c0,0xe6e5d5,0xb8cfc8,0xd1dfd7,0xaabebd];
 for(const [i,[x,y,z]] of [[-.19,.205,.157],[-.115,.21,.205],[0,.205,.215],[.115,.21,.205],[.19,.205,.157],[0,.23,-.163]].entries()){
  const fur=new THREE.Mesh(new THREE.IcosahedronGeometry(.092,0),new THREE.MeshStandardMaterial({color:wool[i],flatShading:true,roughness:.98}));
  fur.name='winter-wool-'+i;fur.position.set(x,y,z);fur.scale.set(1.02,.58,1.05);fur.rotation.z=(i-2)*.145;
  winterCollar.add(fur);
 }
 const insignia=new THREE.Mesh(new THREE.OctahedronGeometry(.039,0),new THREE.MeshStandardMaterial({color:0x9bdcd9,roughness:.49}));
 insignia.name='frost-stone-brooch';insignia.position.set(.13,.129,.251);insignia.scale.set(.75,1.19,.58);torso.add(insignia);
 // Offset embroidered panels and spare binding: keep the snow kit readable
 // from behind and preserve the original team color blocks in the sleeves.
 const clothPatch=new THREE.Mesh(new THREE.BoxGeometry(.14,.155,.012),new THREE.MeshStandardMaterial({color:0x35596e,roughness:.97}));
 clothPatch.name='winter-embroidered-back-patch';clothPatch.position.set(-.158,.006,-.208);clothPatch.rotateY(-.21);torso.add(clothPatch);
 const embroidery=new THREE.Mesh(new THREE.BoxGeometry(.085,.012,.007),new THREE.MeshStandardMaterial({color:0x80b9bb,roughness:.96}));
 embroidery.name='winter-mantle-chevron';embroidery.position.set(-.022,.015,-.010);embroidery.rotation.z=.55;clothPatch.add(embroidery);
 const opposing=embroidery.clone();opposing.position.x=.032;opposing.rotation.z=-.55;clothPatch.add(opposing);
 const pose=model.setPose;
 model.setPose=(next)=>{
  pose(next);
  const tip=model.weapon.getObjectByName('nocked-arrow-head');
  if(tip?.isMesh)tip.material.color.setHex(0x98efe4);
  model.weapon.traverse(o=>{if(o.isMesh&&o.name.startsWith('nocked-arrow-fletch-'))o.material.color.setHex(0xbedbd8);});
 };
 return model;
}
