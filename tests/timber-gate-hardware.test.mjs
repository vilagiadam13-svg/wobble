import test from 'node:test';
import assert from 'node:assert/strict';
import {timberGateHardware} from '../src/timber-gate-hardware.ts';
import {TIMBER} from '../src/arena-layout.ts';

test('closed gate hardware is cosmetic, bounded and present on both faces',()=>{
 const detail=timberGateHardware();
 assert.equal(detail.length,88);
 assert.equal(detail.filter(d=>d.p.z>-13.55).length,44);
 for(const d of detail){assert.ok(!d.solid&&Math.abs(d.p.x)<2.5&&d.p.z>-13.8&&d.p.z<-13.20);}
 const gate=TIMBER.blocks.filter(b=>b.tag==='main-gate'||b.tag==='gate-brace');
 assert.deepEqual(gate.map(b=>b.size.x),[5.3,4.9,4.9]);
 assert.deepEqual(gate.map(b=>b.size.y),[3.4,.25,.25]);
});
