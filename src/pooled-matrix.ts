import type {Object3D} from 'three';

// Three updates every object's world matrix before it walks the visible
// scene. Pooled, explicitly invisible weapon/eye/UI roots are not rendered,
// picked, or shadowed. Avoid descending those trees. Keep their attachment
// and order, and leave updateWorldMatrix (explicit world queries) untouched.
// Do not use this on arbitrary gameplay, collision, or animated roots.
type Update=Object3D['updateMatrixWorld'];
const guards=new WeakMap<Object3D,Update>();
export function setPooledMatrixGuard(root:Object3D,enabled=true){
 const original=guards.get(root);
 if(!enabled){if(original){root.updateMatrixWorld=original;guards.delete(root);}return;}
 if(original)return;
 const update=root.updateMatrixWorld;
 guards.set(root,update);
 root.updateMatrixWorld=function(force?:boolean){
  if(this.visible)update.call(this,force);
 };
}
