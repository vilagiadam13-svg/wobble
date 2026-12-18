import * as THREE from 'three';
import {markActiveInstances} from './active-instance-upload.ts';

function batch(width:number,height:number,color:number,order:number,count:number){
 const m=new THREE.InstancedMesh(new THREE.PlaneGeometry(width,height),new THREE.MeshBasicMaterial({color,depthTest:false,depthWrite:false}),count);
 m.count=0;m.renderOrder=order;m.frustumCulled=false;m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);return m;
}
export class HealthBillboards{
 readonly back:THREE.InstancedMesh;
 readonly fill:THREE.InstancedMesh;
 private readonly slots:{position:THREE.Vector3;team:number}[];
 private readonly live:number[]=[];
 private readonly tmp=new THREE.Object3D();
 private readonly offset=new THREE.Vector3();
 private readonly color=new THREE.Color();
 private readonly frames:Float64Array;
 private readonly tints:Uint32Array;
 private readonly orientation=new THREE.Quaternion();
 private count=0;
 private health:number[]|null=null;
 constructor(scene:THREE.Scene,count:number){
  this.frames=new Float64Array(count*4);this.tints=new Uint32Array(count);
  this.slots=Array.from({length:count},()=>({position:new THREE.Vector3(),team:0xffffff}));
  this.back=batch(.76,.11,0x202020,10,count);this.fill=batch(.72,.075,0xffffff,11,count);
  this.back.name='health-bar-backs';this.fill.name='health-bar-fills';scene.add(this.back,this.fill);
 }
 setHealth(h:number[]|null){this.health=h;}
 begin(){this.live.length=0;}
 anchor(unit:number,p:THREE.Vector3,height:number,team:number){
  const slot=this.slots[unit];if(!slot)return;
  slot.position.copy(p);slot.position.y+=height;slot.team=team;this.live.push(unit);
 }
 sync(q:THREE.Quaternion){
  const reoriented=!this.orientation.equals(q);
  if(reoriented){this.orientation.copy(q);this.tmp.quaternion.copy(q);}
  let count=0,backChanged=false,fillChanged=false,tintChanged=false;
  for(const id of this.live){
   const hp=this.health?.[id]??0;if(!(hp>0))continue;
   const {position,team}=this.slots[id],n=Math.min(1,hp/100),j=count*4;
   const fresh=count>=this.count,f=this.frames;
   const shifted=fresh||reoriented||f[j]!==position.x||f[j+1]!==position.y||f[j+2]!==position.z;
   if(shifted){
    f[j]=position.x;f[j+1]=position.y;f[j+2]=position.z;
    this.tmp.position.copy(position);this.tmp.scale.set(1,1,1);this.tmp.updateMatrix();
    this.back.setMatrixAt(count,this.tmp.matrix);backChanged=true;
   }
   if(shifted||f[j+3]!==n){
    f[j+3]=n;
    this.offset.set(-.36*(1-n),0,.002).applyQuaternion(q);
    this.tmp.position.copy(position).add(this.offset);this.tmp.scale.set(n,1,1);this.tmp.updateMatrix();
    this.fill.setMatrixAt(count,this.tmp.matrix);fillChanged=true;
   }
   if(fresh||this.tints[count]!==team){
    this.tints[count]=team;this.fill.setColorAt(count,this.color.setHex(team));tintChanged=true;
   }
   count++;
  }
  this.count=this.back.count=this.fill.count=count;
  // As with the arrow batches, unrendered writes stay pending on no-ops,
  // and a slot re-entering the active prefix is fully rebuilt.
  if(backChanged)markActiveInstances(this.back.instanceMatrix,count);
  if(fillChanged)markActiveInstances(this.fill.instanceMatrix,count);
  if(tintChanged&&this.fill.instanceColor)markActiveInstances(this.fill.instanceColor,count);
 }
}
