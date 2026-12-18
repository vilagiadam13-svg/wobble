import test from 'node:test';
import assert from 'node:assert/strict';
import {ThunderStrikeEffects} from '../src/thunder-strike-effects.ts';

const p={x:1,y:.8,z:2},dir={x:0,y:0,z:1};
test('committed thunder visual is one bounded batch and clears on expiry and reset',()=>{
 const fx=new ThunderStrikeEffects();
 assert.equal(fx.mesh.visible,false);assert.equal(fx.activeCount,0);
 assert.equal(fx.emit({...p,z:NaN},dir,30),false);
 assert.equal(fx.emit(p,dir,NaN),false);
 assert.ok(fx.emit(p,dir,16));fx.sync(0);
 assert.equal(fx.mesh.visible,true);assert.equal(fx.activeCount,1);
 const first=fx.mesh.geometry.drawRange.count;
 assert.ok(first>0&&first%2===0);
 const points=fx.mesh.geometry.getAttribute('position'),colors=fx.mesh.geometry.getAttribute('color');
 for(let i=0;i<first;i++){
  assert.ok(Math.hypot(points.getX(i)-p.x,points.getY(i)-p.y,points.getZ(i)-p.z)<1.1);
  assert.ok(colors.getZ(i)>colors.getX(i),'readable cyan glow');
 }
 const brightness=colors.getZ(0);
 fx.sync(.07);assert.ok(colors.getZ(0)<brightness);
 for(let i=0;i<12;i++)assert.ok(fx.emit(p,dir,30));
 fx.sync(0);assert.equal(fx.activeCount,6);assert.equal(fx.mesh.geometry.drawRange.count,first*6);
 fx.sync(.20);assert.equal(fx.activeCount,0);assert.equal(fx.mesh.geometry.drawRange.count,0);assert.equal(fx.mesh.visible,false);
 assert.ok(fx.emit(p,{x:0,y:0,z:0},0));fx.sync(0);
 assert.ok(fx.mesh.visible);fx.clear();assert.equal(fx.activeCount,0);assert.equal(fx.mesh.visible,false);
});
