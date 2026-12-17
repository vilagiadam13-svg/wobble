import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v,add,sub,rotate} from '../src/ragdoll.ts';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {footmanArmor} from '../src/footman-armor.ts';
await RAPIER.init();
const norm=p=>Math.hypot(p.x,p.y,p.z),dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
const median=a=>a.slice().sort((x,y)=>x-y)[Math.floor(a.length/2)]??0;
function sample(arena,seed,knight){
 const l=new RagdollLab();try{
  l.reset('standing',seed,true,arena);const x=0,z=-7,unit=l.addDummyAt(v(x,l.groundHeight(x,z),z),0,seed),m=new BoxingMatch(l,true),c=new ActiveRagdollController(l,unit);
  const w=knight?m.equipFootmanWeapons(unit):null;if(w)assert.ok(footmanArmor(l).equip(unit));
  const mass=[...l.units[unit].values()].reduce((s,p)=>s+p.body.mass(),0)+(w?w.sword.body.mass()+w.shield.body.mass():0);
  const origin=l.get('pelvis',unit).body.translation(),torso=l.get('torso',unit),goal=v(x,0,z+5),idle=[],walk=[],shieldUp=[],shieldNormal=[],backLean=[];
  let progress=0,firstReach=null,falls=0,wasDown=false,peakGrip=0,peakGap=0,trace=[];
  for(let k=0;k<720;k++){
   const moving=k>=120&&k<660,turn=k>=660,target=turn?v(x+4,1.6,z+5):v(x,1.6,z+5);
   c.step({idle:false,goal:moving?goal:null,combatTarget:target,brawlPose:'ready'});
   if(w)w.drive(target,1);
   l.step();
   const p=l.get('pelvis',unit).body.translation(),q=torso.body.rotation(),up=rotate(v(0,1,0),q),down=c.state!=='balancing';
   if(down&&!wasDown)falls++;wasDown=down;peakGap=Math.max(peakGap,l.currentGap);
   if(k>=60&&k<120)idle.push(c.tiltDegrees);
   if(moving){walk.push(c.tiltDegrees);progress=Math.max(progress,p.z-origin.z);if(progress>=4&&firstReach===null)firstReach=k-120;backLean.push(up.z);}
   if(w){for(const item of [w.sword,w.shield])peakGrip=Math.max(peakGrip,norm(sub(item.body.translation(),item.hand.body.translation())));if(k>=60&&k<120){const sq=w.shield.body.rotation();shieldUp.push(rotate(v(0,1,0),sq).y);shieldNormal.push(dot(rotate(v(0,0,1),sq),v(0,0,1)));}}
   if(k%120===119)trace.push({tick:k+1,p,tilt:c.tiltDegrees,up,state:c.state,shield:w?{up:rotate(v(0,1,0),w.shield.body.rotation()),normal:rotate(v(0,0,1),w.shield.body.rotation())}:null});
  }
  return {arena,seed,knight,mass,idleTilt:median(idle),walkTilt:median(walk),shieldUp:median(shieldUp),shieldNormal:median(shieldNormal),backLean:median(backLean),progress,firstReach,falls,peakGrip,peakGap,repairs:l.integrityRepairs,trace};
 }finally{l.dispose();}
}
for(const arena of ['grid','timber'])for(const seed of [42,167])test('Knight real loaded locomotion and guard '+arena+' '+seed,()=>{
 const plain=sample(arena,seed,false),knight=sample(arena,seed,true);
 console.log('KNIGHT_GAIT',JSON.stringify({plain,knight}));
 assert.ok(knight.mass>plain.mass);assert.equal(knight.repairs,0);assert.ok(knight.peakGrip<.12);
 assert.ok(knight.progress>=plain.progress*.70,'loaded gait must cover at least 70% of ordinary progress');
 assert.ok(knight.idleTilt<15,'proud upright guard');
 assert.ok(knight.shieldUp>.85&&knight.shieldNormal>.75,'actual shield upright and forward');
});
