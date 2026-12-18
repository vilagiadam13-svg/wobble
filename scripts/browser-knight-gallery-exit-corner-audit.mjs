import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const urls=[process.env.BASELINE_AUDIT_URL,process.env.AUDIT_URL].map(x=>new URL(x));
assert.ok(urls.every(u=>u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
const rows=[];
try{
 for(const [touch,seed,x,z,exact=false] of [[false,927,16.8,-6.8],[true,71,16.65,-6.95],[false,927,16.8,-6.8,true],[true,71,13.8,-7.4,true]])for(const [version,url] of urls.entries()){
  const page=await browser.newPage(touch?{viewport:{width:414,height:896},isMobile:true,hasTouch:true,deviceScaleFactor:1}:{viewport:{width:1280,height:840},deviceScaleFactor:1});
  page.on('pageerror',e=>errors.push(String(e)));
  const click=id=>touch?page.locator('#'+id).tap():page.locator('#'+id).click();
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__gradeAudit={view,lab,clock,step,controllers,match:()=>match,goal:()=>goal}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',url).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  await page.selectOption('#arena','timber');await page.selectOption('#render-quality','50');
  await page.locator('#advanced').evaluate(e=>e.open=true);await page.locator('#randomize').uncheck();
  await page.locator('#seed').fill(String((seed-2654435761)>>>0));await click('reset');await page.locator('#ffa').uncheck();
  await page.evaluate(({x,z})=>{
   const {clock,view}=window.__gradeAudit;clock.advance=()=>0;
   view.camera.position.set(x+.7,16,z+.7);view.controls.target.set(x,3.25,z);view.controls.update();
  },{x,z});
  const point=async(x,y,z)=>{
   await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
   return page.evaluate(({x,y,z})=>{
    const a=window.__gradeAudit,r=a.view.renderer.domElement.getBoundingClientRect();
    a.view.camera.updateMatrixWorld(true);
    const p=a.view.camera.position.clone().set(x,y,z).project(a.view.camera);
    return {x:r.left+(p.x+1)*r.width/2,y:r.top+(1-p.y)*r.height/2};
   },{x,y,z});
  };
  await click('add-footman');
  let p=await point(x,3.25,z);
  if(exact){
   // The catalog's normal exact validator, at the surveyed stair heading
   // used by the controlled regressions rather than UI's 15° snap.
   await page.evaluate(async({x,z})=>{
    const a=window.__gradeAudit,{GALLERY_GRADES}=await import('/src/reference-galleries.ts');
    const g=GALLERY_GRADES.find(g=>g.name==='right stair');
    a.view.events.place({x,y:a.lab.supportHeight(x,z,4),z},Math.atan2(g.low.x-g.high.x,g.low.z-g.high.z));
   },{x,z});
  }else{
   for(let i=0;i<5;i++)await click('place-left');
   p=await point(x,3.25,z);
   if(touch)await page.touchscreen.tap(p.x,p.y);else{await page.mouse.click(p.x,p.y);await page.keyboard.press('KeyF');}
  }
  const placement=await page.locator('#placement-status').textContent();
  await page.waitForFunction(()=>window.__gradeAudit.lab.footmanWeapons.size===1,undefined,{timeout:10000}).catch(e=>{throw Error('legal catalog placement required: '+JSON.stringify({seed,touch,version,placement,p}));});
  await click('mode-grab');
  await page.evaluate(()=>{const a=window.__gradeAudit;for(let i=0;i<45;i++)a.step();});
  await page.evaluate(()=>{const v=window.__gradeAudit.view;v.camera.position.set(8.5,13,-4.0);v.controls.target.set(8.32,0,-4.41);v.controls.update();});
  await click('mode-goal');p=await point(8.32,0,-4.41);
  if(touch)await page.touchscreen.tap(p.x,p.y);else await page.mouse.click(p.x,p.y);
  await page.waitForFunction(()=>!!window.__gradeAudit.goal(),undefined,{timeout:7000});
  const result=await page.evaluate(()=>{
   const a=window.__gradeAudit,{lab}=a,[id]=lab.footmanWeapons.keys(),c=a.controllers[id],start=lab.get('pelvis',id).body.translation(),g=a.goal();
   let arrival=null,falls=0,previous=c.state,distance=Infinity,minY=Infinity,grounded=0;
   for(let i=0;i<1800;i++){
    a.step();const p=lab.get('pelvis',id).body.translation();
    if(c.state==='fallen'&&previous!=='fallen')falls++;
    if(c.footGroundMask)grounded++;
    previous=c.state;minY=Math.min(minY,p.y);
    const d=Math.hypot(p.x-g.x,p.z-g.z);distance=Math.min(distance,d);
    if(d<1&&Math.abs(p.y-g.y-1.10)<.5){arrival=i+1;break;}
   }
   return {id,start,g,arrival,falls,grounded,minY,distance,repairs:lab.integrityRepairs};
  });
  console.log('KNIGHT_GALLERY_EXIT_CORNER_BROWSER',JSON.stringify({touch,seed,exact,version,...result}));
  rows.push(result);
  await page.close();
 }
 let recovered=0;
 for(let i=0;i<rows.length;i+=2){
  const [before,after]=rows.slice(i,i+2);
  assert.deepEqual(before.start,after.start);assert.deepEqual(before.g,after.g);
  if(!before.arrival&&after.arrival||before.arrival&&after.arrival&&after.arrival<before.arrival-60)recovered++;
  if(before.arrival)assert.ok(after.arrival&&after.arrival<=before.arrival+32,JSON.stringify({before,after}));
  assert.deepEqual([before.falls,after.falls,before.repairs,after.repairs],[0,0,0,0]);
 }
 assert.ok(recovered>0,'must improve at least one legal browser placement');
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
