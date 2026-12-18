import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const origins=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4220'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4221')];
assert.ok(origins.every(x=>x.protocol==='http:'&&['127.0.0.1','localhost'].includes(x.hostname)&&!x.username&&!x.password));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const rows=[];
const cases=process.env.SEEDED_ROUTE_CASES?.split(',').map((raw,i)=>[i%2===1,Number(raw)])??[[false,42],[true,19]];
try{
 for(const [touch,seed] of cases)for(const [version,url] of origins.entries()){
  const page=await browser.newPage(touch?{viewport:{width:414,height:896},isMobile:true,hasTouch:true,deviceScaleFactor:1}:{viewport:{width:1280,height:900},deviceScaleFactor:1});
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__auditKnightWalk={view,lab,clock,step,controllers,match:()=>match,goal:()=>goal}; '+anchor)});
  });
  const click=selector=>touch?page.locator(selector).tap():page.locator(selector).click();
  await page.goto(new URL('/ragdoll.html?debug=1',url).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  await page.selectOption('#arena','timber');await page.selectOption('#render-quality','50');
  await page.locator('#advanced').evaluate(el=>el.open=true);await page.locator('#randomize').uncheck();
  await page.locator('#seed').fill(String((seed-2654435761)>>>0));
  await click('#reset');await page.locator('#ffa').uncheck();
  await page.evaluate(()=>{
   const a=window.__auditKnightWalk;a.clock.advance=()=>0;a.clock.setPaused(true);
   a.view.camera.position.set(1,11,8);a.view.controls.target.set(0,.1,-5);a.view.controls.update();
  });
  const groundTap=async(x,z)=>{
   await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
   const point=await page.evaluate(({x,z})=>{
    const a=window.__auditKnightWalk,r=a.view.renderer.domElement.getBoundingClientRect();
    a.view.camera.updateMatrixWorld(true);
    const p=a.view.camera.position.clone().set(x,a.lab.groundHeight(x,z),z).project(a.view.camera);
    return {x:r.left+(p.x+1)*r.width/2,y:r.top+(1-p.y)*r.height/2};
   },{x,z});
   if(touch)await page.touchscreen.tap(point.x,point.y);else await page.mouse.click(point.x,point.y);
  };
  await click('#add-footman');for(let i=0;i<6;i++)await click('#place-right');
  await groundTap(0,-7);if(!touch)await page.keyboard.press('KeyF');
  await page.waitForFunction(()=>window.__auditKnightWalk.lab.footmanWeapons.size===1);
  await click('#mode-grab');
  await page.evaluate(()=>{const a=window.__auditKnightWalk;for(let i=0;i<180;i++)a.step();});
  await click('#mode-goal');await groundTap(0,-1);
  await page.waitForFunction(()=>Boolean(window.__auditKnightWalk.goal()));
  const result=await page.evaluate(()=>{
   const a=window.__auditKnightWalk,l=a.lab,m=a.match(),[id,w]=[...l.footmanWeapons][0],c=a.controllers[id],body=l.get('pelvis',id).body,target=a.goal(),start=body.translation();
   let arrival=null,maxCross=0,falls=0,previous=c.state,walking=0,maxGrip=0;
   for(let n=0;n<900;n++){
    a.step();const p=body.translation();
    if(c.state==='fallen'&&previous!=='fallen')falls++;
    if(c.walking)walking++;previous=c.state;
    if(arrival===null&&Math.hypot(p.x-target.x,p.z-target.z)<1)arrival=n+1;
    maxCross=Math.max(maxCross,Math.abs(p.x-start.x));
    for(const item of [w.sword,w.shield]){
     const p=item.body.translation(),h=item.hand.body.translation();maxGrip=Math.max(maxGrip,Math.hypot(p.x-h.x,p.y-h.y,p.z-h.z));
    }
   }
   l.collapse();a.view.sync(l,1,null);a.view.render(performance.now());
   return {id,start,target,arrival,maxCross,falls,walking,maxGrip,integrity:l.integrityRepairs,draws:a.view.renderer.info.render.calls,
    hp:m.health[id],armed:!!w.sword.joint&&!!w.shield.joint};
  });
  assert.ok(result.integrity===0&&result.draws>0&&result.arrival&&result.walking>100&&result.armed&&result.maxGrip<.12,JSON.stringify(result));assert.deepEqual(errors,[]);
  console.log('KNIGHT_GROUND_WALK_BROWSER',JSON.stringify({seed,touch,version,...result}));
  rows.push(result);await page.close();
 }
 for(let i=0;i<rows.length;i+=2){
  const [old,next]=rows.slice(i,i+2);
  assert.deepEqual(old.start,next.start);assert.deepEqual(old.target,next.target);
  assert.ok(next.falls<=old.falls,JSON.stringify({old,next}));
 }
}finally{await browser.close();}
