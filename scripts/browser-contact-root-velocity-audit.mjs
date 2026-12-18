import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const urls=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4661'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4662')];
assert.ok(urls.every(u=>u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&!u.username&&!u.password));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 for(const touch of [false,true]){
  const pair=[];
  for(const [version,url] of urls.entries()){
   const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
   page.on('pageerror',e=>errors.push(String(e)));
   await page.addInitScript(()=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'timber',randomize:false,seed:42,'render-quality':'50',ffa:true})));
   await page.route('**/src/ragdoll-main.ts*',async route=>{
    const response=await route.fetch(),source=await response.text(),anchor='function controls()';
    assert.ok(source.includes(anchor));
    await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,step,match:()=>match}; '+anchor)});
   });
   await page.goto(new URL('/ragdoll.html?debug=1',url).href);
   await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
   const press=s=>touch?page.locator(s).tap():page.locator(s).click();
   await page.evaluate(()=>window.__audit.clock.advance=()=>0);
   await press('#crowd-trial');
   await page.waitForFunction(()=>window.__audit.lab.dummyCount===16);
   await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
   const pick=await page.evaluate(()=>{
    const {view,lab,step,match}=window.__audit;
    for(let i=0;i<120;i++)step();
    const counts={enabled:{positions:0,rotations:0},disabled:{positions:0,rotations:0}},events=[];
    const c=Object.getPrototypeOf(lab.props[0].collider),translation=c.translation,rotation=c.rotation;
    let active=false,enabled=true,compared=0,exact=true;
    c.translation=function(...args){if(active)counts[enabled?'enabled':'disabled'].positions++;return translation.apply(this,args);};
    c.rotation=function(...args){if(active)counts[enabled?'enabled':'disabled'].rotations++;return rotation.apply(this,args);};
    const capture=lab.destruction.capture.bind(lab.destruction);
    lab.destruction.capture=(...args)=>{
     const geometry=args[2];
     if(compared===0&&geometry){
      lab.world.forEachRigidBody(b=>{
       if(!b.isDynamic())return;
       for(let i=0;i<b.numColliders();i++){
        const c=b.collider(i),entry=geometry.get(c.handle);
        if(entry?.collider!==c)continue;
        const p=translation.call(c),q=rotation.call(c);
        exact&&=p.x===entry.pos.x&&p.y===entry.pos.y&&p.z===entry.pos.z&&q.x===entry.rot.x&&q.y===entry.rot.y&&q.z===entry.rot.z&&q.w===entry.rot.w;
        compared++;
       }
      });
     }
     active=true;try{return capture(...args);}finally{active=false;}
    };
    const effect=view.timberImpact.bind(view);view.timberImpact=e=>{events.push([lab.simulationTick,e.kind,e.point,e.strength,e.velocity]);effect(e);};
    let inside=false,rootReads=0,otherReads=0,groundRecords=0,activeContactRoots=0,matchedRecords=0,exactVelocities=true;
    const roots=new Set(lab.parts.filter(p=>p.def.name==='pelvis'||p.def.name==='torso').map(p=>p.body));
    const prototype=Object.getPrototypeOf(lab.parts[0].body),linvel=prototype.linvel;
    prototype.linvel=function(...args){
     if(inside){if(roots.has(this))rootReads++;else otherReads++;}
     return linvel.apply(this,args);
    };
    const tracker=match().physical,track=tracker.capture.bind(tracker);
    tracker.capture=(...args)=>{
     inside=true;let result;
     try{result=track(...args);}finally{inside=false;}
     groundRecords+=tracker.groundMotion.size*2;
     const check=matchedRecords===0;
     for(const e of tracker.colliderGeometry(lab).values()){
      if(!roots.has(e.body))continue;
      activeContactRoots++;
      if(check){
       const actual=linvel.call(e.body);
       exactVelocities&&=e.vel.x===actual.x&&e.vel.y===actual.y&&e.vel.z===actual.z;
       matchedRecords++;
      }
     }
     return result;
    };
    window.__measure={counts,events,disable:()=>{enabled=false;},exact:()=>({exact,compared}),
     velocities:()=>({rootReads,otherReads,groundRecords,activeContactRoots,matchedRecords,exactVelocities})};
    const logs=lab.props.filter(p=>p.def.name==='Log'),center=view.camera.position.clone().set(0,0,0);
    for(const log of logs){const q=log.body.translation();center.add(view.camera.position.clone().set(q.x,q.y,q.z));}
    center.multiplyScalar(1/logs.length);view.controls.target.copy(center);view.camera.position.copy(center).add(center.clone().set(3,3,7));
    view.controls.update();view.camera.updateMatrixWorld(true);lab.collapse();view.sync(lab,1,null);view.scene.updateMatrixWorld(true);
    const r=view.renderer.domElement.getBoundingClientRect();
    for(const log of logs){
     const q=log.body.translation(),p=center.clone().set(q.x,q.y,q.z).project(view.camera),cx=Math.round(r.left+(p.x+1)*r.width/2),cy=Math.round(r.top+(1-p.y)*r.height/2);
     for(const dx of [0,-15,15,-30,30])for(const dy of [0,-12,12,-24,24]){
      const x=cx+dx,y=cy+dy;
      if(x>r.left+5&&x<r.right-5&&y>r.top+5&&y<r.bottom-5&&view.pick(x,y)?.part===log)return {x,y};
     }
    }
    return null;
   });
   assert.ok(pick,'require an actual visible lash log ray');
   if(touch)await page.touchscreen.tap(pick.x,pick.y);else await page.mouse.click(pick.x,pick.y);
   await page.waitForFunction(()=>window.__audit.lab.destruction.logsReleased);
   const result=await page.evaluate(()=>{
    const {view,lab,step,match}=window.__audit,m=match(),measure=window.__measure;
    const trace=[];
    for(let i=0;i<480;i++){
     if(i===440){document.querySelector('#physical-damage').checked=false;measure.disable();}
     step();
     if(i%30===0)trace.push({
      rigs:lab.parts.map(p=>[p.current,p.body.linvel(),p.body.angvel()]),
      props:lab.props.map(p=>[p.def.name,p.current,p.body.linvel(),p.body.angvel()]),
      health:[...m.health],hits:m.hits,fistHits:m.fistHits,electric:m.electricHits,repairs:lab.integrityRepairs
     });
    }
    return {trace,counts:measure.counts,events:measure.events,geometry:measure.exact(),velocities:measure.velocities(),hits:m.hits,blasts:measure.events.filter(e=>e[1]==='blast').length,repairs:lab.integrityRepairs,tick:lab.simulationTick};
   });
   assert.ok(result.blasts>0&&result.hits>0&&result.geometry.exact,JSON.stringify({...result,trace:undefined,events:undefined}));
   assert.ok(result.counts.disabled.positions>0&&result.counts.disabled.rotations>0);
   assert.ok(result.geometry.compared>230&&result.velocities.exactVelocities&&result.velocities.matchedRecords===32);
   pair.push(result);
   console.log('CONTACT_ROOT_VELOCITY_BROWSER_OK',JSON.stringify({touch,version,...result,trace:undefined,events:undefined}));
   await page.close();
  }
  assert.deepEqual(pair[0].trace,pair[1].trace);
  assert.deepEqual(pair[0].events,pair[1].events);
  assert.deepEqual(pair[0].counts,pair[1].counts);
  assert.ok(pair[0].velocities.rootReads>26000);
  const a=pair[0].velocities,b=pair[1].velocities;
  assert.equal(a.activeContactRoots,b.activeContactRoots);
  assert.equal(a.groundRecords,b.groundRecords);
  assert.equal(a.rootReads,a.groundRecords+a.activeContactRoots);
  assert.equal(b.rootReads,b.groundRecords);
  assert.equal(pair[1].velocities.otherReads,pair[0].velocities.otherReads);
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
