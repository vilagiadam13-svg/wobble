import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const urls=[process.env.BASELINE_AUDIT_URL,process.env.AUDIT_URL].map(x=>new URL(x));
assert.ok(urls.every(u=>u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const results=[];
try{
 for(const base of urls){
  const page=await browser.newPage({viewport:{width:1366,height:900}}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__eyeAudit={view,lab,clock,step,place,selectKind,controllers,match:()=>match}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',base).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  results.push(await page.evaluate(()=>{
   const {view,lab,clock,step,place,selectKind,controllers,match}=window.__eyeAudit;
   clock.advance=()=>0;
   document.querySelector('#randomize').checked=false;document.querySelector('#seed').value='42';
   document.querySelector('#arena').value='grid';
   document.querySelector('#reset').click();clock.setPaused(true);
   document.querySelector('#team-red').click();selectKind('plain');
   for(let i=0;i<16;i++)place({x:(i%4-1.5)*2.7,y:0,z:(Math.floor(i/4)-1.5)*2.7},0);
   if(lab.dummyCount!==16)throw Error('fixture placement failed: '+lab.dummyCount);
   const p=Object.getPrototypeOf(lab.get('head').body),translation=p.translation,rotation=p.rotation,old=lab.updateFaces.bind(lab);
   let inside=false,reads=0;
   p.translation=function(){if(inside)reads++;return translation.call(this);};
   p.rotation=function(){if(inside)reads++;return rotation.call(this);};
   lab.updateFaces=()=>{inside=true;try{return old();}finally{inside=false;}};
   const frames=[];
   try{
    for(let i=0;i<120;i++){
     if(i===46){match().fighters[2].hp=0;controllers[2].goLimp();}
     clock.singleStep(step);
     if(i%4===0)frames.push([...lab.faces].map(([k,f])=>[k,f.x,f.y,f.age,f.death?.age??null]));
    }
   }finally{p.translation=translation;p.rotation=rotation;lab.updateFaces=old;}
   view.camera.position.set(1.2,3.8,9);view.controls.target.set(.2,1.1,1.6);view.controls.update();
   view.setHealth(match().health);view.sync(lab,1,null);view.renderer.render(view.scene,view.camera);
   return {reads,frames,repairs:lab.integrityRepairs,png:view.renderer.domElement.toDataURL(),draws:view.renderer.info.render.calls};
  }));
  assert.deepEqual(errors,[]);await page.close();
 }
 const [a,b]=results;
 assert.ok(a.reads>=3500,a.reads);assert.equal(b.reads,0);assert.deepEqual(a.frames,b.frames);
 assert.equal(a.png,b.png,'matched eye scene framebuffer');assert.equal(a.draws,b.draws);assert.equal(a.repairs,0);assert.equal(b.repairs,0);
 console.log('FACE_POSE_REUSE_BROWSER_OK',JSON.stringify({before:a.reads,after:b.reads,recordedFrames:a.frames.length,draws:a.draws,repairs:b.repairs}));
}finally{await browser.close();}
