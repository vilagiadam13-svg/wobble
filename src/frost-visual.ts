import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// Oblique, faceted ice rather than a transparent ball or full-screen glow.
// Shared meshes live for the scene; neither growth nor shatter allocates geometry.
const ice=new THREE.MeshStandardMaterial({color:0x6bbfd5,roughness:.29,metalness:.09,flatShading:true,emissive:0x15516e,emissiveIntensity:.23});
const rim=new THREE.MeshStandardMaterial({color:0xa7e3f2,roughness:.36,flatShading:true,emissive:0x336578,emissiveIntensity:.15});
function facet(width:number,height:number,depth:number,lean:number){
 const g=new THREE.CylinderGeometry(.56,1,1,5,1,false);
 const p=g.attributes.position;
 for(let i=0;i<p.count;i++){
  const y=p.getY(i)+.5;
  p.setXYZ(i,p.getX(i)*width+y*lean,y*height,p.getZ(i)*depth);
 }
 g.computeVertexNormals();return g;
}
const large=[
 facet(.113,.39,.093,.075),
 facet(.076,.29,.07,-.052).rotateZ(.33).translate(.13,.027,-.03),
 facet(.069,.25,.07,.07).rotateZ(-.24).translate(-.14,.005,.03),
];
const core=mergeGeometries(large)!;large.forEach(g=>g.dispose());
const crown=facet(.063,.22,.07,-.026).rotateZ(-.28);
const shard=facet(.043,.13,.048,.03).translate(0,-.045,0);
const mantle=[
 facet(.14,.41,.074,.105).rotateZ(-.32).translate(-.28,.07,.08),
 facet(.12,.32,.073,-.064).rotateZ(.34).translate(-.48,.20,.01),
 facet(.105,.29,.085,.07).rotateZ(-.57).translate(-.13,.19,-.09),
];
const mantleGeometry=mergeGeometries(mantle)!;mantle.forEach(g=>g.dispose());
export const frostAnchors=[
 ['left foot',-.128,.034,.026,.64],['right foot',.128,.034,.026,.64],
 ['left shin',-.131,-.085,.087,.83],['right shin',.131,-.085,.087,.83],
 ['pelvis',-.225,-.12,-.096,1.05],['torso',.26,-.20,-.163,1.17],
] as const;
export function makeIceShell(){
 const root=new THREE.Group();root.name='frost-chill-boot-chips';
 for(let i=0;i<frostAnchors.length;i++){
  const cluster=new THREE.Group();cluster.name='frost-ice-crystal-'+i;
  const tip=new THREE.Mesh(crown,rim);tip.position.set(.03,.143,.035);
  cluster.add(new THREE.Mesh(core,ice),tip);
  if(i===5)cluster.add(new THREE.Mesh(mantleGeometry,ice));
  // One loose fragment per anchor follows the thaw arc. The attached shell
  // remains visible and collapses briefly under the flying shard.
  const fragment=new THREE.Mesh(shard,rim);fragment.name='frost-thaw-shard-'+i;fragment.visible=false;
  root.add(cluster,fragment);
 }
 return root;
}
export function makeFrostFlight(cap:number){
 const geometry=new THREE.CylinderGeometry(.067,.009,1.34,6,1,true).rotateX(Math.PI/2).translate(0,0,-.77);
 const material=new THREE.ShaderMaterial({
  transparent:true,depthWrite:false,side:THREE.FrontSide,blending:THREE.AdditiveBlending,
  vertexShader:`
   varying vec2 iceUv;
   void main(){
    iceUv=uv;
    gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.0);
   }`,
  fragmentShader:`
   varying vec2 iceUv;
   void main(){
    float trail=smoothstep(0.0,0.72,iceUv.y)*(1.0-smoothstep(0.83,1.0,iceUv.y));
    float grain=0.52+0.48*pow(abs(sin((iceUv.x*6.0+iceUv.y*1.1)*3.14159)),7.0);
    gl_FragColor=vec4(mix(vec3(0.20,0.48,0.70),vec3(0.66,0.97,1.0),trail),trail*grain*0.49);
   }`,
 });
 const mesh=new THREE.InstancedMesh(geometry,material,cap);
 mesh.name='frost-arrow-flight-aura';mesh.count=0;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.frustumCulled=false;
 return mesh;
}
