import test from 'node:test';
import assert from 'node:assert/strict';
import {galleryRoute} from '../src/gallery-navigation.ts';
import {GALLERY_GRADES,gradeStart} from '../src/reference-galleries.ts';
const goal={x:7.3,y:3.25,z:-12.1};
test('sharp right stair junction retains landing center until incoming corridor is aligned',()=>{
 const g=GALLERY_GRADES.find(g=>g.name==='right stair'),start=gradeStart(g),high=g.high;
 const t=.28,point={x:high.x+(start.x-high.x)*t,y:high.y,z:high.z+(start.z-high.z)*t};
 const route=galleryRoute(point,goal,true);
 assert.ok(route?.onDeck);assert.deepEqual(route.waypoint,high);
 const aligned={x:high.x+(start.x-high.x)*.07,y:high.y,z:high.z+(start.z-high.z)*.07};
 const next=galleryRoute(aligned,goal,true);
 assert.ok(next?.onDeck);assert.ok(Math.hypot(next.waypoint.x-high.x,next.waypoint.z-high.z)>.78,'aligned turn can proceed onto outgoing deck');
});
