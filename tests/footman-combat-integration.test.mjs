import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v,add,sub,rotate} from '../src/ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {footmanArmor} from '../src/footman-armor.ts';
import {MouseGrab,localToWorld} from '../src/grab.ts';
await RAPIER.init();
const norm=p=>Math.hypot(p.x,p.y,p.z);
test('real plate contacts and breaking do not score HP through intact armor, exposed actual head does',()=>{
 const l=new RagdollLab();try{
  l.reset('standing',42,true,'grid');l.setGravity(0);const a=l.addDummyAt(v(-6,0,0),0,42,'red'),b=l.addDummyAt(v(0,0,0),0,42,'blue'),m=new BoxingMatch(l,true),w=m.equipFootmanWeapons(a),armor=footmanArmor(l);
  assert.ok(w&&armor.equip(b));w.drop();for(const p of l.units[b].values())p.body.setBodyType(RAPIER.RigidBodyType.Fixed,true);
  const visor=armor.pieces(b).find(p=>p.id==='faceplate'),head=l.get('head',b),q=head.body.rotation(),origin=add(head.body.translation(),rotate(v(0,-.12*visor.scale.y,.36*visor.scale.z),q)),normal=rotate(v(0,0,1),q);
  function shoot(speed){
   // A registered ordinary dynamic object, so the complete production
   // physical-contact damage path sees both plate and exposed flesh.
   const p=l.spawnCustomProp('Armor test projectile','ball',v(.09,.09,.09),2,0xffffff,add(origin,v(normal.x*.65,normal.y*.65,normal.z*.65)),{x:0,y:0,z:0,w:1});assert.ok(p);
   p.body.setLinvel(v(-normal.x*speed,-normal.y*speed,-normal.z*speed),true);
   let plate=[],flesh=0;
   for(let i=0;i<60;i++){
    m.manualStep();m.capturePhysics();l.step();
    plate=armor.contacts.filter(h=>h.source.handle===p.collider.handle).map(h=>({id:h.id,impulse:h.impulse,speed:h.speed,broken:h.broken}));
    l.world.contactPair(head.collider,p.collider,man=>{for(let k=0;k<man.numContacts();k++)flesh+=Math.max(0,man.contactImpulse(k));});
    m.afterStep();if(plate.length||flesh>0)break;
   }
   l.removeProp(p);for(let i=0;i<15;i++){m.manualStep();m.capturePhysics();l.step();m.afterStep();}
   return {plate,flesh,health:m.health[b]};
  }
  const hit=shoot(20);console.log('FOOTMAN_ARMOR_ROUTING',JSON.stringify(hit));
  assert.ok(hit.plate.some(h=>h.id==='faceplate'&&h.broken));assert.equal(hit.flesh,0);assert.equal(hit.health,100);assert.equal(visor.attached,false);
  for(const d of armor.debris)d.body.setTranslation(v(6,5,6),true);
  const exposed=shoot(12);console.log('FOOTMAN_EXPOSED_ROUTING',JSON.stringify(exposed));
  assert.ok(exposed.flesh>0&&exposed.health<100);assert.equal(exposed.plate.length,0);
 }finally{l.dispose();}
});
for(const [seedA,seedB,offset] of [[42,167,0],[167,42,0],[42,167,12],[167,42,12]])test('equipped and armored Footmen use actual combat solver without self-wear during carry: '+seedA+'/'+seedB+' slots '+offset+'/'+(offset+1),()=>{
 const l=new RagdollLab();try{
  l.reset('standing',42,true,'grid');
  for(let k=0;k<offset;k++)assert.equal(l.addDummyAt(v(-9+3*(k%6),0,-9+3*Math.floor(k/6))),k);
  const a=l.addDummyAt(v(0,0,-2.5),0,seedA,'red'),b=l.addDummyAt(v(0,0,2.5),Math.PI,seedB,'blue');
  assert.equal(a,offset);assert.equal(b,offset+1);
  for(let k=0;k<offset;k++)assert.ok(l.removeDummy(k));
  const armor=footmanArmor(l),m=new BoxingMatch(l,true);
  const ws=[m.equipFootmanWeapons(a),m.equipFootmanWeapons(b)];for(const i of [a,b])assert.ok(armor.equip(i));
  const cs=[new ActiveRagdollController(l,a),new ActiveRagdollController(l,b)],indexed=[];indexed[a]=cs[0];indexed[b]=cs[1];let ownerImpulses=0,wear=0,strikes=0,peakGap=0,peakGrip=0,firstContact=null;const trace=[],pairs=new Map(),gripLoads=[];
  for(let i=0;i<1200;i++){
   for(const c of cs)c.step({enabled:m.alive(c.unit),strength:m.power(c.unit),goal:m.goal(c.unit),combatTarget:m.target(c.unit),brawlPose:m.stance(c.unit),defensiveLean:m.lean(c.unit)});
   m.beforeStep(indexed);strikes+=m.fighters.filter(f=>f.action==='strike').length;m.capturePhysics();l.step();
   for(const w of ws)for(const item of [w.sword,w.shield]){
    if(item.joint){
     const gap=norm(sub(item.body.translation(),item.hand.body.translation()));
     if(gap>Math.max(.065,peakGrip+.015)){
      const loads=[];for(const col of item.colliders)l.world.contactPairsWith(col,other=>{
       let impulse=0;l.world.contactPair(col,other,man=>{for(let k=0;k<man.numContacts();k++)impulse+=Math.max(0,man.contactImpulse(k));});
       if(impulse>.01){
        const enemy=ws.find(w=>w.unit!==item.owner),eq=[enemy.sword,enemy.shield].find(x=>x.colliders.some(c=>c.handle===other.handle)),plate=armor.attached(item.owner===a?b:a).find(p=>p.colliders.some(c=>c.handle===other.handle)),skin=[...l.units[item.owner===a?b:a].values()].find(p=>p.collider.handle===other.handle);
        loads.push({other:eq?.kind??plate?.id??skin?.def.name??other.handle,impulse});
       }
      });
      gripLoads.push({tick:i+1,unit:item.owner,kind:item.kind,gap,action:m.fighters[item.owner].action,phase:m.fighters[item.owner].phase,loads,hand:item.hand.body.translation(),item:item.body.translation(),handOmega:item.hand.body.angvel(),itemOmega:item.body.angvel(),velocityDelta:norm(sub(item.body.linvel(),item.hand.body.linvel()))});
     }
     peakGrip=Math.max(peakGrip,gap);
    }
    for(const c of item.colliders)for(const p of armor.attached(item.owner))for(const other of p.colliders)l.world.contactPair(c,other,man=>{for(let j=0;j<man.numContacts();j++)ownerImpulses+=Math.max(0,man.contactImpulse(j));});
   }
   for(const w of ws)for(const item of [w.sword,w.shield])for(const col of item.colliders)l.world.contactPairsWith(col,other=>{
    const enemy=ws.find(w=>w.unit!==item.owner),eq=[enemy.sword,enemy.shield].find(x=>x.colliders.some(c=>c.handle===other.handle)),plate=armor.attached(item.owner===a?b:a).find(p=>p.colliders.some(c=>c.handle===other.handle)),skin=[...l.units[item.owner===a?b:a].values()].find(p=>p.collider.handle===other.handle);
    if(!eq&&!plate&&!skin)return;
    const key=item.kind+'/'+(eq?.kind??plate?.id??skin?.def.name),old=pairs.get(key)??{n:0,peak:0};
    l.world.contactPair(col,other,man=>{for(let k=0;k<man.numContacts();k++){const j=man.contactImpulse(k);if(j>.01){old.n++;old.peak=Math.max(old.peak,j);}}});pairs.set(key,old);
   });
   if(i%30===0&&i<600)trace.push({tick:i+1,units:ws.map(w=>({pelvis:l.get('pelvis',w.unit).body.translation(),torso:l.get('torso',w.unit).body.translation(),sword:w.sword.body.translation(),tip:w.sword.tip,shield:w.shield.body.translation(),action:m.fighters[w.unit].action,phase:m.fighters[w.unit].phase,goal:m.goal(w.unit)}))});
   if(armor.contacts.some(h=>h.sourceUnit!==null&&h.sourceUnit!==h.unit&&h.speed>1&&h.impulse>.8))firstContact??=l.simulationTick;
   m.afterStep(indexed);l.resolveDestruction();peakGap=Math.max(peakGap,l.currentGap);
   wear=armor.pieces(a).concat(armor.pieces(b)).reduce((n,p)=>n+p.damage,0);
   if(m.finished||firstContact!==null&&strikes>0&&wear>0&&m.hits>0)break;
  }
  console.log('FOOTMAN_COMBINED',JSON.stringify({seedA,seedB,offset,strikes,firstContact,wear,ownerImpulses,peakGap,peakGrip,repairs:l.integrityRepairs,health:m.health,hits:m.hits,pairs:[...pairs],gripLoads,trace}));
  assert.ok(strikes>0&&firstContact!==null&&wear>0);assert.equal(ownerImpulses,0);assert.ok(peakGrip<.12);assert.equal(l.integrityRepairs,0);
  l.removeDummy(a);assert.equal(armor.has(a),false);assert.equal(l.footmanWeapons.has(a),false);
  l.reset('standing',42,true,'grid');assert.equal(l.footmanWeapons.size,0);assert.equal(armor.pieces(b).length,0);assert.equal(armor.debris.length,0);
 }finally{l.dispose();}
});
test('loose Footman sword and shield rotate freely on actual point grab then lock',()=>{
 const l=new RagdollLab();try{
  l.reset('standing',42,true,'grid');const i=l.addDummyAt(v(-6,0,0)),m=new BoxingMatch(l,true),w=m.equipFootmanWeapons(i);w.drop();
  for(const item of [w.sword,w.shield]){
   const isSword=item.kind==='sword',b=item.body;
   b.setTranslation(v(0,4,0),true);b.setRotation({x:0,y:0,z:0,w:1},true);b.setLinvel(v(0,0,0),true);b.setAngvel(v(0,0,0),true);
   const p={unit:i,body:b,collider:item.collider,def:{name:isSword?'Footman Sword':'Footman Shield',form:'box',size:isSword?v(.31,1.1,.077):v(.78,.92,.19),at:v(0,0,0),mass:b.mass(),color:0xffffff},previous:item.previous,current:item.current};
   const g=new MouseGrab(),local=isSword?v(0,.64,0):v(.25,.25,.16),start=localToWorld(p,local);g.begin(p,start);
   let spin=0;for(let k=0;k<100;k++){g.move(v(start.x+.6*Math.sin(k/12),start.y,start.z+.5*Math.cos(k/12)));g.step();l.step();spin=Math.max(spin,norm(b.angvel()));}
   assert.ok(spin>1&&spin<180);
   g.rotateHeld(v(0,0,1),Math.PI/3);g.move(v(1,4,0));
   for(let k=0;k<180;k++){g.step();l.step();}
   const error=norm(sub(localToWorld(p,local),v(1,4,0))),omega=norm(b.angvel());
   console.log('FOOTMAN_GRAB',JSON.stringify({kind:item.kind,spin,error,omega}));assert.ok(error<.25&&omega<.8);g.release();
   b.setTranslation(v(-8,4,0),true);
  }
 }finally{l.dispose();}
});
