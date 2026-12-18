import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createHash} from 'node:crypto';
const sites=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4575'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4576')];
assert.ok(sites.every(x=>x.protocol==='http:'&&['127.0.0.1','localhost'].includes(x.hostname)));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[],rows=[];
try{
 for(const [index,url] of sites.entries()){
  const page=await browser.newPage({viewport:{width:414,height:896},isMobile:true,hasTouch:true});
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__timberDrag={view,lab,clock,grab,reset,step}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html',url).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
  const pick=await page.evaluate(()=>{
   const {view,lab,clock,reset}=window.__timberDrag;
   document.querySelector('#randomize').checked=false;document.querySelector('#seed').value='42';document.querySelector('#arena').value='timber';
   clock.advance=()=>0;reset(true);clock.setPaused(true);
   const p=lab.spawnProp('crate',{x:0,y:2.4,z:-4.8});
   if(!p)throw Error('missing crate');window.__timberBody=p.body;
   lab.collapse();view.sync(lab,1,null);view.camera.position.set(1,3.8,1);view.controls.target.set(0,2.4,-4.8);
   view.controls.update();view.camera.updateMatrixWorld(true);view.scene.updateMatrixWorld(true);
   const b=view.renderer.domElement.getBoundingClientRect(),at=p.body.translation(),c=view.camera.position.clone().set(at.x,at.y,at.z).project(view.camera);
   const cx=Math.round(b.left+(c.x+1)*b.width/2),cy=Math.round(b.top+(1-c.y)*b.height/2);
   const proto=Object.getPrototypeOf(lab.ground),cast=proto.castRay;
   window.__timberRayReads=0;proto.castRay=function(...args){window.__timberRayReads++;return cast.apply(this,args);};
   for(const dx of [0,5,-5,9,-9])for(const dy of [0,5,-5,9,-9]){
    const x=cx+dx,y=cy+dy;if(view.pick(x,y)?.part.body===p.body)return {x,y};
   }
   return null;
  });
  assert.ok(pick);
  const cdp=await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...pick,id:1}]});
  const first=await page.evaluate(()=>window.__timberBody.translation());
  const stamps=[];
  for(const [dx,dy] of [[4,-5],[18,-16],[38,-25],[25,8],[42,19],[58,8]]){
   await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:pick.x+dx,y:pick.y+dy,id:1}]});
   stamps.push(await page.evaluate(()=>{
    const a=window.__timberDrag,d=window.__timberBody;
    for(let n=0;n<12;n++)a.step();
    return {p:d.translation(),q:d.rotation(),held:a.grab.part?.body===d};
   }));
  }
  const raw=await page.evaluate(()=>{
   const {view,lab}=window.__timberDrag,b=view.renderer.domElement.getBoundingClientRect(),trace=[];
   for(let ix=0;ix<=14;ix++)for(let iy=0;iy<=13;iy++){
    view.ray(b.left+b.width*ix/14,b.top+b.height*iy/13);trace.push(view.goalPoint()?.toArray()??null);
   }
   return {reads:window.__timberRayReads,trace,repairs:lab.integrityRepairs};
  });
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  assert.ok(stamps.every(s=>s.held));
  const p=stamps.at(-1).p;assert.ok(Math.hypot(p.x-first.x,p.y-first.y,p.z-first.z)>.15);
  assert.equal(raw.repairs,0);assert.deepEqual(errors,[]);
  const trace=createHash('sha256').update(JSON.stringify([raw.trace,stamps])).digest('hex');
  rows.push({index,reads:raw.reads,trace});
  await page.close();
 }
 const [base,next]=rows;
 assert.equal(base.trace,next.trace);assert.ok(next.reads<base.reads*.6);
 console.log('TIMBER_DRAG_PREFILTER_BROWSER',JSON.stringify(rows));
}finally{await browser.close();}
