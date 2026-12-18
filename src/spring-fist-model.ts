import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
const mat=(color:number)=>new THREE.MeshStandardMaterial({color,roughness:.8,flatShading:true});
const shell=mat(0xc3cdd5),blue=mat(0x567eb4),dark=mat(0x343d48),red=mat(0xde4449),cream=mat(0xf4e4cc),gold=mat(0xf9bd38),metal=mat(0x9caab5);
// The existing enamel and stars double as a no-sound readiness cue.
const quietGold=mat(0x8e7147),readyEnamel=new THREE.MeshStandardMaterial({color:0xffe189,emissive:0xffb019,emissiveIntensity:.42,roughness:.72,flatShading:true});
const box=new RoundedBoxGeometry(1,1,1,1,.11),ball=new THREE.IcosahedronGeometry(1,2);
function block(g:THREE.Group,m:THREE.Material,x:number,y:number,z:number,sx:number,sy:number,sz:number,geo:THREE.BufferGeometry=box){const o=new THREE.Mesh(geo,m);o.position.set(x,y,z);o.scale.set(sx,sy,sz);o.castShadow=true;g.add(o);return o;}
const shape=new THREE.Shape();for(let i=0;i<10;i++){const a=Math.PI/2+i*Math.PI/5,r=i%2?.022:.046,x=Math.cos(a)*r,y=Math.sin(a)*r;i?shape.lineTo(x,y):shape.moveTo(x,y);}shape.closePath();const star=new THREE.ExtrudeGeometry(shape,{depth:.006,bevelEnabled:false});
class Coil extends THREE.Curve<THREE.Vector3>{constructor(){super();}getPoint(t:number){const a=t*Math.PI*2*10;return new THREE.Vector3(.076*Math.cos(a),.076*Math.sin(a),t);}}
const springGeo=new THREE.TubeGeometry(new Coil(),100,.015,5,false);
// Every factory uses the same knuckle mesh, local pose and projection.
// Cache immutable geometry, never share Mesh instances or their transforms.
let bandageGeometry:readonly THREE.BufferGeometry[]|null=null;
function projectedBandage(knuckles:THREE.Mesh){
 if(bandageGeometry)return bandageGeometry;
 const normal=new THREE.Vector3(.8,.26,.7).normalize(),right=new THREE.Vector3(normal.z,0,-normal.x).normalize(),up=new THREE.Vector3().crossVectors(normal,right);
 const centre=knuckles.position.clone(),ray=new THREE.Raycaster();knuckles.updateMatrixWorld(true);const strips:THREE.BufferGeometry[]=[];
 for(const [index,angle] of [-Math.PI/4,Math.PI/4].entries()){
  const verts:number[]=[],indices:number[]=[],n=12,w=4;
  for(let j=0;j<=n;j++)for(let i=0;i<=w;i++){
   const x=(i/w-.5)*.019,y=(j/n-.5)*.076;
   const a=x*Math.cos(angle)-y*Math.sin(angle),b=x*Math.sin(angle)+y*Math.cos(angle);
   const from=centre.clone().addScaledVector(normal,1).addScaledVector(right,a).addScaledVector(up,b);
   ray.set(from,normal.clone().negate());const hit=ray.intersectObject(knuckles,false)[0];
   if(!hit)throw new Error('Bandage misses glove surface');
   const p=hit.point.addScaledVector(normal,.002+index*.0012);verts.push(p.x,p.y,p.z);
  }
  for(let j=0;j<n;j++)for(let i=0;i<w;i++){const a=j*(w+1)+i,b=a+1,c=a+w+1,d=c+1;indices.push(a,b,d,a,d,c);}
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));geometry.setIndex(indices);geometry.computeVertexNormals();
  strips.push(geometry);
 }
 return bandageGeometry=strips;
}
const housingGeometry=new Map<string,THREE.BufferGeometry>();
function combineHousing(group:THREE.Group,pieces:THREE.Mesh[],name:string,material:THREE.Material){
 let geometry=housingGeometry.get(name);
 if(!geometry){
  const transformed=pieces.map(p=>{p.updateMatrix();return p.geometry.clone().applyMatrix4(p.matrix);});
  const merged=mergeGeometries(transformed);
  for(const g of transformed)g.dispose();
  if(!merged)throw new Error('Incompatible Spring housing geometry');
  housingGeometry.set(name,merged);geometry=merged;
 }
 const match=new THREE.Mesh(geometry,material);match.name=name;
 match.castShadow=pieces[0].castShadow;match.receiveShadow=pieces[0].receiveShadow;
 group.remove(...pieces);group.add(match);return match;
}
export function makeSpringFist(){const housing=new THREE.Group(),glove=new THREE.Group();
 block(housing,shell,0,.045,-.025,.29,.26,.32);block(housing,cream,0,.045,.17,.29,.27,.055);block(housing,dark,0,.045,.202,.19,.18,.025);
 const stars:THREE.Mesh[]=[];
 for(const sign of [-1,1]){block(housing,blue,sign*.15,.045,-.02,.024,.15,.22);const m=new THREE.Mesh(star,gold);m.position.set(sign*.165,.048,-.02);m.rotation.y=sign*Math.PI/2;housing.add(m);stars.push(m);}
 const enamel=block(housing,red,0,.198,-.04,.13,.057,.12);enamel.name='spring-ready-enamel';for(const z of [-.14,.015])block(housing,dark,0,-.093,z,.24,.075,.075);
 // Only equal materials and shadow policies are merged. The separate
 // moving glove/rail and readiness enamel keep their geometry.
 combineHousing(housing,housing.children.filter(p=>(p as THREE.Mesh).material===blue) as THREE.Mesh[],'spring-painted-sides',blue);
 combineHousing(housing,housing.children.filter(p=>(p as THREE.Mesh).material===dark) as THREE.Mesh[],'spring-dark-frame',dark);
 const joinedStars=combineHousing(housing,stars,'spring-readiness-stars',gold);
 block(glove,blue,0,0,-.12,.22,.23,.105);block(glove,cream,0,0,-.16,.23,.24,.035);const knuckles=block(glove,red,0,.018,.02,.165,.167,.19,ball);knuckles.name='glove-knuckles';block(glove,red,-.105,-.05,-.005,.074,.091,.114,ball);
 // Project the crossed strips directly onto the faceted knuckle mesh.
 // Keep the original outer-side placement, with no floating or buried bars.
 const bandage=new THREE.Group();bandage.name='glove-bandage-x';
 for(const [index,geometry] of projectedBandage(knuckles).entries()){
  const strip=new THREE.Mesh(geometry,cream);strip.name='bandage-strip-'+index;bandage.add(strip);
 }
 glove.add(bandage);
 const spring=new THREE.Mesh(springGeo,metal);spring.castShadow=true;let previous:boolean|null=null;
 const showReady=(ready:boolean)=>{if(ready===previous)return;previous=ready;enamel.material=ready?readyEnamel:red;joinedStars.material=ready?gold:quietGold;};
 return {housing,glove,spring,showReady};
}
