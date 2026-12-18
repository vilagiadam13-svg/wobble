import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {applyBladeRecoil} from '../src/blade-recoil.ts';
import {applyPunchReaction} from '../src/punch-reaction.ts';
await RAPIER.init();

function trial(sword,damage,zone='torso'){
 const l=new RagdollLab();
 try{
  l.reset('standing',42,true,'grid');const i=l.addDummyAt(v(0,0,0),0,59,'blue'),p=[...l.units[i].values()],hit=l.get(zone,i);
  const c=hit.body.worldCom(),point=v(c.x,c.y+.03,c.z+.13);
  const out=(sword?applyBladeRecoil:applyPunchReaction)(p,hit,point,v(1,0,0),4.3,damage);
  return {out,momentum:p.reduce((sum,o)=>sum+o.body.mass()*o.body.linvel().x,0),
   hip:l.get('pelvis',i).body.linvel().x,torso:l.get('torso',i).body.linvel().x,
   omega:hit.body.angvel(),repairs:l.integrityRepairs};
 }finally{l.dispose();}
}
test('real sword-contact recoil tilts the loaded posture without adding translation',()=>{
 const naked=trial(false,32),blade=trial(true,32),low=trial(true,32,'left shin'),small=trial(true,9);
 assert.ok(Math.abs(blade.momentum-naked.momentum)<.00015);
 assert.ok(blade.out.tip>5&&blade.torso-blade.hip>naked.torso-naked.hip+.62);
 assert.ok(low.out.tip<blade.out.tip*.40,'a lower contact should not tip the chest as much');
 assert.equal(small.out.tip,0);
 assert.equal(blade.repairs,0);
 assert.ok(Math.hypot(blade.omega.x,blade.omega.y,blade.omega.z)<4.51);
});
