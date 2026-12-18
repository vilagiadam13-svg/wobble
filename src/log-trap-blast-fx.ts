import * as THREE from 'three';
import {terrainHeight} from './timber-terrain.ts';

type V={x:number;y:number;z:number};
export type TrapBlastEffect={kind:'blast';point:V;strength:number;velocity:V};
const spec={
 flash:{cap:4,count:4,colors:[0xfff1b1,0xffdb70,0xfffbdc]},
 core:{cap:20,count:18,colors:[0xff8a16,0xffb52b,0xe94b13,0xffdf8a]},
 smoke:{cap:18,count:12,colors:[0x625e56,0x80766b,0x514f4a,0x9a8b7b]},
 chips:{cap:26,count:20,colors:[0x9c6c42,0xc29a62,0x6f5842,0xa58a67]},
 sparks:{cap:24,count:18,colors:[0xffdc76,0xffa53a,0xfff0ac]},
 dust:{cap:12,count:10,colors:[0xc0a37b,0xd4b990,0xa98c68]}
} as const;
type Layer=keyof typeof spec;
const layers=Object.keys(spec) as Layer[];
export const BLAST_PARTICLE_CAP=layers.reduce((n,k)=>n+spec[k].cap,0);
export const BLAST_DRAW_CAP=layers.length;
type Particle={alive:boolean;age:number;life:number;delay:number;radius:number;phase:number;p:THREE.Vector3;v:THREE.Vector3;spin:THREE.Vector3;color:THREE.Color};
type Pool={mesh:THREE.InstancedMesh;slots:Particle[];cursor:number};
const finite=(v:V)=>Number.isFinite(v.x)&&Number.isFinite(v.y)&&Number.isFinite(v.z);
function faceted(shape:THREE.BufferGeometry,seed:number){
 // Deterministic coordinate-derived perturbation preserves welded positions
 // across duplicated triangle vertices, unlike independent vertex noise.
 const a=shape.getAttribute('position');
 for(let i=0;i<a.count;i++){const x=a.getX(i),y=a.getY(i),z=a.getZ(i),k=.86+.28*(.5+.5*Math.sin(x*13.7+y*9.3+z*17.1+seed));a.setXYZ(i,x*k,y*k,z*k);}
 shape.computeVertexNormals();return shape;
}
function makePool(k:Layer):Pool{
 const g=faceted(k==='flash'?new THREE.ConeGeometry(1,2,5,1):k==='chips'||k==='sparks'?new THREE.TetrahedronGeometry(1,0):k==='smoke'?new THREE.IcosahedronGeometry(1,1):k==='dust'?new THREE.DodecahedronGeometry(1,0):new THREE.IcosahedronGeometry(1,0),layers.indexOf(k)*2.1);
 const hot=k==='flash'||k==='sparks';
 const soft=k==='dust'||k==='smoke';
 const mat=hot?new THREE.MeshBasicMaterial({color:0xffffff,toneMapped:false,transparent:k==='flash',opacity:k==='flash'?.82:1,depthWrite:k!=='flash'}):new THREE.MeshStandardMaterial({color:0xffffff,roughness:1,flatShading:true,emissive:k==='core'?0xe5520b:k==='smoke'?0x65594d:0x000000,emissiveIntensity:k==='core'?.28:k==='smoke'?.20:0,transparent:soft,opacity:k==='dust'?.42:k==='smoke'?.48:1,depthWrite:!soft});
 const mesh=new THREE.InstancedMesh(g,mat,spec[k].cap);
 mesh.name='trap-blast-'+k;mesh.renderOrder=k==='dust'?3:k==='smoke'?2:k==='flash'?1:0;mesh.count=0;mesh.visible=false;mesh.frustumCulled=false;mesh.castShadow=false;mesh.receiveShadow=false;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
 const slots=Array.from({length:spec[k].cap},()=>({alive:false,age:0,life:1,delay:0,radius:0,phase:0,p:new THREE.Vector3(),v:new THREE.Vector3(),spin:new THREE.Vector3(),color:new THREE.Color()}));
 return {mesh,slots,cursor:0};
}
// Six reusable, bounded instance pools. No physics bodies or scene lights.
// Geometry stays allocated across resets; empty pools issue no draw calls.
export class LogTrapBlastFX{
 readonly group=new THREE.Group();
 readonly pools=Object.fromEntries(layers.map(k=>[k,makePool(k)])) as Record<Layer,Pool>;
 private seed=923817;private tmp=new THREE.Object3D();
 private readonly up=new THREE.Vector3(0,1,0);private readonly direction=new THREE.Vector3();
 private alive=0;
 private readonly powder:boolean;
 private readonly ground:(x:number,z:number)=>number;
 constructor(powder=false,ground=terrainHeight){
  this.powder=powder;this.ground=ground;
  this.group.name=powder?'powder-blast-fx':'trap-blast-fx';this.group.visible=false;
  for(const k of layers){
   const mesh=this.pools[k].mesh;
   if(powder)mesh.name='powder-blast-'+k;
   this.group.add(mesh);
  }
 }
 private rand(){this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0;return this.seed/4294967296;}
 get activeCount(){return this.alive;}
 get counts(){return Object.fromEntries(layers.map(k=>[k,this.pools[k].mesh.count])) as Record<Layer,number>;}
 clear(){
  this.seed=923817;this.alive=0;this.group.visible=false;
  for(const k of layers){const pool=this.pools[k];pool.cursor=0;pool.mesh.count=0;pool.mesh.visible=false;for(const p of pool.slots)p.alive=false;}
 }
 emit(e:TrapBlastEffect){
  if(!finite(e.point)||!finite(e.velocity)||!Number.isFinite(e.strength)||e.strength<=0)return false;
  const power=Math.min(1,e.strength),scale=(.65+.75*power)*(this.powder?.51:1),origin=e.point;
  for(const k of layers){
   const pool=this.pools[k],s=spec[k],n=Math.max(1,Math.round(s.count*(.55+.45*power)*(this.powder?.52:1))),r0=this.rand()*Math.PI*2;
   for(let i=0;i<n;i++){
    const p=pool.slots[pool.cursor];pool.cursor=(pool.cursor+1)%pool.slots.length;if(!p.alive)this.alive++;
    const a=r0+i*2*Math.PI/n+(this.rand()-.5)*.40,r=this.rand(),x=Math.cos(a),z=Math.sin(a);
    p.alive=true;p.age=0;p.phase=this.rand()*6.28;p.spin.set((this.rand()-.5)*9,(this.rand()-.5)*10,(this.rand()-.5)*9);
    const tone=s.colors[Math.floor(this.rand()*s.colors.length)];
    p.color.setHex(tone).multiplyScalar(.92+this.rand()*.13);
    if(this.powder&&k==='smoke')p.color.setRGB(p.color.r*.84,p.color.g*.72,p.color.b*.83);
    const scatter=(k==='flash'?.24:k==='core'?.34:k==='smoke'?.32:k==='dust'?.65:.32)*scale*(.45+r);
    const floor=this.ground(origin.x+x*scatter,origin.z+z*scatter);
    const y=Math.max(origin.y,floor)+(k==='flash'?.26:k==='core'?.19:k==='smoke'?.30:k==='dust'?.06:.12)*scale;
    p.p.set(origin.x+x*scatter,y,origin.z+z*scatter);
    // Keep motion visually coupled to the contact without following the log
    // or letting arbitrary simulation speed turn sparks into long streaks.
    const vx=THREE.MathUtils.clamp(e.velocity.x,-8,8)*.055,vz=THREE.MathUtils.clamp(e.velocity.z,-8,8)*.055;
    const radial=(k==='flash'?1.7:k==='core'?4.4:k==='smoke'?1.45:k==='dust'?2.9:k==='chips'?5.0:7.0)*scale*(.55+r*.65);
    const vertical=(k==='flash'?2.5:k==='core'?3.7:k==='smoke'?2.7:k==='dust'?.12:k==='chips'?3.8:5.0)*scale*(.5+this.rand());
    p.v.set(x*radial+vx,vertical,z*radial+vz);
    p.delay=k==='smoke'?.08+this.rand()*.16:k==='dust'?.025+this.rand()*.055:k==='core'?this.rand()*.025:0;
    p.life=k==='flash'?.078+this.rand()*.025:k==='core'?.24+this.rand()*.14:k==='smoke'?.88+this.rand()*.42:k==='dust'?.52+this.rand()*.36:k==='chips'?.58+this.rand()*.30:.28+this.rand()*.30;
    p.radius=(k==='flash'?.23:k==='core'?.29:k==='smoke'?.30:k==='dust'?.24:k==='chips'?.10:.040)*scale*(.68+this.rand()*.62);
   }
  }
  this.group.visible=true;return true;
 }
 update(dt:number){
  if(!Number.isFinite(dt)||dt<0||!this.alive)return;
  // Caller already caps frame delta; additionally subdivide arbitrary
  // standalone test updates so gravity, bounce and drag remain bounded.
  let remaining=Math.min(dt,2);
  while(remaining>1e-8){const h=Math.min(.025,remaining);remaining-=h;
   for(const k of layers)for(const p of this.pools[k].slots){
    if(!p.alive)continue;
    const before=Math.max(0,p.age-p.delay);p.age+=h;
    const t=p.age-p.delay;if(t<0)continue;if(t>=p.life){p.alive=false;this.alive--;continue;}
    const step=t-before;if(step<=0)continue;
    const ballistic=k==='chips'||k==='sparks',drag=k==='dust'?2.0:k==='smoke'?1.65:k==='core'?2.8:ballistic?.7:5;
    p.v.x*=Math.exp(-step*drag);p.v.z*=Math.exp(-step*drag);
    p.v.y-=step*(ballistic?9.81:k==='core'?3.2:k==='smoke'?-.35:k==='dust'?0:2);
    if(k==='smoke')p.v.y=Math.min(2.5,p.v.y);
    p.p.addScaledVector(p.v,step);
    const floor=this.ground(p.p.x,p.p.z)+(k==='dust'?.05:.035);
    if(p.p.y<floor){p.p.y=floor;if(ballistic&&p.v.y<0){p.v.y=-p.v.y*.19;p.v.x*=.62;p.v.z*=.62;}else if(!ballistic)p.v.y=Math.max(0,p.v.y);}
   }
  }
  for(const k of layers){
   const {mesh,slots}=this.pools[k];let n=0;
   for(const p of slots){
    if(!p.alive||p.age<p.delay)continue;
    const t=(p.age-p.delay)/p.life,fade=Math.min(1,(1-t)*(k==='smoke'?2.5:4.5)),grow=k==='flash'?.45+1.6*Math.sin(Math.PI*t*.83):k==='core'?.62+1.85*t:k==='smoke'?.65+2.0*t:k==='dust'?.65+2.6*t:1;
    const size=p.radius*grow*fade;
    this.tmp.position.copy(p.p);
    if(k==='sparks'||k==='flash'){this.direction.copy(p.v);if(this.direction.lengthSq()<1e-8)this.direction.copy(this.up);this.tmp.quaternion.setFromUnitVectors(this.up,this.direction.normalize());}
    else this.tmp.rotation.set(p.phase+p.spin.x*p.age,p.spin.y*p.age,p.spin.z*p.age);
    if(k==='sparks')this.tmp.scale.set(size,size*(2.5+Math.min(4,p.v.length()*.35)),size);
    else if(k==='dust')this.tmp.scale.set(size*1.65,size*.18,size*1.35);
    else if(k==='chips')this.tmp.scale.set(size*.65,size*2.15,size*.48);
    else if(k==='flash')this.tmp.scale.set(size*.42,size*2.12,size*.42);
    else this.tmp.scale.set(size,size*(k==='smoke'?1.16:1.04),size*.90);
    this.tmp.updateMatrix();mesh.setMatrixAt(n,this.tmp.matrix);mesh.setColorAt(n,p.color);n++;
   }
   mesh.count=n;mesh.visible=n>0;mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
  }
  this.group.visible=this.alive>0;
 }
}
