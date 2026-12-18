import {powderGhost} from './powder-visual.ts';
import {makeBowmanGhost} from './bowman-visual.ts';
import * as THREE from 'three';
import {parts,type V} from './ragdoll.ts';
import {entry,isFighter,isProp,type CatalogKind} from './sandbox-catalog.ts';
import {makeArenaProp} from './arena-prop-models.ts';
import {makeThunderBat} from './thunder-bat-model.ts';
import {makeSpringFist} from './spring-fist-model.ts';
import {makeFootmanGhost} from './footman-visual.ts';
export class SandboxPreview{
 readonly root=new THREE.Group();
 private readonly fill=new THREE.MeshBasicMaterial({color:0x68d49b,transparent:true,opacity:.27,depthWrite:false,side:THREE.DoubleSide});
 private readonly ring=new THREE.Mesh(new THREE.RingGeometry(.94,1,48),new THREE.MeshBasicMaterial({color:0x26784b,transparent:true,opacity:.95,side:THREE.DoubleSide,depthWrite:false}));
 private readonly arrow=new THREE.Mesh(new THREE.ConeGeometry(.12,.30,3),new THREE.MeshBasicMaterial({color:0x26784b,depthWrite:false}));
 private readonly models=new Map<CatalogKind,THREE.Group>();
 constructor(){this.ring.rotation.x=-Math.PI/2;this.ring.position.y=.025;this.arrow.rotation.x=Math.PI/2;this.arrow.position.y=.04;this.root.add(this.ring,this.arrow);this.root.visible=false;}
 private model(kind:CatalogKind){
  const existing=this.models.get(kind);if(existing)return existing;
  const g=new THREE.Group(),e=entry(kind);
  if(isFighter(kind)){
   if(kind==='bowman'||kind==='frost-bowman')g.add(makeBowmanGhost(kind==='frost-bowman'));
   else if(kind==='powder')g.add(powderGhost());
   else for(const p of parts){
    const s=p.size,geo=p.form==='ball'?new THREE.SphereGeometry(s.x/2,12,8):p.form==='capsule'?new THREE.CapsuleGeometry(s.x/2,s.y-s.x,4,8):new THREE.BoxGeometry(s.x,s.y,s.z);
    const mesh=new THREE.Mesh(geo,this.fill);mesh.position.set(p.at.x,p.at.y+.01,p.at.z);g.add(mesh);
   }
   if(kind==='thunder'){const b=makeThunderBat().group;b.rotation.x=3*Math.PI/4;b.position.set(.39,.89,0);g.add(b);}
   if(kind==='fist'){const f=makeSpringFist();f.housing.position.set(.39,.89,0);f.glove.position.set(.39,.89,.33);g.add(f.housing,f.glove);}
   if(kind==='footman'){const knight=makeFootmanGhost();knight.position.y=.01;g.add(knight);}
  }else if(isProp(kind)){const m=makeArenaProp(kind);m.scale.copy(e.size);m.position.y=e.height;g.add(m);}
  else if(kind==='loose-bat'){const b=makeThunderBat().group;b.rotation.x=Math.PI/2;b.position.set(0,e.height,e.offset);g.add(b);}
  else{const f=makeSpringFist();f.housing.position.set(0,e.height,e.offset);f.glove.position.set(0,e.height,e.offset+.33);g.add(f.housing,f.glove);}
  g.traverse(o=>{if(o instanceof THREE.Mesh){o.material=this.fill;o.castShadow=false;o.receiveShadow=false;}});
  g.visible=false;this.root.add(g);this.models.set(kind,g);return g;
 }
 show(kind:CatalogKind|null,point:V|null,yaw:number,valid:boolean){
  this.root.visible=!!kind&&!!point;if(!kind||!point)return;
  const model=this.model(kind);for(const g of this.models.values())g.visible=g===model;
  const radius=entry(kind).radius;
  this.root.position.set(point.x,point.y,point.z);this.root.rotation.y=yaw;
  this.ring.scale.setScalar(radius);this.arrow.position.z=radius+.08;
  const color=valid?0x26784b:0xc43e35;this.ring.material.color.setHex(color);this.arrow.material.color.setHex(color);this.fill.color.setHex(valid?0x68d49b:0xe75e52);
 }
}
