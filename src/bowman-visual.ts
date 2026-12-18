import {bowFiringAnchor} from './bow-firing-anchor.ts';
import {mountClothingSurfaces} from './blood-clothing.ts';
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {createBowman,BOW_TIPS,BOW_RISER_X} from '../prototypes/equipment/bowman-geometry.mjs';
import {createFrostBowman} from '../prototypes/equipment/frost-bowman-geometry.mjs';
import {createKnight} from '../prototypes/equipment/knight-geometry.mjs';
import {interpolateRotation} from './render-pose.ts';
import type {Part,RagdollLab,Team} from './ragdoll.ts';
import {FROST_THAW_TICKS,MAX_BOW_ARROWS,bowReleaseProgress,type BowmanCombat} from './bowman.ts';
import {BOW_ARM_NAMES,createBowDrawPose,fitBowPresentedDrawArm,fitBowSupportArm} from './bow-draw-arm.ts';
import {BOW_REST_DEPTH,BowArmTransition,BowStringRecovery,BowTurnTransition} from './bow-pose-transition.ts';
import {makeIceShell,makeFrostFlight,frostAnchors} from './frost-visual.ts';
import {markActiveInstances} from './active-instance-upload.ts';

const bodyNames=new Set(createKnight().pieces.filter(p=>p.kind==='body').map(p=>p.id));
const cache=new Map<string,ReturnType<typeof createBowman>>();
const shaft=new THREE.CylinderGeometry(.010,.012,.82,6).rotateX(Math.PI/2).translate(0,0,-.50);
const point=new THREE.ConeGeometry(.026,.11,4).rotateX(Math.PI/2).translate(0,0,-.055);
const feather=new THREE.BoxGeometry(.061,.007,.13).translate(0,0,-.80);
const wood=new THREE.MeshStandardMaterial({color:0xc1965d,roughness:.88}),metal=new THREE.MeshStandardMaterial({color:0xbac1bc,roughness:.47,metalness:.27}),white=new THREE.MeshStandardMaterial({color:0xf0dfb9,roughness:.91}),cord=new THREE.CylinderGeometry(.0055,.0055,1,5);
const forward=new THREE.Vector3(0,0,1),up=new THREE.Vector3(0,1,0),rev=new THREE.Quaternion(),a=new THREE.Vector3(),b=new THREE.Vector3(),delta=new THREE.Vector3();
const tiltUp=new THREE.Vector3(-.23,.97,0).normalize(),carrySide=new THREE.Vector3(),carryUp=new THREE.Vector3(),bowAxis=new THREE.Vector3(),bowRight=new THREE.Vector3(),bowUp=new THREE.Vector3();
const bowBasis=new THREE.Matrix4(),carryQ=new THREE.Quaternion(),aimQ=new THREE.Quaternion();
function bowFrame(q:THREE.Quaternion,direction:THREE.Vector3,preferredUp:THREE.Vector3){
 bowAxis.copy(direction).normalize();
 bowRight.crossVectors(preferredUp,bowAxis);
 if(bowRight.lengthSq()<.0001)bowRight.crossVectors(Math.abs(bowAxis.x)<.9?a.set(1,0,0):up,bowAxis);
 bowRight.normalize();bowUp.crossVectors(bowAxis,bowRight);
 return q.setFromRotationMatrix(bowBasis.makeBasis(bowRight,bowUp,bowAxis));
}
const frostTip=new THREE.MeshStandardMaterial({color:0x98efe4,roughness:.44,metalness:.20});
const frostTint=new THREE.Color(0x84f6ef),plainTint=new THREE.Color(0xffffff);
function makeArrow(frost=false){
 const g=new THREE.Group();g.add(new THREE.Mesh(shaft,wood),new THREE.Mesh(point,frost?frostTip:metal),new THREE.Mesh(featherBatchGeometry,white));
 return g;
}
function flightBatch(name:string,g:THREE.BufferGeometry,m:THREE.Material){
 const mesh=new THREE.InstancedMesh(g,m,MAX_BOW_ARROWS);
 mesh.name=name;mesh.count=0;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.frustumCulled=false;
 return mesh;
}
function flightFeathers(){
 const pieces=Array.from({length:3},(_,k)=>feather.clone().rotateZ(Math.PI*k/3));
 const geometry=mergeGeometries(pieces);
 for(const piece of pieces)piece.dispose();
 if(!geometry)throw Error('Arrow feather batches must use one geometry layout');
 return geometry;
}
const featherBatchGeometry=flightFeathers();
const gripStart=new THREE.Vector3(),gripEnd=new THREE.Vector3(),gripPickOnRay=new THREE.Vector3(),gripPickPoint=new THREE.Vector3();
export function looseBowGripPick(mesh:THREE.Object3D,rays:THREE.Raycaster){
 // Thin rounded grip wrap leaves a few pixels of apparent space from
 // ground level. Use a short target around the actual grip only; a ray
 // through blank space between the brace and the limbs is still a miss.
 gripStart.set(BOW_RISER_X,-.108,0).applyMatrix4(mesh.matrixWorld);
 gripEnd.set(BOW_RISER_X,.108,0).applyMatrix4(mesh.matrixWorld);
 if(rays.ray.distanceSqToSegment(gripStart,gripEnd,gripPickOnRay,gripPickPoint)>.084**2)return null;
 const distance=gripPickOnRay.distanceTo(rays.ray.origin);
 if(distance<rays.near||distance>rays.far)return null;
 return {distance,point:gripPickPoint};
}
const baked=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.88,flatShading:true});
function bakeGroup(group:THREE.Group,preserve:THREE.Object3D|null,name:string){
 const bindInv=group.matrixWorld.clone().invert(),geometries:THREE.BufferGeometry[]=[];
 for(const root of [...group.children]){
  if(root===preserve)continue;
  root.traverse(o=>{
   if(!(o instanceof THREE.Mesh))return;
   const source=o.geometry as THREE.BufferGeometry,g=source.index?source.toNonIndexed():source.clone(),n=g.getAttribute('position').count;
   const m=o.material as THREE.MeshStandardMaterial,c=new Float32Array(n*3);
   const tint=m.vertexColors?g.getAttribute('color'):undefined;
   // The authored hood/cowl and seams use facet tints; baking must not
   // turn those white or replace them with a single material color.
   for(let i=0;i<n;i++){
    const j=i*3;
    c[j]=(tint?.getX(i)??1)*m.color.r;
    c[j+1]=(tint?.getY(i)??1)*m.color.g;
    c[j+2]=(tint?.getZ(i)??1)*m.color.b;
   }
   g.deleteAttribute('uv');g.setAttribute('color',new THREE.BufferAttribute(c,3));
   g.applyMatrix4(bindInv.clone().multiply(o.matrixWorld));geometries.push(g);source.dispose();m.dispose();
  });
  group.remove(root);
 }
 if(geometries.length){
  const merged=mergeGeometries(geometries);for(const g of geometries)g.dispose();
  const mesh=new THREE.Mesh(merged,baked);mesh.name=name;group.add(mesh);
 }
}
function makeKit(team:Team,frost=false){
 const key=team+':'+(frost?'frost':'classic');
 let template=cache.get(key);
 if(!template){
  template=frost?createFrostBowman(team==='red'?'red':'blue'):createBowman(team);cache.set(key,template);
  for(const mount of template.mounts.values())for(const object of [...mount.children])if(bodyNames.has(object.name)){const mesh=object as THREE.Mesh<THREE.BufferGeometry,THREE.Material>;mount.remove(mesh);mesh.geometry.dispose();mesh.material.dispose();}
  template.root.updateMatrixWorld(true);
  const old=template.weapon.getObjectByName('bow-string-and-nocked-arrow');if(old){old.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();o.material.dispose();}});old.removeFromParent();}
  for(const [name,mount] of template.mounts)bakeGroup(mount,template.weapon,name==='head'?(frost?'frost-viking-helmet':'hood-crown'):'bowman-kit:'+name);
  bakeGroup(template.weapon,null,'bow-woodwork');
 }
 const root=template.root.clone(),mounts=new Map<string,THREE.Group>();
 for(const name of template.mounts.keys())mounts.set(name,root.getObjectByName('mount:'+name) as THREE.Group);
 const weapon=root.getObjectByName('bow') as THREE.Group,strings=[new THREE.Mesh(cord,white),new THREE.Mesh(cord,white)],arrow=makeArrow(frost);
 weapon.add(...strings,arrow);root.traverse(o=>{if(o instanceof THREE.Mesh)o.receiveShadow=true;});
 return {root,mounts,weapon,strings,arrow,drawArm:createBowDrawPose(),supportArm:createBowDrawPose(),visibleDraw:false,supportDraw:false,renderDrawArm:false,drawTransition:new BowArmTransition(),supportTransition:new BowArmTransition(),turnTransition:new BowTurnTransition(),stringRecovery:new BowStringRecovery()};
}
function restString(string:THREE.Mesh,index:number){
 a.set(...BOW_TIPS[index]);const notch=b.set(0,0,-BOW_REST_DEPTH);
 delta.subVectors(notch,a);string.position.copy(a).lerp(notch,.5);string.scale.y=delta.length();
 string.quaternion.setFromUnitVectors(up,delta.normalize());
}
function makeLooseBowModel(){
 const kit=makeKit('blue');kit.weapon.removeFromParent();kit.weapon.remove(kit.arrow);
 for(const [i,string] of kit.strings.entries())restString(string,i);
 return kit.weapon;
}
export function makeBowmanGhost(frost=false){return (frost?createFrostBowman('blue'):createBowman('blue')).root;}
export class BowmanVisuals{
 readonly root=new THREE.Group();
 private units=new Map<number,ReturnType<typeof makeKit>>();
 private readonly flight=new THREE.Group();
 private readonly flightBatches=[flightBatch('flying-arrow-shafts',shaft,wood),flightBatch('flying-arrow-tips',point,metal),flightBatch('flying-arrow-feathers',featherBatchGeometry,white)];
 private readonly flightPose=new THREE.Object3D();
 private readonly supportGrip=new THREE.Vector3();
 private readonly drawOrigin=new THREE.Vector3();
 private readonly drawAxis=new THREE.Vector3();
 private readonly drawWorld=new THREE.Quaternion();
 private readonly flightFrames=new Float64Array(MAX_BOW_ARROWS*6);
 private readonly flightFrost=new Uint8Array(MAX_BOW_ARROWS);
 private aura?:ReturnType<typeof makeFrostFlight>;
 private readonly chillMarks=new Map<number,THREE.Group>();
 private lastFlightCount=0;
 constructor(){this.flight.add(...this.flightBatches);}
 private loose=new Map<number,{mesh:THREE.Group;part:Part}>();
 private state:BowmanCombat|null=null;
 clothingSurfaces(part:Part){
  const kit=this.units.get(part.unit);
  if(!kit||this.state?.units.get(part.unit)?.rig.get(part.def.name)!==part)return [];
  return mountClothingSurfaces(kit.mounts.get(part.def.name),kit.weapon);
 }
 drawPose(part:Part){
  const kit=this.units.get(part.unit);
  if(!kit||!BOW_ARM_NAMES.includes(part.def.name as typeof BOW_ARM_NAMES[number]))return undefined;
  if(part.def.name.startsWith('left')?!kit.supportDraw:!kit.renderDrawArm)return undefined;
  return kit.mounts.get(part.def.name);
 }
 sync(lab:RagdollLab,state:BowmanCombat|null,alpha:number,reducedMotion=false){
  if(this.state!==state){this.state=state;this.root.clear();this.units.clear();this.loose.clear();this.chillMarks.clear();this.aura?.removeFromParent();if(this.aura)this.aura.count=0;this.lastFlightCount=0;for(const batch of this.flightBatches)batch.count=0;}
  if(!state)return;
  for(const [i,kit] of this.units)if(!state.units.has(i)){kit.root.removeFromParent();this.units.delete(i);}
  this.syncChill(lab,state,alpha,reducedMotion);
  for(const [i,bow] of state.units){
   let kit=this.units.get(i);if(!kit){kit=makeKit(lab.team(i)??'blue',bow.kit==='frost');this.units.set(i,kit);this.root.add(kit.root);}
   for(const [name,mesh] of kit.mounts){const part=bow.rig.get(name);if(!part)continue;
    mesh.position.copy(part.previous.p).lerp(part.current.p,alpha);
    interpolateRotation(mesh.quaternion,part.previous.q,part.current.q,alpha,rev);
   }
   kit.visibleDraw=kit.supportDraw=kit.renderDrawArm=false;
   kit.weapon.visible=bow.armed;if(!bow.armed){kit.supportTransition.clear();kit.drawTransition.clear();kit.turnTransition.clear();kit.stringRecovery.clear();continue;}
   const lhs=kit.mounts.get('left hand')!,rhs=kit.mounts.get('right hand')!;
   const now=lab.simulationTick-1+alpha,aiming=bow.draw>0,release=bowReleaseProgress(bow,now);

   // Never derive roll from the wrist or shortest-arc +Z alignment.
   // That alignment flips when firing back towards -Z. Use a world-up
   // shooting frame, a torso-relative carry, and blend continuously.
   const torso=kit.mounts.get('torso')!;
   const leftUpper=kit.mounts.get('left upper arm')!,leftForearm=kit.mounts.get('left forearm')!;
   if(bow.draw>.12||release!==null){
    const raw=this.supportGrip.copy(lhs.position);raw.y+=.055;
    const origin=bowFiringAnchor(raw,torso.position,torso.quaternion);
    if(origin!==raw){
     const upPart=bow.rig.get('left upper arm')!,loPart=bow.rig.get('left forearm')!;
     const arm=kit.supportArm;
     raw.set(origin.x,origin.y-.055,origin.z);
     if(fitBowSupportArm(arm,torso,raw,upPart.def.size.y,loPart.def.size.y+.094)){
      lhs.position.copy(arm.hand);lhs.quaternion.copy(arm.qHand);
      leftForearm.position.copy(arm.forearm);leftForearm.quaternion.copy(arm.qFore);
      leftUpper.position.copy(arm.upper);leftUpper.quaternion.copy(arm.qUpper);kit.supportDraw=true;
     }
    }
   }
   kit.supportDraw=kit.supportTransition.apply(now,torso,[leftUpper,leftForearm,lhs],kit.supportDraw);
   kit.weapon.position.set(0,.055,0).applyQuaternion(rev.copy(lhs.quaternion).invert());
   a.copy(forward).applyQuaternion(torso.quaternion);a.y=0;
   if(a.lengthSq()<.0001)a.set(0,0,1);a.normalize();
   carrySide.crossVectors(up,a);carryUp.copy(up).multiplyScalar(tiltUp.y).addScaledVector(carrySide,tiltUp.x);
   bowFrame(carryQ,a,carryUp);
   kit.weapon.quaternion.copy(carryQ);
   if(aiming||release!==null){
    bowFrame(aimQ,a.copy(aiming?bow.aim:bow.release!.aim),up);
    const ready=aiming?THREE.MathUtils.smoothstep(bow.draw,0,.32):1-(release??0)**2;
    kit.weapon.quaternion.slerp(aimQ,ready);
   }
   kit.turnTransition.apply(now,torso.quaternion,kit.weapon.quaternion);
   kit.weapon.quaternion.premultiply(rev.copy(lhs.quaternion).invert());
   // These aiming helpers already refresh the hand and bow ancestor
   // paths. The renderer updates all other gear on its normal pass.
   const notch=b.set(0,0,-BOW_REST_DEPTH);
   const l=kit.mounts.get('right forearm')!,u=kit.mounts.get('right upper arm')!;
   let fitted=false,heldDepth:number|null=null;
   if(aiming){
    const upPart=bow.rig.get('right upper arm')!,loPart=bow.rig.get('right forearm')!;
    const origin=kit.weapon.getWorldPosition(this.drawOrigin),axis=this.drawAxis.copy(forward).applyQuaternion(kit.weapon.getWorldQuaternion(this.drawWorld));
    const arm=kit.drawArm;
    const target=.19+.26*THREE.MathUtils.smoothstep(bow.draw,0,.95);
    if(fitBowPresentedDrawArm(arm,torso,origin,axis,target,loPart.def.size.y+.094,upPart.def.size.y)){
     // Synchronize the rendered forearm, hand and their clothing together.
     // The Rapier parts remain the authoritative collision / launch path.
     rhs.position.copy(arm.hand);rhs.quaternion.copy(arm.qHand);
     l.position.copy(arm.forearm);l.quaternion.copy(arm.qFore);
     u.position.copy(arm.upper);u.quaternion.copy(arm.qUpper);
     fitted=true;
    }
   }
   kit.renderDrawArm=kit.drawTransition.apply(now,torso,[u,l,rhs],fitted);
   if(fitted){
    const gap=rhs.position.distanceTo(kit.drawArm.hand);
    kit.visibleDraw=gap<.052;
    const fitDepth=kit.drawArm.depth;
    const handDepth=-kit.weapon.worldToLocal(this.drawOrigin.copy(rhs.position)).z-.034;
    heldDepth=kit.visibleDraw?fitDepth:THREE.MathUtils.clamp(handDepth,BOW_REST_DEPTH,Math.max(BOW_REST_DEPTH,fitDepth));
   }
   notch.z=-kit.stringRecovery.apply(now,heldDepth);
   for(let j=0;j<2;j++){a.set(...BOW_TIPS[j]);delta.subVectors(notch,a);const string=kit.strings[j];string.position.copy(a).lerp(notch,.5);string.scale.y=delta.length();string.quaternion.setFromUnitVectors(up,delta.normalize());}
   kit.arrow.visible=aiming&&kit.visibleDraw;
   if(kit.arrow.visible)kit.arrow.position.copy(notch).add(a.set(0,0,.91));
  }
  const looseIds=new Set(state.drops.loose.map(w=>w.id));
  for(const [id,{mesh}] of this.loose)if(!looseIds.has(id)){mesh.removeFromParent();this.loose.delete(id);}
  for(const {id,part} of state.drops.loose){
   let entry=this.loose.get(id);
   if(!entry){entry={mesh:makeLooseBowModel(),part};this.loose.set(id,entry);this.root.add(entry.mesh);}
   const {mesh}=entry;
   mesh.position.copy(part.previous.p).lerp(part.current.p,alpha);
   interpolateRotation(mesh.quaternion,part.previous.q,part.current.q,alpha,rev);
  }
  // The world arrows share equipment geometry and materials. Keep the
  // solved flight/lodged pose per arrow but submit three draws total.
  // Ordinary arrows are unlit wood and steel. Leave colored travel
  // effects for distinct elemental equipment, not every projectile.
  const count=state.arrows.length;
  if(count>MAX_BOW_ARROWS)throw Error('Arrow visual pool exceeds the physics cap');
  if(count===0)this.flight.removeFromParent();
  else if(this.flight.parent!==this.root)this.root.add(this.flight);
  const frames=this.flightFrames,tip=this.flightBatches[1];let changed=false,colorChanged=false;
  if(!tip.instanceColor&&state.arrows.some(arrow=>!!arrow.frost)){
   for(let i=0;i<MAX_BOW_ARROWS;i++)tip.setColorAt(i,plainTint);
   colorChanged=true;
  }
  let auraCount=0;
  for(let i=0;i<count;i++){
   const {point,direction,frost,stuck,age}=state.arrows[i],j=i*6,frostBit=frost?1:0;
   if(tip.instanceColor&&(i>=this.lastFlightCount||this.flightFrost[i]!==frostBit)){
    tip.setColorAt(i,frost?frostTint:plainTint);colorChanged=true;
   }
   this.flightFrost[i]=frostBit;
   if(frost&&!stuck){
    this.aura??=makeFrostFlight(MAX_BOW_ARROWS);
    this.flightPose.position.copy(point);
    this.flightPose.quaternion.setFromUnitVectors(forward,a.copy(direction));
    const spread=.92+(reducedMotion?0:Math.sin(age*20+i*.7)*.09);
    this.flightPose.scale.set(spread,spread,.48+Math.min(.52,age*7));
    this.flightPose.updateMatrix();
    this.aura.setMatrixAt(auraCount++,this.flightPose.matrix);
    this.flightPose.scale.setScalar(1);
   }
   if(i<this.lastFlightCount&&frames[j]===point.x&&frames[j+1]===point.y&&frames[j+2]===point.z&&
    frames[j+3]===direction.x&&frames[j+4]===direction.y&&frames[j+5]===direction.z)continue;
   frames[j]=point.x;frames[j+1]=point.y;frames[j+2]=point.z;
   frames[j+3]=direction.x;frames[j+4]=direction.y;frames[j+5]=direction.z;
   this.flightPose.position.copy(point);
   this.flightPose.quaternion.setFromUnitVectors(forward,a.copy(direction));
   this.flightPose.updateMatrix();
   for(const batch of this.flightBatches)batch.setMatrixAt(i,this.flightPose.matrix);
   changed=true;
  }
  if(this.aura){
   this.aura.count=auraCount;
   if(auraCount){
    if(this.aura.parent!==this.flight)this.flight.add(this.aura);
    markActiveInstances(this.aura.instanceMatrix,auraCount);
   }else this.aura.removeFromParent();
  }
  if(colorChanged&&tip.instanceColor)markActiveInstances(tip.instanceColor,count);
  this.lastFlightCount=count;
  for(const batch of this.flightBatches){
   batch.count=count;
   // Re-upload the active prefix if anything changed, retaining previous
   // pending ranges across no-op syncs. A regrown tail always gets written.
   if(changed)markActiveInstances(batch.instanceMatrix,count);
  }
 }
 private syncChill(lab:RagdollLab,state:BowmanCombat,alpha:number,reducedMotion:boolean){
  for(const [i,mark] of this.chillMarks)if(!state.chillLeft(i)){mark.removeFromParent();this.chillMarks.delete(i);}
  for(const i of state.frosted()){
   const status=state.frostStatus(i);if(!status)continue;
   let shell=this.chillMarks.get(i);
   if(!shell){shell=makeIceShell();this.chillMarks.set(i,shell);this.root.add(shell);}
   const {phase,from}=status,left=state.chillLeft(i);
   const elapsed=Math.max(0,lab.simulationTick+alpha-from);
   const smooth=(x:number)=>{const t=THREE.MathUtils.clamp(x,0,1);return t*t*(3-2*t);};
   const thaw=phase===4?THREE.MathUtils.clamp(elapsed/FROST_THAW_TICKS,0,1):0;
   for(let n=0;n<frostAnchors.length;n++){
    const [part,x,y,z,size]=frostAnchors[n];
    const bone=status.rig.get(part),cluster=shell.children[n*2],fragment=shell.children[n*2+1];
    if(!bone){cluster.visible=fragment.visible=false;continue;}
    const band=Math.floor(n/2)+1;
    const growth=phase===4?1-smooth(thaw*2.85):band>phase?0:band===phase?smooth((elapsed-(n%2)*2)/11):1;
    const expiry=phase<3?Math.min(1,left/12):1;
    cluster.visible=growth>.002;
    if(cluster.visible){
     interpolateRotation(cluster.quaternion,bone.previous.q,bone.current.q,alpha,rev);
     cluster.position.copy(bone.previous.p).lerp(bone.current.p,alpha).add(a.set(x,y,z).applyQuaternion(cluster.quaternion));
     cluster.scale.setScalar(size*growth*expiry*(phase===1?.71:phase===2?.89:1));
    }
    fragment.visible=phase===4&&thaw>.022&&!reducedMotion;
    if(fragment.visible){
     const sign=n%2?1:-1;
     fragment.position.copy(bone.previous.p).lerp(bone.current.p,alpha);
     fragment.position.add(a.set(x+sign*thaw*(.54+n*.044),y+.24*thaw-.39*thaw*thaw,z+(n-2.5)*.135*thaw));
     fragment.rotation.set(n+thaw*6,.4*n+thaw*4,sign*thaw*7);
     fragment.scale.setScalar((1-thaw)*1.23);
    }
   }
  }
 }
 pick(rays:THREE.Raycaster){
  let nearest:{pick:{part:Part;point:THREE.Vector3;label:string};distance:number}|null=null;
  for(const {mesh,part} of this.loose.values()){
   if(!part.body.isValid())continue;
   mesh.updateMatrixWorld(true);
   const hit=rays.intersectObject(mesh,true)[0]??looseBowGripPick(mesh,rays);
   if(hit&&(!nearest||hit.distance<nearest.distance))nearest={pick:{part,point:hit.point.clone(),label:'Loose Bow'},distance:hit.distance};
  }
  return nearest;
 }
}
