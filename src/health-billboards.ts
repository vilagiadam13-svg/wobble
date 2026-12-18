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
 private health:number[]|null=null;
 constructor(scene:THREE.Scene,count:number){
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
  let count=0;this.tmp.quaternion.copy(q);
  for(const id of this.live){
   const hp=this.health?.[id]??0;if(!(hp>0))continue;
   const slot=this.slots[id],n=Math.min(1,hp/100);
   this.tmp.position.copy(slot.position);this.tmp.scale.set(1,1,1);this.tmp.updateMatrix();this.back.setMatrixAt(count,this.tmp.matrix);
   this.offset.set(-.36*(1-n),0,.002).applyQuaternion(q);
   this.tmp.position.add(this.offset);this.tmp.scale.x=n;this.tmp.updateMatrix();this.fill.setMatrixAt(count,this.tmp.matrix);
   this.fill.setColorAt(count++,this.color.setHex(slot.team));
  }
  this.back.count=this.fill.count=count;
  if(count){markActiveInstances(this.back.instanceMatrix,count);markActiveInstances(this.fill.instanceMatrix,count);if(this.fill.instanceColor)markActiveInstances(this.fill.instanceColor,count);}
 }
}
