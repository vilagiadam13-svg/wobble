import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const urls=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4648'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4649')];
assert.ok(urls.every(u=>u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&!u.username&&!u.password));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const rows=[],compareWorking=process.env.AUDIT_REQUIRE_BOTH==='1';
try{
 for(const [touch,seed] of [[false,42],[true,167]])for(const [version,url] of urls.entries()){
  const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.addInitScript(seed=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'timber',randomize:false,seed:(seed-2654435761)>>>0,'render-quality':'50',ffa:false})),seed);
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,step,controllers,audio,match:()=>match}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',url).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  const press=s=>touch?page.locator(s).tap():page.locator(s).click();
  await press('#audio-toggle');
  await page.waitForFunction(()=>window.__audit.audio.active&&window.__audit.audio.fixed.ready('contact-details'));
  await page.evaluate(()=>{window.__audit.clock.advance=()=>0;window.__audit.clock.setPaused(true);});
  async function place(which,x,z,elevated,turns){
   await press(which);
   if(touch)for(let i=0;i<turns;i++)await press('#place-right');
   await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
   const pt=await page.evaluate(({x,z,elevated})=>{
    const {view,lab}=window.__audit,y=elevated?lab.supportHeight(x,z,4):lab.groundHeight(x,z);
    view.controls.target.set(x,y,z);view.camera.position.set(x+.1,y+7.8,z+.85);
    view.controls.update();view.camera.updateMatrixWorld(true);
    const r=view.renderer.domElement.getBoundingClientRect(),v=view.camera.position.clone().set(x,y,z).project(view.camera);
    return {x:r.left+(v.x+1)*r.width/2,y:r.top+(1-v.y)*r.height/2};
   },{x,z,elevated});
   if(touch)await page.touchscreen.tap(pt.x,pt.y);
   else{await page.mouse.click(pt.x,pt.y);for(let i=0;i<turns;i++)await page.keyboard.press('KeyE');await page.keyboard.press('KeyF');}
  }
  await press('#team-red');
  await place('#add-dummy',13.8,-7.4,true,5);
  await page.waitForFunction(()=>window.__audit.lab.dummyCount===1);
  await press('#team-blue');
  await place('#add-dummy',0,-6,false,0);
  await page.waitForFunction(()=>window.__audit.lab.dummyCount===2);
  await press('#mode-grab');
  await page.evaluate(()=>{const a=window.__audit;for(let i=0;i<55;i++)a.step();});
  await place('#spawn-bat',15.1,-7.1,true,6);
  await page.waitForFunction(()=>window.__audit.lab.weapons.size===1);
  await press('#mode-grab');
  await page.locator('#ffa').check();
  const proof=await page.evaluate(()=>{
   const {lab,clock,step,match,controllers,audio,view}=window.__audit,m=match(),p=lab.get('pelvis',0).body,bat=[...lab.weapons.values()][0],c=controllers[0];
   const p0=p.translation(),q0=bat.body.translation(),a0=lab.supportHeight(p0.x,p0.z,p0.y-.45),b0=lab.supportHeight(q0.x,q0.z,q0.y+.12);
   view.camera.position.set(13.3,6.6,-4.3);view.controls.target.set(14.55,3.8,-7.25);view.controls.update();audio.listener(view.camera.position,view.controls.target);
   const sound=[],oldPlay=audio.prop.bind(audio),oldTake=audio.option.bind(audio);let take=null;
   audio.option=(...args)=>{const a=oldTake(...args);if(a)take=a.take;return a;};
   audio.prop=(kind,point,amount,object,...rest)=>{
    take=null;const ok=oldPlay(kind,point,amount,object,...rest);
    if(ok&&kind==='pickup'&&object===bat.body.handle)sound.push({cue:kind,id:take?.id,bank:take?.bank});
    return ok;
   };
   let claimed=0,under=0,own=0,falls=0,last=c.state,mounted=0;
   for(let i=0;i<750;i++){
    clock.singleStep(step);
    if(m.pickupClaims.get(0)===bat)claimed++;
    if(m.pickupClaims.get(1)===bat)under++;
    if(c.state==='fallen'&&last!=='fallen')falls++;
    last=c.state;
    const pos=p.translation();
    if(pos.y>=a0+.65)own++;
    if(bat.joint&&bat.owner===0){mounted=lab.simulationTick;for(let t=0;t<3;t++)clock.singleStep(step);break;}
   }
   view.sync(lab,1,null);view.render(performance.now());
   return {p0,q0,a0,b0,claimed,under,own,falls,mounted,sound,arm:bat.joint?.isValid()??false,pickups:m.pickups,repairs:lab.integrityRepairs,body:bat.body.isValid()};
  });
  assert.equal(proof.a0,3.25);assert.equal(proof.b0,3.25);
  assert.equal(proof.repairs,0);
  if(version||compareWorking){
   assert.ok(proof.mounted&&proof.arm&&proof.pickups===1&&proof.body,JSON.stringify(proof));
   assert.ok(proof.claimed>0&&proof.under===0&&proof.falls===0,JSON.stringify(proof));
   assert.equal(proof.sound.length,1);assert.equal(proof.sound[0].bank,'contact-details');assert.ok(proof.sound[0].id?.startsWith('pickup-'));
   if(version){const old=rows.at(-1);assert.deepEqual(proof.p0,old.p0);assert.deepEqual(proof.q0,old.q0);}
  }else assert.equal(proof.mounted,0,JSON.stringify(proof));
  assert.deepEqual(errors,[]);
  console.log('GALLERY_GEAR_PICKUP_BROWSER_OK',JSON.stringify({touch,version,seed,...proof}));rows.push(proof);await page.close();
 }
}finally{await browser.close();}
