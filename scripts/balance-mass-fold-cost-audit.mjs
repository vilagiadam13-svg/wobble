import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {RagdollLab,add,mul,v} from '../src/ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {footmanArmor} from '../src/footman-armor.ts';

await RAPIER.init();
const l=new RagdollLab();
function reference(c){
 let mass=0,p=v(0,0,0),velocity=v(0,0,0);
 for(const part of c.members){const b=part.body,m=b.mass();mass+=m;p=add(p,mul(b.translation(),m));velocity=add(velocity,mul(b.linvel(),m));}
 const gear=c.lab.footmanWeapons.get(c.unit);
 if(gear)for(const item of [gear.sword,gear.shield])if(item.joint){const b=item.body,m=b.mass();mass+=m;p=add(p,mul(b.worldCom(),m));velocity=add(velocity,mul(b.linvel(),m));}
 return {mass,p:mul(p,1/mass),velocity:mul(velocity,1/mass)};
}
try{
 l.reset('standing',42,true,'grid');
 const cs=[],m=new BoxingMatch(l,true);
 for(let i=0;i<16;i++){
  const unit=l.addDummyAt(v((i%4-1.5)*3,0,((i>>2)-1.5)*3),i*.31,42+i,'red');
  assert.equal(unit,i);m.addFighter(unit);cs.push(new ActiveRagdollController(l,i));
  if(i%3===0){assert.ok(m.equipFootmanWeapons(i));assert.ok(footmanArmor(l).equip(i));}
 }
 const sample=fn=>{
  let checksum=0;const start=performance.now();
  for(let n=0;n<256;n++)for(const c of cs){
   const f=fn(c);checksum+=f.mass+f.velocity.x+f.velocity.y+f.velocity.z+f.p.x+f.p.y+f.p.z;
  }
  return {ms:performance.now()-start,checksum};
 };
 const loaded=c=>c.com();
 for(let i=0;i<7;i++){sample(reference);sample(loaded);}
 const baseline=[],candidate=[];
 for(let i=0;i<14;i++){
  for(let k=0;k<8;k++){for(const c of cs)c.step();l.step();}
  for(const c of cs)assert.deepEqual(loaded(c),reference(c));
  let a,b;if(i%2){b=sample(loaded);a=sample(reference);}else{a=sample(reference);b=sample(loaded);}
  assert.equal(a.checksum,b.checksum);
  baseline.push(a.ms);candidate.push(b.ms);
 }
 const median=x=>[...x].sort((a,b)=>a-b)[Math.floor(x.length/2)];
 console.log('BALANCE_MASS_FOLD',JSON.stringify({samples:baseline.length,foldsPerSample:256*cs.length,baselineMedianMs:median(baseline),candidateMedianMs:median(candidate),pairedCandidateFaster:baseline.filter((x,i)=>x>candidate[i]).length,repairs:l.integrityRepairs}));
}finally{l.dispose();}
