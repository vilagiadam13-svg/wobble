import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const origin=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(origin.protocol==='http:'&&['127.0.0.1','localhost'].includes(origin.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 for(const [kind,direction] of [['crate','left'],['block','right']]){
  const page=await browser.newPage({viewport:{width:393,height:852},isMobile:true,hasTouch:true});
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__touchRotate={view,lab,clock,grab,reset,step}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?',origin).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  const rotate=page.locator('#touch-prop-'+direction);
  assert.equal(await rotate.isVisible(),false);
  await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
  const pick=await page.evaluate(kind=>{
   const {lab,view,grab,clock,reset}=window.__touchRotate;
   document.querySelector('#randomize').checked=false;document.querySelector('#seed').value='42';document.querySelector('#arena').value='grid';
   clock.advance=()=>0;reset(true);clock.setPaused(true);lab.setGravity(0);
   const p=lab.spawnProp(kind,{x:0,y:2.1,z:0});
   if(!p)throw Error('missing loose prop');
   window.__rotateBody=p.body;
   window.__rotatePresses=[];
   const old=grab.rotateHeld.bind(grab);
   grab.rotateHeld=(axis,angle)=>{window.__rotatePresses.push(angle);return old(axis,angle);};
   lab.collapse();view.sync(lab,1,null);view.camera.position.set(1,3.8,5.7);view.controls.target.set(0,2.1,0);
   view.controls.update();view.camera.updateMatrixWorld(true);view.scene.updateMatrixWorld(true);
   const b=view.renderer.domElement.getBoundingClientRect(),at=p.body.translation(),c=view.camera.position.clone().set(at.x,at.y,at.z).project(view.camera);
   const cx=Math.round(b.left+(c.x+1)*b.width/2),cy=Math.round(b.top+(1-c.y)*b.height/2);
   for(const dx of [0,5,-5,9,-9])for(const dy of [0,5,-5,9,-9]){
    const x=cx+dx,y=cy+dy;if(view.pick(x,y)?.part.body===p.body)return {x,y};
   }
   return null;
  },kind);
  assert.ok(pick);
  const cdp=await page.context().newCDPSession(page);
  const primary={...pick,id:1};
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[primary]});
  await rotate.waitFor({state:'visible'});
  const before=await page.evaluate(()=>window.__rotateBody.rotation());
  const r=await rotate.boundingBox(),secondary={x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2),id:2};
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[primary,secondary]});
  const result=await page.evaluate(before=>{
   const a=window.__touchRotate;
   for(let n=0;n<65;n++)a.step();
   const q=window.__rotateBody.rotation(),dot=before.x*q.x+before.y*q.y+before.z*q.z+before.w*q.w;
   return {angle:2*Math.acos(Math.min(1,Math.abs(dot))),held:a.grab.part?.body===window.__rotateBody,
    presses:[...window.__rotatePresses],focus:document.activeElement===a.view.renderer.domElement,repairs:a.lab.integrityRepairs};
  },before);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  assert.equal(await rotate.isVisible(),false);
  assert.deepEqual(result.presses,[(direction==='left'?-1:1)*Math.PI/12]);
  assert.ok(result.held&&result.focus&&result.angle>.13&&result.angle<.65,JSON.stringify(result));assert.equal(result.repairs,0);
  console.log('TOUCH_PROP_ROTATE_BROWSER',JSON.stringify({kind,direction,...result}));
  await page.close();
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
