import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 for(const touch of [true,false]){
  const page=await browser.newPage(touch?{viewport:{width:393,height:852},isMobile:true,hasTouch:true}:{viewport:{width:1280,height:800}});
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__springTouch={view,lab,clock,grab,step,reset,match:()=>match}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html',base).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  const fire=page.locator('#touch-spring-fire');assert.equal(await fire.isVisible(),false);
  await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
  const pick=await page.evaluate(()=>{
   const {lab,view,match,clock,reset}=window.__springTouch;
   document.querySelector('#randomize').checked=false;document.querySelector('#seed').value='42';document.querySelector('#arena').value='grid';
   clock.advance=()=>0;reset(true);clock.setPaused(true);
   const w=match().spawnLoose('fist',{x:0,y:3,z:0});
   if(!w)throw Error('missing loose Spring Fist');
   window.__wideSpring=w;
   lab.collapse();view.sync(lab,1,null);view.camera.position.set(1,3.8,5.7);view.controls.target.set(0,3,0);
   view.controls.update();view.camera.updateMatrixWorld(true);view.scene.updateMatrixWorld(true);
   const c=view.renderer.domElement.getBoundingClientRect(),p=w.glove.translation(),s=view.camera.position.clone().set(p.x,p.y,p.z).project(view.camera);
   const cx=Math.round(c.left+(s.x+1)*c.width/2),cy=Math.round(c.top+(1-s.y)*c.height/2);
   for(const dx of [0,4,-4,8,-8])for(const dy of [0,4,-4,8,-8]){
    const x=cx+dx,y=cy+dy;if(view.pick(x,y)?.part.body===w.glove)return {x,y};
   }
   return null;
  });
  assert.ok(pick);
  const state=()=>page.evaluate(()=>{
   const {grab,lab,view}=window.__springTouch,w=window.__wideSpring,b=document.querySelector('#touch-spring-fire');
   return {held:grab.part?.body===w.glove,focus:document.activeElement===view.renderer.domElement,shots:w.shots,extension:w.extension,age:w.age,hidden:b.hidden,disabled:b.disabled,label:b.textContent,repairs:lab.integrityRepairs};
  });
  if(touch){
   const cdp=await page.context().newCDPSession(page);
   const primary={...pick,id:1};
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[primary]});
   await fire.waitFor({state:'visible'});
   const before=await state();
   assert.deepEqual([before.held,before.shots,before.disabled,before.label],[true,0,false,'Fire spring']);
   const r=await fire.boundingBox(),secondary={x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2),id:2};
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[primary,secondary]});
   const launched=await state();
   assert.deepEqual([launched.held,launched.focus,launched.shots,launched.disabled,launched.label],[true,true,1,true,'Recharging']);
   await page.evaluate(()=>{const a=window.__springTouch;for(let i=0;i<8;i++)a.step();});
   assert.ok((await state()).extension>.10);
   await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   const after=await state();assert.deepEqual([after.held,after.shots,after.hidden,after.repairs],[false,1,true,0]);
   console.log('TOUCH_SPRING_FIRE_BROWSER',JSON.stringify({before,launched,after}));
  }else{
   await page.mouse.move(pick.x,pick.y);await page.mouse.down();
   assert.deepEqual([(await state()).held,await fire.isVisible()],[true,false]);
   await page.keyboard.press('KeyF');await page.mouse.up();
   const after=await state();assert.deepEqual([after.held,after.shots,after.hidden,after.repairs],[false,1,true,0]);
   console.log('DESKTOP_SPRING_KEY_BROWSER',JSON.stringify(after));
  }
  await page.close();
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
