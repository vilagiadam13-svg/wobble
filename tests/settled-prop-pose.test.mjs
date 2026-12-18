import test from 'node:test';
import assert from 'node:assert/strict';
import {sameInterpolationFrame} from '../src/render-pose.ts';

test('settled prop snapshots reuse the transform exactly, not by a motion threshold',()=>{
 const pose=(x=0,q=1)=>({p:{x,y:0,z:0},q:{x:0,y:0,z:0,w:q}});
 const rest={a:pose(),b:pose(),alpha:.4};
 assert.ok(sameInterpolationFrame(rest,pose(),pose(),.92));
 assert.equal(sameInterpolationFrame(rest,pose(),pose(.000001),.4),false);
 assert.equal(sameInterpolationFrame(rest,pose(),pose(0,.999999),.4),false);
 const moving={a:pose(),b:pose(1),alpha:.4};
 assert.ok(sameInterpolationFrame(moving,pose(),pose(1),.4));
 assert.equal(sameInterpolationFrame(moving,pose(),pose(1),.41),false);
 assert.equal(sameInterpolationFrame(moving,pose(1),pose(),.4),false);
});
