import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {TIMBER,LANDMARKS,TIMBER_PROP_LAYOUT,LOG_TRAP,MINE_YAW,minePoint} from '../src/arena-layout.ts';
await RAPIER.init();
test('reference landmarks occupy their designated quadrants and prop clusters are physical',()=>{
 const {mine,workshop,camp,centralRock,crane}=LANDMARKS;
 assert.ok(mine.x>LOG_TRAP.p.x+7&&mine.z<camp.z);
 assert.ok(workshop.x<centralRock.x&&workshop.z>centralRock.z);
 assert.ok(camp.x>centralRock.x&&camp.z>centralRock.z);
 assert.ok(crane.x<workshop.x&&crane.z<workshop.z);
 const l=new RagdollLab();try{
 l.reset('standing',42,true,'timber');
 assert.equal(l.props.length,TIMBER_PROP_LAYOUT.length+5);
 assert.ok(l.props.every(p=>p.body.isDynamic()));
 for(let i=0;i<240;i++){l.step();l.resolveDestruction();}
 assert.equal(l.destruction.cratesBroken,0);assert.equal(l.destruction.logsReleased,false);
 assert.ok(l.props.every(p=>Number.isFinite(p.body.translation().y)));
 }finally{l.dispose();}
});
test('mine has a real accessible entrance, roof, and back wall',()=>{
 const l=new RagdollLab();try{
 l.reset('standing',42,true,'timber');l.setGravity(0);
 const m=LANDMARKS.mine;
 assert.ok(TIMBER.blocks.some(b=>b.p.x===m.x&&b.p.z===m.z&&b.p.y>3&&Math.abs(b.q.y-Math.sin(MINE_YAW/2))<.0001));
 const front=minePoint(0,.6,3),p=l.spawnProp('crate',front,MINE_YAW);
 p.body.setLinvel(v(-Math.sin(MINE_YAW)*3.5,0,-Math.cos(MINE_YAW)*3.5),true);
 const depth=(q)=>Math.sin(MINE_YAW)*(q.x-m.x)+Math.cos(MINE_YAW)*(q.z-m.z);
 assert.ok(Math.sin(MINE_YAW)<-.7&&Math.cos(MINE_YAW)>.4);
 for(let i=0;i<60;i++)l.step();
 const inside=p.body.translation();
 console.log('MINE_ENTRY',JSON.stringify(inside));
 assert.ok(depth(inside)<.6&&depth(inside)>-1.6);
 for(let i=0;i<120;i++)l.step();
 assert.ok(depth(p.body.translation())>-1.8);
 }finally{l.dispose();}
});
