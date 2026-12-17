import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';

const DT=1/120,MAX_DEBRIS=10;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const V=p=>new THREE.Vector3(p.x,p.y,p.z);
const finite=p=>[p.x,p.y,p.z].every(Number.isFinite);

// Isolated armor feel experiment, not Wobble combat. The mounted piece uses
// one conservative convex proxy, so openings are NOT gameplay hit zones yet.
// The solver measures the actual projectile collision; only the struck
// logical plate is damaged, and detached plates become dynamic rigid bodies.
export class KnightBreakDemo{
 static async create(scene,getMesh,changed){await RAPIER.init();return new KnightBreakDemo(scene,getMesh,changed);}
 constructor(scene,getMesh,changed){
  this.scene=scene;this.getMesh=getMesh;this.changed=changed;this.debris=[];this.dents=new Map();this.detached=new Set();this.shot=null;this.last=null;this.tick=0;this.acc=0;this.prev=null;this.manual=false;this.sparks=[];this.headImpulse=0;
  this.world=new RAPIER.World({x:0,y:-9.81,z:0});this.world.timestep=DT;this.queue=new RAPIER.EventQueue(true);
  const floor=this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0,-.055,0));
  this.world.createCollider(RAPIER.ColliderDesc.cuboid(5,.05,5).setFriction(.72).setRestitution(.18),floor);
 }
 geometryProxy(mesh){
  mesh.geometry.computeBoundingBox();const b=mesh.geometry.boundingBox,center=b.getCenter(new THREE.Vector3()),half=b.getSize(new THREE.Vector3()).multiplyScalar(.5);
  // One bounded local convex hull per released logical armor part; fall back
  // to a cuboid only for degenerate hulls. No hollow-interior claim.
  const positions=mesh.geometry.getAttribute('position'),pts=new Float32Array(positions.count*3);
  for(let i=0;i<positions.count;i++){pts[i*3]=positions.getX(i)-center.x;pts[i*3+1]=positions.getY(i)-center.y;pts[i*3+2]=positions.getZ(i)-center.z;}
  const hull=RAPIER.ColliderDesc.convexHull(pts)||RAPIER.ColliderDesc.cuboid(Math.max(.009,half.x),Math.max(.009,half.y),Math.max(.009,half.z));
  const q=mesh.getWorldQuaternion(new THREE.Quaternion()),p=mesh.localToWorld(center.clone());
  return {hull,center,half,p,q};
 }
 direction(id){
  if(id==='backplate')return new THREE.Vector3(0,0,-1);
  if(id.includes('pauldron')||id.includes('bracer'))return new THREE.Vector3(id.startsWith('left')?-1:1,0,.4).normalize();
  if(id==='bucket-shell')return new THREE.Vector3(.13,.25,1).normalize();
  return new THREE.Vector3(0,0,1);
 }
 shoot(id,speed){
  const isHead=id==='exposed-head',mesh=this.getMesh(isHead?'body-head':id);
  if((isHead&&!this.detached.has('faceplate'))||!mesh||!mesh.visible||this.detached.has(id)||this.shot||this.debris.length>=MAX_DEBRIS||!Number.isFinite(speed)||speed<1||speed>18)return false;
  this.scene.updateMatrixWorld(true);
  const {hull,center,half,p,q}=this.geometryProxy(mesh),normal=this.direction(id),tangent=new THREE.Vector3(normal.z,0,-normal.x).normalize();
  // Oblique strike, so released plate has readable spin and lateral travel.
  const dir=normal.clone().multiplyScalar(-1).addScaledVector(tangent,.42).normalize(),radius=.078;
  const start=p.clone().addScaledVector(dir,-(.65+half.length()));
  const target=this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(p.x,p.y,p.z).setRotation(q));
  const plate=this.world.createCollider(hull.setFriction(.55).setRestitution(.12).setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(0),target);
  const body=this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(start.x,start.y,start.z).setLinvel(dir.x*speed,dir.y*speed,dir.z*speed).setGravityScale(0).setCcdEnabled(true));
  const ball=this.world.createCollider(RAPIER.ColliderDesc.ball(radius).setMass(.85).setRestitution(.15).setFriction(.42).setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(0),body);
  const visual=new THREE.Mesh(new THREE.IcosahedronGeometry(radius,1),new THREE.MeshStandardMaterial({color:0x493f3a,roughness:.65,metalness:.28,flatShading:true}));visual.position.copy(start);this.scene.add(visual);
  this.shot={id,isHead,mesh,target,plate,body,ball,visual,center,half,p,q,normal,dir,age:0,contactAge:0,impulse:0,contact:false,point:null,speed};
  this.last={id,status:'in flight',speed,impulse:0,damage:isHead?this.headImpulse:this.dents.get(id)?.damage??0};
  this.changed();return true;
 }
 hitPoint(s){
  let contact=null;this.world.contactPair(s.plate,s.ball,m=>{if(!contact&&m.numSolverContacts()>0&&typeof m.solverContactPoint==='function'){const p=m.solverContactPoint(0);if(finite(p))contact=V(p);}});if(contact){s.pointSource='solver manifold';return contact;}s.pointSource='bounded proxy projection';
  const p=V(s.body.translation()),q=s.q.clone().invert();
  const local=p.clone().sub(s.p).applyQuaternion(q);
  local.set(clamp(local.x,-s.half.x,s.half.x),clamp(local.y,-s.half.y,s.half.y),clamp(local.z,-s.half.z,s.half.z));
  return local.applyQuaternion(s.q).add(s.p);
 }
 // Paint and incise bounded surface-local wear, in addition to the actual
 // dent. All marks are stored on their owning mesh and travel with it.
 disposeVisual(root){root.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose();}});this.scene.remove(root);}
 removeScuffs(mesh){const old=mesh.getObjectByName('impact-scuffs');if(old){old.removeFromParent();old.geometry.dispose();old.material.dispose();}}
 makeScuffs(mesh,marks){
  this.removeScuffs(mesh);mesh.updateWorldMatrix(true,false);
  const pos=[],rgb=[],dark=new THREE.Color(0x282e31),bright=new THREE.Color(0xe4e5d7);
  const ray=new THREE.Raycaster(),worldQ=mesh.getWorldQuaternion(new THREE.Quaternion());
  const sample=(p,n)=>{
   const w=mesh.localToWorld(p.clone()),dir=n.clone().applyQuaternion(worldQ);
   ray.set(w.clone().addScaledVector(dir,.30),dir.clone().negate());ray.near=0;ray.far=.48;
   const hit=ray.intersectObject(mesh,false)[0];if(!hit)return null;
   const q=mesh.worldToLocal(hit.point.clone());if(q.distanceTo(p)>.16)return null;
   return q.addScaledVector(n,.0017);
  };
  const emit=(a,b,c,color)=>{for(const p of [a,b,c]){pos.push(p.x,p.y,p.z);rgb.push(color.r,color.g,color.b);}};
  for(const mark of marks){
   const n=mark.normal,u=new THREE.Vector3().crossVectors(new THREE.Vector3(0,1,0),n);
   if(u.lengthSq()<.001)u.crossVectors(new THREE.Vector3(1,0,0),n);u.normalize();
   const v=n.clone().cross(u).normalize(),along=u.clone().multiplyScalar(.86).addScaledVector(v,.51).normalize(),across=n.clone().cross(along).normalize();
   for(let j=0;j<4;j++){
    const length=.10+(j%2)*.037+Math.min(.035,mark.impulse*.003),width=.009+j%2*.003;
    const c=mark.point.clone().addScaledVector(across,(j-1.5)*.021).addScaledVector(along,(j-1.5)*.012);
    for(const [offset,w,color] of [[0,width,dark],[width*.65,.0035,bright]]){
     for(let k=0;k<6;k++){
      const a=c.clone().addScaledVector(along,length*(k/6-.5)).addScaledVector(across,offset);
      const b=c.clone().addScaledVector(along,length*((k+1)/6-.5)).addScaledVector(across,offset);
      const taper=t=>.28+.72*Math.sin(Math.PI*t),aw=w*taper(k/6),bw=w*taper((k+1)/6);
      const q=[sample(a.clone().addScaledVector(across,-aw/2),n),sample(b.clone().addScaledVector(across,-bw/2),n),sample(b.clone().addScaledVector(across,bw/2),n),sample(a.clone().addScaledVector(across,aw/2),n)];
      if(q.some(p=>!p)||q[0].distanceTo(q[1])>.048||q[2].distanceTo(q[3])>.048||q[0].distanceTo(q[3])>.035||q[1].distanceTo(q[2])>.035)continue;
      emit(q[0],q[1],q[2],color);emit(q[0],q[2],q[3],color);
     }
    }
   }
  }
  if(pos.length){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));g.computeVertexNormals();
   const m=new THREE.Mesh(g,new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.82,metalness:.1,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));m.name='impact-scuffs';mesh.add(m);
  }
  return pos.length/9;
 }
 applyDent(s,damage){
  const g=s.mesh.geometry,p=g.getAttribute('position'),colors=g.getAttribute('color'),hit=s.mesh.worldToLocal(s.point.clone()),n=s.normal.clone().applyQuaternion(s.mesh.getWorldQuaternion(new THREE.Quaternion()).invert()).normalize();
  let state=this.dents.get(s.id);
  if(!state){state={original:new Float32Array(p.array),originalColors:new Float32Array(colors.array),damage:0,marks:[]};this.dents.set(s.id,state);}
  state.damage=damage;
  state.marks.push({point:hit,normal:n,impulse:s.impulse});if(state.marks.length>3)state.marks.shift();
  let maxDent=0,maxDarkening=0;
  for(let i=0;i<p.count;i++){
   const a=new THREE.Vector3().fromArray(state.original,i*3),delta=new THREE.Vector3();let darkening=0;
   for(const mark of state.marks){const d=a.distanceTo(mark.point),weight=Math.max(0,1-d/.25)**2;
    delta.addScaledVector(mark.normal,-Math.min(.032,.009+mark.impulse*.003)*weight);
    darkening=Math.max(darkening,Math.min(.58,.30+mark.impulse*.025)*Math.max(0,1-d/.25));}
   if(delta.length()>.040)delta.setLength(.040);maxDent=Math.max(maxDent,delta.length());maxDarkening=Math.max(maxDarkening,darkening);
   a.add(delta);p.setXYZ(i,a.x,a.y,a.z);
   colors.setXYZ(i,state.originalColors[i*3]*(1-darkening),state.originalColors[i*3+1]*(1-darkening),state.originalColors[i*3+2]*(1-darkening));
  }p.needsUpdate=colors.needsUpdate=true;g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();
  state.maxDent=maxDent;state.maxDarkening=maxDarkening;state.scratchTriangles=this.makeScuffs(s.mesh,state.marks);
 }
 release(s,damage){
  // Visor belongs to the helmet. It can fail alone, but an attached visor
  // must leave with the shell, on a single compound dynamic rigid body.
  const members=[s.id],visor=this.getMesh('faceplate');
  if(s.id==='bucket-shell'&&!this.detached.has('faceplate')&&visor?.visible)members.push('faceplate');
  const primary=this.geometryProxy(s.mesh),{p,q}=primary,inv=q.clone().invert();
  const group=new THREE.Group();group.position.copy(p);group.quaternion.copy(q);this.scene.add(group);
  const b=this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x,p.y,p.z).setRotation(q).setLinearDamping(.12).setAngularDamping(.28).setCcdEnabled(true));
  let totalMass=0;
  for(const id of members){
   const source=this.getMesh(id),proxy=id===s.id?primary:this.geometryProxy(source);
   const clone=source.clone(true);clone.traverse(o=>{if(o.isMesh){o.geometry=o.geometry.clone();o.material=o.material.clone();}});
   clone.position.copy(source.getWorldPosition(new THREE.Vector3()).sub(p).applyQuaternion(inv));clone.quaternion.copy(inv).multiply(source.getWorldQuaternion(new THREE.Quaternion()));group.add(clone);
   const offset=proxy.p.clone().sub(p).applyQuaternion(inv),rotation=inv.clone().multiply(proxy.q);
   const mass=id==='faceplate'?1.1:id.includes('plate')?1.7:id==='bucket-shell'?2.1:1;totalMass+=mass;
   this.world.createCollider(proxy.hull.setTranslation(offset.x,offset.y,offset.z).setRotation(rotation).setMass(mass).setFriction(.66).setRestitution(.27),b);
   this.detached.add(id);source.visible=false;
  }
  const tangent=s.dir.clone().addScaledVector(s.normal,-s.dir.dot(s.normal)).normalize();
  const push=tangent.multiplyScalar(s.impulse*.45).addScaledVector(s.normal,s.impulse*.12).add(new THREE.Vector3(0,s.impulse*.05,0));
  // A light visor must not shoot off the workshop floor like a projectile.
  // Preserve directional momentum but cap the initial translation speed of
  // each released assembly; the test stand absorbs the remaining impulse.
  const maxImpulse=Math.min(6.5,totalMass*3.6);if(push.length()>maxImpulse)push.setLength(maxImpulse);
  b.applyImpulseAtPoint(push,s.point,true);const angular=V(b.angvel());if(angular.length()>15){angular.setLength(15);b.setAngvel(angular,true);}
  this.debris.push({id:s.id,members,body:b,mesh:group,initial:p.clone(),initialSpeed:V(b.linvel()).length(),age:0,damage});
 }
 emit(point,normal,impulse){
  // Short bounded cosmetic sparks only; the heavy plate itself is simulated.
  const tangent=new THREE.Vector3(normal.z,0,-normal.x).normalize(),count=6,positions=new Float32Array(count*3);
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(positions,3));
  const m=new THREE.Points(g,new THREE.PointsMaterial({color:0xf7cb7a,size:.035,sizeAttenuation:true,transparent:true}));this.scene.add(m);
  const particles=Array.from({length:count},(_,i)=>({p:point.clone(),v:normal.clone().multiplyScalar(.8+impulse*.05).addScaledVector(tangent,(i-2.5)*.55).add(new THREE.Vector3(0,.6+i*.13,0))}));
  this.sparks.push({m,particles,age:0});
 }
 finish(s){
  this.world.removeRigidBody(s.target);this.world.removeRigidBody(s.body);this.scene.remove(s.visual);s.visual.geometry.dispose();s.visual.material.dispose();this.shot=null;
  if(!s.contact){this.last={id:s.id,status:'miss',speed:s.speed,impulse:0,damage:this.dents.get(s.id)?.damage??0};this.changed();return;}
  if(s.isHead){this.headImpulse+=s.impulse;this.last={id:s.id,status:'exposed head hit',speed:s.speed,impulse:s.impulse,damage:this.headImpulse,point:s.point.toArray(),pointSource:s.pointSource,tick:this.tick};this.changed();return;}
  const damage=(this.dents.get(s.id)?.damage??0)+s.impulse;
  this.applyDent(s,damage);this.emit(s.point,s.normal,s.impulse);
  const broken=damage>=7.0;
  if(broken)this.release(s,damage);
  this.last={id:s.id,status:broken?'detached':'dented',speed:s.speed,impulse:s.impulse,damage,point:s.point.toArray(),pointSource:s.pointSource,tick:this.tick};
  this.changed();
 }
 step(n=1){
  for(let i=0;i<n;i++){
   this.world.step(this.queue);this.tick++;
   const s=this.shot;
   if(s){
    this.queue.drainContactForceEvents(e=>{const a=e.collider1(),b=e.collider2();if(!((a===s.plate.handle&&b===s.ball.handle)||(b===s.plate.handle&&a===s.ball.handle)))return;
     const j=e.totalForceMagnitude()*DT;if(!Number.isFinite(j)||j<=0)return;
     s.impulse+=j;if(!s.contact){s.contact=true;s.point=this.hitPoint(s);}
    });
    s.age++;s.visual.position.copy(V(s.body.translation()));if(s.contact)s.contactAge++;
    if(s.contactAge>=5||s.age>=180)this.finish(s);
   }else this.queue.drainContactForceEvents(()=>{});
   for(let j=this.debris.length-1;j>=0;j--){const d=this.debris[j],p=d.body.translation(),q=d.body.rotation();d.age++;if(!finite(p)||p.y< -3||Math.abs(p.x)>8||Math.abs(p.z)>8){this.world.removeRigidBody(d.body);this.disposeVisual(d.mesh);this.debris.splice(j,1);continue;}d.mesh.position.set(p.x,p.y,p.z);d.mesh.quaternion.set(q.x,q.y,q.z,q.w);}
   for(let j=this.sparks.length-1;j>=0;j--){const s=this.sparks[j];s.age+=DT;
    if(s.age>.24){this.scene.remove(s.m);s.m.geometry.dispose();s.m.material.dispose();this.sparks.splice(j,1);continue;}
    const p=s.m.geometry.getAttribute('position');s.particles.forEach((v,k)=>{v.v.y-=4*DT;v.p.addScaledVector(v.v,DT);p.setXYZ(k,v.p.x,v.p.y,v.p.z);});p.needsUpdate=true;s.m.material.opacity=1-s.age/.24;
   }
  }
 }
 advance(now){
  if(this.manual){this.prev=now;return false;}
  const dt=this.prev===null?0:Math.min(.067,(now-this.prev)/1000);this.prev=now;
  if(!this.shot&&!this.debris.length&&!this.sparks.length){this.acc=0;return false;}
  this.acc+=dt;let n=0;while(this.acc>=DT&&n<8){this.step();this.acc-=DT;n++;}return true;
 }
 state(){let bodies=0,colliders=0;this.world.forEachRigidBody(()=>bodies++);this.world.forEachCollider(()=>colliders++);return {bodies,colliders,tick:this.tick,last:this.last,headImpulse:this.headImpulse,wear:[...this.dents].map(([id,d])=>({id,damage:d.damage,maxDent:d.maxDent,maxDarkening:d.maxDarkening,scratchTriangles:d.scratchTriangles})),shot:!!this.shot,detached:[...this.detached],debris:this.debris.map(d=>({id:d.id,members:d.members.slice(),initialSpeed:d.initialSpeed,position:V(d.body.translation()).toArray(),velocity:V(d.body.linvel()).toArray(),rotation:[d.body.rotation().x,d.body.rotation().y,d.body.rotation().z,d.body.rotation().w],distance:V(d.body.translation()).distanceTo(d.initial),finite:finite(d.body.translation())&&finite(d.body.linvel())})),sparks:this.sparks.length};}
 reset(){
  if(this.shot){const s=this.shot;this.world.removeRigidBody(s.target);this.world.removeRigidBody(s.body);this.scene.remove(s.visual);s.visual.geometry.dispose();s.visual.material.dispose();this.shot=null;}
  for(const d of this.debris){this.world.removeRigidBody(d.body);this.disposeVisual(d.mesh);}
  for(const s of this.sparks){this.scene.remove(s.m);s.m.geometry.dispose();s.m.material.dispose();}
  for(const [id,d] of this.dents){const m=this.getMesh(id);if(m){const p=m.geometry.getAttribute('position');p.array.set(d.original);p.needsUpdate=true;const c=m.geometry.getAttribute('color');c.array.set(d.originalColors);c.needsUpdate=true;this.removeScuffs(m);m.geometry.computeVertexNormals();m.geometry.computeBoundingBox();m.geometry.computeBoundingSphere();m.visible=true;}}
  this.debris=[];this.sparks=[];this.dents.clear();this.detached.clear();this.headImpulse=0;this.last=null;this.acc=0;this.prev=null;this.tick=0;this.changed();
 }
}
