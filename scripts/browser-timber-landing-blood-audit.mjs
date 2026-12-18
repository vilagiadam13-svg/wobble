import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium,devices} from 'playwright';
const origin=new URL(process.env.AUDIT_URL||'http://127.0.0.1:40333');
assert.ok(origin.protocol==='http:'&&['127.0.0.1','localhost'].includes(origin.hostname)&&!origin.username&&!origin.password);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const out=new URL('../audit-results/',import.meta.url);await mkdir(out,{recursive:true});
try{
 for(const touch of [false,true]){
  const states=[];
  for(const detail of ['standard','off','low']){
   const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}}),errors=[];
   page.on('pageerror',e=>errors.push(String(e)));
   const press=id=>touch?page.locator('#'+id).tap():page.locator('#'+id).click();
   await page.addInitScript(()=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'timber',randomize:false,seed:'1640531537','render-quality':'75',ffa:false})));
   await page.route('**/src/ragdoll-main.ts*',async request=>{
    const response=await request.fetch(),source=await response.text(),anchor='function controls()';
    assert.ok(source.includes(anchor));
    await request.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,step,grab,match:()=>match}; '+anchor)});
   });
   await page.goto(new URL('/ragdoll.html?debug=1',origin).href);
   await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
   await page.selectOption('#blood-level',detail);
   await page.locator('#active-balance').uncheck();
   await press('add-dummy');
   await page.evaluate(()=>{
    const {view,lab,clock}=window.__audit;clock.advance=()=>0;
    view.events.place({x:0,y:lab.groundHeight(0,-3.2),z:-3.2},0);
   });
   await press('mode-grab');
   await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
   const xy=await page.evaluate(()=>{
    const {view,lab,step}=window.__audit;
    for(let i=0;i<8;i++)step();
    const foot=lab.get('left foot',0).body.translation();
    view.camera.position.set(0,3.55,9.5);view.controls.target.set(0,3,-3.2);view.controls.update();view.camera.updateMatrixWorld(true);
    lab.collapse();view.sync(lab,1,null);view.render(performance.now());
    const b=view.renderer.domElement.getBoundingClientRect();
    const project=p=>{const q=view.camera.position.clone().set(p.x,p.y,p.z).project(view.camera);return {x:b.left+(q.x+1)*b.width/2,y:b.top+(1-q.y)*b.height/2};};
    const start=project(foot),end=project({x:foot.x,y:foot.y+5,z:foot.z});
    for(const x of [0,-5,5,-10,10])for(const y of [0,-4,4,-8,8]){
      const p={x:start.x+x,y:start.y+y};if(view.pick(p.x,p.y)?.part?.def.name==='left foot')return {start:p,end:{x:end.x+x,y:end.y+y},viewport:{top:b.top,bottom:b.bottom}};
    }
    throw Error('the actual rendered foot did not receive a pointer hit');
   });
   assert.ok(xy.end.y>xy.viewport.top+2&&xy.start.y<xy.viewport.bottom-2,JSON.stringify(xy));
   const session=touch?await page.context().newCDPSession(page):null;
   const point=(type,p)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:p?[{x:p.x,y:p.y,id:1}]:[]});
   if(touch)await point('touchStart',xy.start);else{await page.mouse.move(xy.start.x,xy.start.y);await page.mouse.down();}
   await page.waitForFunction(()=>window.__audit.grab.part?.def.name==='left foot');
   for(let i=1;i<=16;i++){
    const u=i/16,t=u*u*(3-2*u),p={x:xy.start.x+(xy.end.x-xy.start.x)*t,y:xy.start.y+(xy.end.y-xy.start.y)*t};
    if(touch){
     const q={x:Math.round(p.x),y:Math.round(p.y)};await point('touchMove',q);
     // CDP confirms dispatch before the browser applies a touch move;
     // wait beyond the initial gesture slop before advancing fixed steps.
     if(i>=3)await page.waitForFunction(q=>{
      const c=window.__audit.view.heldClient;return Math.hypot(c.x-q.x,c.y-q.y)<1.5;
     },q,{timeout:3500});
    }else await page.mouse.move(p.x,p.y);
    await page.evaluate(()=>{for(let n=0;n<5;n++)window.__audit.step();});
   }
   await page.evaluate(()=>{for(let n=0;n<60;n++)window.__audit.step();});
   if(touch)await point('touchEnd');else await page.mouse.up();
   await page.waitForFunction(()=>!window.__audit.grab.part);
   const report=await page.evaluate(()=>{
    const {view,lab,step,match}=window.__audit,m=match();
    const foot=lab.get('left foot',0).body.translation(),floor=lab.groundHeight(foot.x,foot.z);
    const hits=[];let peak=0,grounds=0,png=null,markPng=null;
    for(let i=1;i<=150;i++){
     step();
     for(const {flesh} of m.frameImpacts)if(flesh?.kind==='slam')hits.push({tick:i,damage:flesh.damage,point:flesh.point,part:flesh.part.def.name});
     peak=Math.max(peak,view.bloodFX?.active??0);grounds=Math.max(grounds,view.bloodGround?.active??0);
     const elapsed=hits.length?i-hits[0].tick:-1;
     if((elapsed===8||elapsed===38)&&(view.bloodGround?.active??0)>0){
      const p=hits[0].point;
      view.camera.position.set(p.x+1.15,p.y+2.50,p.z+3.05);view.controls.target.set(p.x,p.y,p.z);view.controls.update();
      lab.collapse();view.sync(lab,1,null);view.render(performance.now());
      if(elapsed===8)png=view.renderer.domElement.toDataURL();else markPng=view.renderer.domElement.toDataURL();
     }
    }
    return {hits,maxAir:peak,maxMarks:grounds,height:foot.y-floor,hp:m.health[0],impacts:m.physicalHits,repairs:lab.integrityRepairs,
     state:lab.parts.map(p=>[p.current.p,p.current.q]),offAllocated:!!(view.bloodFX||view.bloodGround),png,markPng};
   });
   const {png,markPng,state,...summary}=report;
   console.log('TIMBER_LANDING_BLOOD_BROWSER',JSON.stringify({touch,detail,...summary}));
   assert.ok(report.height>2.65&&report.hp<100&&report.hits.length>0,JSON.stringify(summary));
   assert.ok(report.maxAir<=48&&report.maxMarks<=64);
   if(detail==='off')assert.deepEqual([report.maxAir,report.maxMarks,report.offAllocated],[0,0,false]);
   else{
    assert.ok(report.maxAir>0&&report.maxMarks>0&&png);
    for(const [label,picture] of [['impact',png],['mark',markPng]])if(picture)await writeFile(new URL('timber-landing-blood-'+detail+(touch?'-touch':'-desktop')+'-'+label+'.png',out),Buffer.from(picture.split(',')[1],'base64'));
   }
   await press('reset');
   await page.waitForFunction(()=>!window.__audit.lab.dummyCount&&(!window.__audit.view.bloodFX?.active)&&(!window.__audit.view.bloodGround?.active));
   assert.deepEqual(errors,[]);
   states.push({hp:report.hp,impacts:report.impacts,hits:report.hits.map(({damage,part})=>({damage,part}))});
   await page.close();
  }
  for(const later of states.slice(1)){
   assert.equal(states[0].impacts,later.impacts);
   assert.deepEqual(states[0].hits,later.hits);
   // Independent pointer gestures can differ slightly between pages,
   // especially coarse touch. The engine fixture compares exact replay.
   assert.ok(Math.abs(states[0].hp-later.hp)<2.5);
  }
 }
}finally{await browser.close();}
