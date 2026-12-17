import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v,add,rotate} from '../src/ragdoll.ts';
import {ARMOR_IDS,ARMOR_SPECS,footmanArmor} from '../src/footman-armor.ts';
await RAPIER.init();
// Frozen v0.9.31 thresholds: change only the failure threshold in the
// control fixture. All wear and breaks come from actual Rapier contacts.
const previous={'bucket-shell':22,faceplate:11,breastplate:28,backplate:24,'left-pauldron':13,'right-pauldron':13,'left-bracer':10,'right-bracer':10,'left-tasset':11,'right-tasset':11};
const previousMass={'bucket-shell':1.10,faceplate:.55,breastplate:1.35,backplate:1.10,'left-pauldron':.35,'right-pauldron':.35,'left-bracer':.24,'right-bracer':.24,'left-tasset':.30,'right-tasset':.30};
const cases=[
 ['faceplate',v(0,-.12,.36),v(0,0,1)],
 ['breastplate',v(0,.01,.285),v(0,0,1)],
 ['backplate',v(0,.01,-.247),v(0,0,-1)]
];
const advance=(l,n)=>{for(let i=0;i<n;i++)l.step();};
function impact(l,armor,p,at,axis,speed,mass=.85){
 const part=p.part,q=part.body.rotation(),origin=add(part.body.translation(),rotate(v(at.x*p.scale.x,at.y*p.scale.y,at.z*p.scale.z),q)),normal=rotate(axis,q),start=add(origin,v(normal.x*.65,normal.y*.65,normal.z*.65));
 const b=l.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(start.x,start.y,start.z).setLinvel(-normal.x*speed,-normal.y*speed,-normal.z*speed).setCcdEnabled(true).setGravityScale(0));
 const col=l.world.createCollider(RAPIER.ColliderDesc.ball(.045).setMass(mass).setRestitution(.12),b);
 let hits=[],flesh=0;
 for(let i=0;i<100;i++){
  armor.capture();l.step();armor.resolve();
  hits=armor.contacts.filter(h=>h.source.handle===col.handle).map(h=>({id:h.id,impulse:h.impulse,speed:h.speed,broken:h.broken}));
  l.world.contactPair(part.collider,col,man=>{for(let j=0;j<man.numContacts();j++)flesh+=Math.max(0,man.contactImpulse(j));});
  if(hits.length||flesh>0)break;
 }
 l.world.removeRigidBody(b);advance(l,10);
 return {hits,flesh};
}
function run(id,at,axis,control){
 const l=new RagdollLab();try{
  l.reset('standing',42,false,'grid');l.setGravity(0);const a=footmanArmor(l);
  for(const p of l.parts)p.body.setBodyType(RAPIER.RigidBodyType.Fixed,true);
  assert.ok(a.equip(0));const p=a.pieces(0).find(x=>x.id===id);
  if(control)for(const piece of a.pieces(0))piece.strength=previous[piece.id];
  const wear=[],impulses=[];
  for(let n=0;n<32&&p.attached;n++){
   const h=impact(l,a,p,at,axis,5.5);
   const contact=h.hits.find(x=>x.id===id);
   assert.ok(contact&&contact.impulse>=.8&&contact.speed>=1.15,'qualifying actual contact: '+JSON.stringify(h));
   assert.equal(h.flesh,0,'intact plate covers the tested zone');
   assert.ok(p.damage>(wear.at(-1)??0));
   wear.push(p.damage);impulses.push(contact.impulse);
  }
  assert.equal(p.attached,false,'eventual break on repeated genuine hits');
  const debris=a.debris.find(d=>d.members.includes(p));
  assert.ok(debris&&debris.body.isDynamic()&&debris.colliders.length>0);
  assert.ok(p.marks.length>0&&p.marks.length<=3);
  // Only after a real detachment, remove the detached debris from the path.
  debris.body.setTranslation(v(6,5,6),true);
  const exposed=impact(l,a,p,at,axis,8);
  assert.ok(exposed.flesh>0,'actual exposed-body contact after break');
  assert.equal(exposed.hits.length,0);
  return {hits:wear.length,wear,impulses,exposed:exposed.flesh};
 }finally{l.dispose();}
}
test('royal plate thresholds increase without mass or coverage changes',()=>{
 for(const id of ARMOR_IDS){
  assert.equal(ARMOR_SPECS[id].strength,Math.round(previous[id]*1.8));
  assert.equal(ARMOR_SPECS[id].mass,previousMass[id]);
 }
});
for(const [id,at,axis] of cases)test('real repeated medium impacts: stronger '+id+' still breaks and exposes body',()=>{
 const old=run(id,at,axis,true),next=run(id,at,axis,false);
 assert.ok(next.hits>old.hits,'greater resistance to repeated actual impacts');
 for(let i=0;i<old.hits-1;i++){
  assert.ok(Math.abs(old.wear[i]-next.wear[i])<1e-6,'wear rate unchanged before baseline break');
  assert.ok(Math.abs(old.impulses[i]-next.impulses[i])<1e-6,'same actual solver contacts before baseline break');
 }
 console.log('KNIGHT_DURABILITY',JSON.stringify({id,old,next,ratio:next.hits/old.hits}));
});
