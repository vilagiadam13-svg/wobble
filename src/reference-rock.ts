import * as THREE from 'three';
import type {ArenaDecoration} from './arena-layout.ts';
// Shared exact surface: the rendered blockout and ivy attachment rays use identical geometry.
export function unitRockGeometry(){
 const g=new THREE.DodecahedronGeometry(1,0);g.computeBoundingBox();const s=g.boundingBox!.getSize(new THREE.Vector3());g.scale(1/s.x,1/s.y,1/s.z);return g;
}
export function unitConeGeometry(width:number){return new THREE.ConeGeometry(.5,1,width>3?4:6);}
export function rockHullVertices(size:{x:number;y:number;z:number},shape:'rock'|'cone'='rock'){
 const g=shape==='cone'?unitConeGeometry(size.x):unitRockGeometry(),a=g.getAttribute('position'),out=new Float32Array(a.count*3);
 for(let i=0;i<a.count;i++){out[i*3]=a.getX(i)*size.x;out[i*3+1]=a.getY(i)*size.y;out[i*3+2]=a.getZ(i)*size.z;}
 g.dispose();return out;
}
export function rockIvy(rock:ArenaDecoration):ArenaDecoration[]{
 const g=unitRockGeometry(),m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));
 m.position.set(rock.p.x,rock.p.y,rock.p.z);m.scale.set(rock.size.x,rock.size.y,rock.size.z);m.quaternion.set(rock.q.x,rock.q.y,rock.q.z,rock.q.w);m.updateMatrixWorld(true);
 const ray=new THREE.Raycaster(),out:ArenaDecoration[]=[];
 for(let i=0;i<7;i++){
  const local=new THREE.Vector3(.08*Math.sin(i*1.7),.32-i*.085,1),origin=m.localToWorld(local),dir=new THREE.Vector3(0,0,-1).applyQuaternion(m.quaternion);
  ray.set(origin,dir);const hit=ray.intersectObject(m,false)[0];if(!hit)continue;
  const p=hit.point;out.push({shape:'rock',p:{x:p.x,y:p.y,z:p.z},size:{x:.27,y:.29,z:.18},q:rock.q,color:i%2?0x688b42:0x89a355});
 }
 g.dispose();m.material.dispose();return out;
}
