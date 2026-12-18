import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {cursorSurface,entry,evaluatePlacement,isFighter,yawRotation} from '../src/sandbox-catalog.ts';
await RAPIER.init();
function originalRay(lab,origin,direction,length){
 const n=Math.hypot(direction.x,direction.y,direction.z);
 const d=v(direction.x/n,direction.y/n,direction.z/n),ray=new RAPIER.Ray(origin,d);
 let best=length,hit=false;
 lab.world.forEachCollider(c=>{
  if(!c.isEnabled()||c.isSensor())return;
  const t=c.castRay(ray,best,true);if(t>=0&&t<=best){best=t;hit=true;}
 });
 return hit?v(origin.x+d.x*best,origin.y+d.y*best,origin.z+d.z*best):null;
}
test('Timber’s conservative placement prefilter preserves exact scene hits and overlap checks',()=>{
 const lab=new RagdollLab();
 try{
  lab.reset('standing',42,true,'timber');
  // Do not advance the solver: new props and bodies must already occlude.
  lab.spawnProp('block',v(0,2.4,-5.1),.7);
  lab.addDummyAt(v(4,0,-1),0,42,'blue');
  const centre=v(0,8,-5.1),down=v(0,-1,0);
  assert.ok(cursorSurface(lab,centre,down,25)?.y>2.65);
  let seed=26344,real=0,blockedCount=0;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(let n=0;n<280;n++){
   const origin=v((rand()-.5)*57,1.8+rand()*22,(rand()-.5)*54),dir=v((rand()-.5)*1.25,-rand()*1.7,(rand()-.5)*1.25),max=5+rand()*90;
   const hit=cursorSurface(lab,origin,dir,max);
   assert.deepEqual(hit,originalRay(lab,origin,dir,max));
   if(hit)real++;
  }
  assert.ok(real>70);
  for(let n=0;n<130;n++){
   const point=v((rand()-.5)*35,1.01+rand()*4,(rand()-.5)*35);
   const kind=n%2?'plain':'footman',e=entry(kind),yaw=rand()*Math.PI*2;
   const result=evaluatePlacement(lab,kind,point,yaw);
   const floor=lab.groundHeight(point.x,point.z),y=point.y+(point.y>floor+.08?.025:0);
   const center=v(point.x,y+e.size.y/2+.035,point.z),q=yawRotation(yaw);
   assert.ok(isFighter(kind));
   const shape=new RAPIER.Cuboid(Math.max(.02,e.size.x/2-.025),Math.max(.02,e.size.y/2-.035),Math.max(.02,e.size.z/2-.025));
   let blocked=false;
   lab.world.forEachCollider(c=>{if(c.isEnabled()&&!c.isSensor()&&c.handle!==lab.ground.handle&&c.intersectsShape(shape,center,q))blocked=true;});
   assert.deepEqual(result,blocked?{point:null,reason:'Blocked at cursor'}:{point:v(point.x,y,point.z),reason:null});
   if(blocked)blockedCount++;
  }
  assert.ok(blockedCount>0);
 }finally{lab.dispose();}
});

test('the drag floor prefilter preserves walkable-only distance even under roof cover',async()=>{
 const {TIMBER}=await import('../src/arena-layout.ts'),{timberDragSupportDistance}=await import('../src/sandbox-catalog.ts');
 const lab=new RagdollLab();
 try{
  lab.reset('standing',55,true,'timber');
  let seed=8234,known=0;
  const f=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(let i=0;i<230;i++){
   const o=v((f()-.5)*53,f()*18+.3,(f()-.5)*52),x=f()-.5,y=-f(),z=f()-.5,n=Math.hypot(x,y,z),d=v(x/n,y/n,z/n),range=70;
   const ray=new RAPIER.Ray(o,d);
   let expected=Infinity;
   const check=c=>{const t=c.castRay(ray,range,true);if(t>=0)expected=Math.min(t,expected);};
   check(lab.ground);
   for(const [j,c] of lab.staticColliders.entries())if(TIMBER.blocks[j].walkable)check(c);
   const actual=timberDragSupportDistance(lab,o,d,range);
   assert.equal(actual,expected);
   if(Number.isFinite(actual))known++;
  }
  assert.ok(known>40);
 }finally{lab.dispose();}
});
