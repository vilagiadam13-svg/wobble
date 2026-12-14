import RAPIER from '@dimforge/rapier3d-compat';import {FIXED_DT} from './clock.ts';import {v,snapshot,type V,type Q,type Pose} from './ragdoll.ts';
export const MAX_BODIES=500;export type Shape='box'|'ball';export type Preset='drop'|'stack'|'joint'|'stress'|'empty';
export type BodyView={body:RAPIER.RigidBody;shape:Shape;size:V;color:number;previous:Pose;current:Pose};
export type StaticView={p:V;size:V;q:Q;color:number};
const ident:Q={x:0,y:0,z:0,w:1},palette=[0xdd674c,0x4f89c8,0xe7ae54,0x56a28e,0x9b85be];
export function seededRandom(seed:number){let s=seed>>>0;return()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};}
export class PhysicsLab{
 world:RAPIER.World;bodies:BodyView[]=[];statics:StaticView[]=[];joints=0;fixedBodies=0;gravity=9.81;iterations=4;private random=seededRandom(42);
 constructor(){this.world=this.newWorld();}
 private newWorld(){const w=new RAPIER.World(v(0,-this.gravity,0));w.timestep=FIXED_DT;w.numSolverIterations=this.iterations;return w;}
 private fixed(p:V,size:V,color:number,q=ident){const b=this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(p.x,p.y,p.z).setRotation(q));this.world.createCollider(RAPIER.ColliderDesc.cuboid(size.x/2,size.y/2,size.z/2).setFriction(.75),b);this.statics.push({p,size,q,color});this.fixedBodies++;return b;}
 reset(preset:Preset){this.world.free();this.world=this.newWorld();this.bodies=[];this.statics=[];this.joints=this.fixedBodies=0;this.random=seededRandom(42);this.fixed(v(0,-.5,0),v(30,1,30),0x92ad87);for(const z of [-14.75,14.75])this.fixed(v(0,.3,z),v(30,.6,.5),0x738b74);for(const x of [-14.75,14.75])this.fixed(v(x,.3,0),v(.5,.6,29),0x738b74);
 if(preset==='drop'){for(let i=0;i<6;i++)this.addBody('box',v(-4+i*1.45,3+i*.55,-1),v(1,1,1),palette[i%5]);for(let i=0;i<4;i++)this.addBody('ball',v(-2+i*1.45,5+i*.5,3),v(1,1,1),palette[(i+2)%5]);const a=-Math.PI/7;this.fixed(v(-5,.93,4),v(5,.35,3),0xc7ab75,{x:0,y:0,z:Math.sin(a/2),w:Math.cos(a/2)});this.addBody('ball',v(-6.7,3,4),v(1,1,1),palette[1]);}
 else if(preset==='stack'){for(let l=0;l<9;l++)for(let i=0;i<3;i++)this.addBody('box',v((i-1)*1.04,.51+l*1.02,0),v(1,1,1),palette[l%5]);}
 else if(preset==='joint'){const a=this.fixed(v(0,8,0),v(1.2,.6,1.2),0x586776),b=this.addBody('box',v(0,6.6,0),v(.45,2,.45),palette[1])!,c=this.addBody('box',v(0,4.6,0),v(.45,2,.45),palette[0])!,d=this.addBody('ball',v(0,2.95,0),v(1.3,1.3,1.3),palette[2])!;this.connect(a,b.body,v(0,-.4,0),v(0,1,0));this.connect(b.body,c.body,v(0,-1,0),v(0,1,0));this.connect(c.body,d.body,v(0,-1,0),v(0,.65,0));d.body.applyImpulse(v(4,0,1),true);}
 else if(preset==='stress')this.spawn(150);}
 private connect(a:RAPIER.RigidBody,b:RAPIER.RigidBody,pa:V,pb:V){const j=this.world.createImpulseJoint(RAPIER.JointData.spherical(pa,pb),a,b,true);j.setContactsEnabled(false);this.joints++;}
 addBody(shape:Shape,p:V,size:V,color:number):BodyView|null{if(this.bodies.length>=MAX_BODIES)return null;const body=this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x,p.y,p.z).setLinearDamping(.05).setAngularDamping(.1));const c=shape==='box'?RAPIER.ColliderDesc.cuboid(size.x/2,size.y/2,size.z/2):RAPIER.ColliderDesc.ball(size.x/2);this.world.createCollider(c.setDensity(1).setFriction(.65).setRestitution(shape==='ball'?.45:.1),body);const pose=snapshot(body),r={body,shape,size,color,previous:pose,current:pose};this.bodies.push(r);return r;}
 spawn(count:number,shape?:Shape){const n=Math.max(0,Math.min(MAX_BODIES-this.bodies.length,Math.floor(count))),batch=this.bodies.length;for(let i=0;i<n;i++){const k=batch+i,c=k%12,r=Math.floor(k/12)%12,l=Math.floor(k/144);const b=this.addBody(shape??(i%2===0?'box':'ball'),v((c-5.5)*1.75+(this.random()-.5)*.2,4+l*2.2+this.random()*.4,(r-5.5)*1.75+(this.random()-.5)*.2),v(.9,.9,.9),palette[k%5]);b?.body.setAngvel(v(this.random()-.5,this.random()-.5,this.random()-.5),true);}return n;}
 setGravity(n:number){this.gravity=n;this.world.gravity=v(0,-n,0);this.wakeAll();}setIterations(n:number){this.iterations=n;this.world.numSolverIterations=n;this.wakeAll();}wakeAll(){for(const b of this.bodies)b.body.wakeUp();}
 step(){for(const b of this.bodies)b.previous=b.current;this.world.step();for(const b of this.bodies)b.current=snapshot(b.body);}
 collapseInterpolation(){for(const b of this.bodies)b.previous=b.current;}
 push(b:BodyView,d:V,p:V){const m=b.body.mass()*5;b.body.applyImpulseAtPoint(v(d.x*m,d.y*m,d.z*m),p,true);}
 dispose(){this.world.free();this.bodies=[];this.statics=[];}
}