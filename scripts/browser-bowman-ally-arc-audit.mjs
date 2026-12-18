import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const urls=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4652'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4653')];
assert.ok(urls.every(u=>u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&!u.username&&!u.password));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 for(const [arena,touch,x,lift] of [['grid',false,-.35,.48],['timber',true,0,0]]){
  const pair=[];
  for(const [version,url] of urls.entries()){
   const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
   page.on('pageerror',e=>errors.push(String(e)));
   await page.addInitScript(arena=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena,randomize:false,seed:42,'render-quality':'50',ffa:false})),arena);
   await page.route('**/src/ragdoll-main.ts*',async route=>{
    const response=await route.fetch(),source=await response.text(),anchor='function controls()';
    assert.ok(source.includes(anchor));
    await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,step,audio,reset,match:()=>match,RAPIER}; '+anchor)});
   });
   await page.goto(new URL('/ragdoll.html?debug=1',url).href);
   await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
   if(touch)await page.locator('#audio-toggle').tap();else await page.locator('#audio-toggle').click();
   await page.waitForFunction(()=>window.__audit.audio.active&&window.__audit.audio.fixed.ready('bowman'));
   const results=await page.evaluate(({arena,x,lift})=>{
    const {view,lab,clock,step,audio,reset,match,RAPIER}=window.__audit,prop=audio.prop.bind(audio);
    let watch=null;
    audio.prop=(cue,...args)=>{const heard=prop(cue,...args);if(heard&&watch&&cue==='arrow-release')watch.push(cue);return heard;};
    const run=mode=>{
     clock.advance=()=>0;reset(true);clock.setPaused(true);
     const m=match(),z=arena==='timber'?-10:-5, entries=[[0,z,'red',0],[0,z+10.9,'blue',0],[x+(mode==='late'?4:0),z+2.55,'red',lift]];
     if(mode==='solo')entries.pop();
     for(const [i,[xx,zz,team,dy]] of entries.entries()){
      if(lab.addDummyAt({x:xx,y:lab.groundHeight(xx,zz)+dy,z:zz},0,42+i*997,team)!==i)throw Error('real rig setup failed');
      m.addFighter(i);
      for(const p of lab.units[i].values())p.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased,true);
     }
     lab.step();lab.world.propagateModifiedBodyPositionsToColliders();
     if(!m.bows.equip(0))throw Error('real bow setup failed');
     const bow=m.bows.units.get(0);bow.cooldown=0;bow.draw=.999;bow.target=1;
     const origin=lab.get('left hand',0).body.translation();
     // Release still requires physical draw separation in the controlled lane.
     const right=lab.get('right hand',0).body,need=Math.min(0,origin.z-.31-right.translation().z);
     for(const [name,weight] of [['right hand',1],['right forearm',.67],['right upper arm',.31]]){
      const body=lab.get(name,0).body,p=body.translation(),at={x:p.x,y:p.y,z:p.z+need*weight};
      body.setTranslation(at,true);body.setNextKinematicTranslation(at);
     }

     audio.listener({x:origin.x+1,y:origin.y+2,z:origin.z+2},origin);audio.clearTransient();audio.perPropCue.clear();
     const heard=[];watch=heard;
     m.bows.step(0,lab.get('torso',1),true,1);
     const initial={shots:bow.shots,draw:bow.draw},trace=[];
     if(mode==='clear'||mode==='late'){
      const d=mode==='late'?-4:4;
      const at=lab.get('pelvis',2).body.translation(),floorChange=lab.groundHeight(at.x+d,at.z)-lab.groundHeight(at.x,at.z);
      for(const p of lab.units[2].values()){
       const v=p.body.translation(),next={x:v.x+d,y:v.y+floorChange,z:v.z};
       p.body.setTranslation(next,true);p.body.setNextKinematicTranslation(next);
      }
      lab.step();lab.world.propagateModifiedBodyPositionsToColliders();
      if(mode==='clear'&&!bow.shots)for(let i=0;i<15&&!bow.shots;i++)m.bows.step(0,lab.get('torso',1),true,1);
     }
     for(let i=0;i<40;i++){step();if(i%8===0)trace.push(m.bows.arrows.map(a=>[a.point,a.direction,a.stuck]));}
     watch=null;view.sync(lab,1,null);view.renderer.render(view.scene,view.camera);
     return {mode,initial,shots:bow.shots,arrowHits:m.arrowHits,hp:m.health,repairs:lab.integrityRepairs,heard,trace};
    };
    return ['present','clear','late','solo'].map(run);
   },{arena,x,lift});
   assert.ok(results.every(x=>x.repairs===0));
   console.log('BOWMAN_ALLY_ARC_BROWSER',JSON.stringify({arena,touch,version,results:results.map(({trace,...x})=>x)}));
   pair.push(results);await page.close();
  }
  const [base,next]=pair;
  assert.equal(base[0].shots,0);assert.equal(base[0].hp[2],100);assert.deepEqual(base[0].heard,[]);
  assert.equal(next[0].initial.shots,1);assert.equal(next[0].initial.draw,0);
  assert.ok(next[0].hp[2]<100&&next[0].hp[1]===100&&next[0].heard.length===1,'real flight physically hits the teammate on the enemy aim line');
  assert.equal(next[1].initial.shots,1);assert.equal(next[1].hp[2],100);assert.ok(next[1].hp[1]<100);assert.equal(next[1].heard.length,1);
  assert.ok(base[2].shots===1&&base[2].hp[2]<100,'teammate enters after a real arrow was already loose');
  assert.deepEqual(next[2],base[2]);assert.deepEqual(next[3],base[3]);
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
