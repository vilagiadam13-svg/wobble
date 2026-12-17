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
  this.scene=scene;this.getMesh=getMesh;this.changed=changed;this.debris=[];this.dents=new Map();this.detached=new Set();this.shot=null;this.last=null;this.tick=0;this.acc=0;this.prev=null;this.manual=false;this.sparks=[];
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
  const mesh=this.getMesh(id);
  if(!mesh||!mesh.visible||this.detached.has(id)||this.shot||this.debris.length>=MAX_DEBRIS||!Number.isFinite(speed)||speed<1||speed>18)return false;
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
  this.shot={id,mesh,target,plate,body,ball,visual,center,half,p,q,normal,dir,age:0,contactAge:0,impulse:0,contact:false,point:null,speed};
  this.last={id,status:'in flight',speed,impulse:0,damage:this.dents.get(id)?.damage??0};
  this.changed();return true;
 }
 hitPoint(s){
  let contact=null;this.world.contactPair(s.plate,s.ball,m=>{if(!contact&&m.numSolverContacts()>0&&typeof m.solverContactPoint==='function'){const p=m.solverContactPoint(0);if(finite(p))contact=V(p);}});if(contact){s.pointSource='solver manifold';return contact;}s.pointSource='bounded proxy projection';
  const p=V(s.body.translation()),q=s.q.clone().invert();
  const local=p.clone().sub(s.p).applyQuaternion(q);
  local.set(clamp(local.x,-s.half.x,s.half.x),clamp(local.y,-s.half.y,s.half.y),clamp(local.z,-s.half.z,s.half.z));
  return local.applyQuaternion(s.q).add(s.p);
 }
 applyDent(s,damage){
  const g=s.mesh.geometry,p=g.getAttribute('position'),hit=s.mesh.worldToLocal(s.point.clone()),n=s.normal.clone().applyQuaternion(s.mesh.getWorldQuaternion(new THREE.Quaternion()).invert());
  let state=this.dents.get(s.id);
  if(!state){state={original:new Float32Array(p.array),damage:0};this.dents.set(s.id,state);}
  state.damage=damage;
  const amount=Math.min(.024,.005+damage*.0035),radius=.19;
  // Bound deformation and derive from pristine coordinates; preserves all
  // coincident seam positions. This is a dent, not a random mesh explosion.
  for(let i=0;i<p.count;i++){
   const a=new THREE.Vector3().fromArray(state.original,i*3),d=a.distanceTo(hit),weight=Math.max(0,1-d/radius)**2;
   a.addScaledVector(n,-amount*weight);p.setXYZ(i,a.x,a.y,a.z);
  }p.needsUpdate=true;g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();
 }
 release(s,damage){
  const {hull,center,p,q}=this.geometryProxy(s.mesh);
  const m=s.mesh.clone();m.geometry=s.mesh.geometry.clone();m.material=s.mesh.material.clone();m.geometry.translate(-center.x,-center.y,-center.z);m.position.copy(p);m.quaternion.copy(q);this.scene.add(m);
  const mass=s.id.includes('plate')?1.7:s.id==='bucket-shell'?2.1:1.0;
  const b=this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x,p.y,p.z).setRotation(q).setLinearDamping(.12).setAngularDamping(.28).setCcdEnabled(true));
  this.world.createCollider(hull.setMass(mass).setFriction(.66).setRestitution(.27),b);
  // Fixed fixture absorbs most incident normal momentum. Transfer a bounded
  // glancing impulse at the actual contact point to the freed plate.
  const tangent=s.dir.clone().addScaledVector(s.normal,-s.dir.dot(s.normal)).normalize();
  const push=tangent.multiplyScalar(s.impulse*.45).addScaledVector(s.normal,s.impulse*.12).add(new THREE.Vector3(0,s.impulse*.05,0));
  if(push.length()>6.5)push.setLength(6.5);
  b.applyImpulseAtPoint(push,s.point,true);
  this.debris.push({id:s.id,body:b,mesh:m,initial:p.clone(),age:0,damage});
  this.detached.add(s.id);s.mesh.visible=false;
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
   for(let j=this.debris.length-1;j>=0;j--){const d=this.debris[j],p=d.body.translation(),q=d.body.rotation();d.age++;if(!finite(p)||p.y< -3||Math.abs(p.x)>8||Math.abs(p.z)>8){this.world.removeRigidBody(d.body);this.scene.remove(d.mesh);d.mesh.geometry.dispose();d.mesh.material.dispose();this.debris.splice(j,1);continue;}d.mesh.position.set(p.x,p.y,p.z);d.mesh.quaternion.set(q.x,q.y,q.z,q.w);}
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
 state(){let bodies=0,colliders=0;this.world.forEachRigidBody(()=>bodies++);this.world.forEachCollider(()=>colliders++);return {bodies,colliders,tick:this.tick,last:this.last,shot:!!this.shot,detached:[...this.detached],debris:this.debris.map(d=>({id:d.id,position:V(d.body.translation()).toArray(),velocity:V(d.body.linvel()).toArray(),rotation:[d.body.rotation().x,d.body.rotation().y,d.body.rotation().z,d.body.rotation().w],distance:V(d.body.translation()).distanceTo(d.initial),finite:finite(d.body.translation())&&finite(d.body.linvel())})),sparks:this.sparks.length};}
 reset(){
  if(this.shot){const s=this.shot;this.world.removeRigidBody(s.target);this.world.removeRigidBody(s.body);this.scene.remove(s.visual);s.visual.geometry.dispose();s.visual.material.dispose();this.shot=null;}
  for(const d of this.debris){this.world.removeRigidBody(d.body);this.scene.remove(d.mesh);d.mesh.geometry.dispose();d.mesh.material.dispose();}
  for(const s of this.sparks){this.scene.remove(s.m);s.m.geometry.dispose();s.m.material.dispose();}
  for(const [id,d] of this.dents){const m=this.getMesh(id);if(m){const p=m.geometry.getAttribute('position');p.array.set(d.original);p.needsUpdate=true;m.geometry.computeVertexNormals();m.geometry.computeBoundingBox();m.geometry.computeBoundingSphere();m.visible=true;}}
  this.debris=[];this.sparks=[];this.dents.clear();this.detached.clear();this.last=null;this.acc=0;this.prev=null;this.tick=0;this.changed();
 }
}
