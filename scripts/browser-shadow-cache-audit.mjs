// Real Three/WebGL shadow-pass counting, pixel comparison against native
// always-update and matched submission timings. Local Chromium only.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir} from 'node:fs/promises';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname)&&!base.username&&!base.password,'local only');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];await mkdir('audit-results',{recursive:true});
try{
 const page=await browser.newPage({viewport:{width:1100,height:780},deviceScaleFactor:1});
 page.setDefaultTimeout(45000);page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.route('**/src/ragdoll-main.ts*',async route=>{
  const response=await route.fetch(),source=await response.text(),anchor='function controls()';
  assert.ok(source.includes(anchor));
  await route.fulfill({response,body:source.replace(anchor,'window.__shadowAudit={view,lab,clock,step,grab,controllers,match:()=>match,Controller:ActiveRagdollController}; '+anchor)});
 });
 await page.goto(new URL('/ragdoll.html?debug=1',base).href,{waitUntil:'networkidle'});
 await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
 await page.evaluate(()=>{document.getElementById('randomize').checked=false;document.getElementById('seed').value='42';});
 await page.locator('#shadows').check();await page.selectOption('#render-quality','100');
 await page.evaluate(()=>{
  const a=window.__shadowAudit,{view}=a,r=view.renderer,shadow=view.sunlight.shadow;
  a.render=view.render.bind(view);view.render=()=>{}; // freeze only RAF-driven drawing, not production render()
  a.now=performance.now();a.binds=0;a.draw=(dt=0)=>{a.now+=dt;a.render(a.now);};
  const real=r.setRenderTarget.bind(r);r.setRenderTarget=(target,...rest)=>{if(target&&target===shadow.map)a.binds++;return real(target,...rest);};
  a.sync=()=>{a.lab.collapse();view.sync(a.lab,1,a.grab.points);};
  a.draw();const gl=r.getContext();
  a.pixels=()=>{const p=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,p);return p;};
  a.compare=()=>{
   shadow.autoUpdate=false;a.draw();const cached=a.pixels();
   shadow.autoUpdate=true;a.draw();const native=a.pixels();shadow.autoUpdate=false;
   let changed=0,max=0;for(let i=0;i<cached.length;i++){const d=Math.abs(cached[i]-native[i]);if(d){changed++;max=Math.max(max,d);}}
   return {changed,max,bytes:cached.length};
  };
  a.window=(mode,n=10)=>{
   shadow.autoUpdate=mode==='native';a.draw();gl.finish();const start=a.binds,t=performance.now(),samples=[];
   for(let i=0;i<n;i++){const t0=performance.now();a.draw();gl.finish();samples.push(performance.now()-t0);}
   const elapsed=performance.now()-t;shadow.autoUpdate=false;
   return {mode,n,binds:a.binds-start,elapsed,mean:elapsed/n,samples};
  };
 });
 const reset=async(arena)=>{await page.selectOption('#arena',arena);await page.locator('#reset').click();await page.waitForFunction(a=>window.__shadowAudit.lab.arena===a&&window.__shadowAudit.view.arena===a&&window.__shadowAudit.clock.paused,arena);await page.evaluate(()=>{const a=window.__shadowAudit;a.sync();a.draw();});};
 const actual=async(label,action,expect)=>{
  const result=await page.evaluate(async({label,action})=>{
   const a=window.__shadowAudit,{view,lab,step}=a,start=a.binds;
   if(action==='camera'){view.camera.position.x+=2;view.controls.update();}
   if(action==='step'){step();a.sync();}
   if(action==='moving-prop'){const p=lab.props[0],x=p.body.translation();p.body.setTranslation({x:x.x+.35,y:x.y+.15,z:x.z},true);a.sync();}
   if(action==='remove-prop'){lab.removeProp(lab.props[0]);a.sync();}
   if(action==='spawn-prop'){lab.spawnProp('crate',{x:0,y:1,z:0});a.sync();}
   if(action==='release'){if(!lab.destruction.releaseLogs(lab))throw Error('release fixture');}
   a.draw(action==='release'?16.67:0);const refreshes=a.binds-start;
   return {label,refreshes,parity:a.compare(),size:[view.renderer.domElement.width,view.renderer.domElement.height],props:lab.props.length,units:lab.dummyCount};
  },{label,action});
  console.log('SHADOW_TRANSITION',JSON.stringify(result));assert.equal(result.parity.changed,0,label+' stale shadow pixel mismatch');assert.equal(result.refreshes,expect,label+' shadow target binds');return result;
 };
 await reset('timber');
 const env=await page.evaluate(()=>{
  const a=window.__shadowAudit,r=a.view.renderer,gl=r.getContext(),info=gl.getExtension('WEBGL_debug_renderer_info');
  return {renderer:info?gl.getParameter(info.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),ratio:r.getPixelRatio(),buffer:[r.domElement.width,r.domElement.height],shadowSize:a.view.sunlight.shadow.mapSize.toArray()};
 });console.log('SHADOW_ENV',JSON.stringify(env));
 const measure=async(label)=>{
  const result=await page.evaluate(label=>{const a=window.__shadowAudit;return {label,parity:a.compare(),windows:['native','cache','cache','native'].map(mode=>a.window(mode))};},label);
  console.log('SHADOW_STATIC_WINDOWS',JSON.stringify(result));assert.equal(result.parity.changed,0);
  for(const w of result.windows)assert.equal(w.binds,w.mode==='native'?w.n:0,label+' actual shadow pass count');
  return result;
 };
 await measure('timber-paused');await actual('camera-only','camera',0);
 await actual('prop-pose','moving-prop',1);await actual('prop-removed','remove-prop',1);await actual('prop-added','spawn-prop',1);
 // Rope release changes visible caster hierarchy and animated transparent
 // pieces; each active recoil frame must retain native shadow parity.
 await reset('timber');await actual('rope-release','release',1);
 for(let i=0;i<4;i++){const s=await page.evaluate(()=>{const a=window.__shadowAudit,t=a.binds;a.draw(50);return {binds:a.binds-t,parity:a.compare()};});assert.equal(s.binds,1);assert.equal(s.parity.changed,0);}
 const ropeSettled=await page.evaluate(()=>{const a=window.__shadowAudit;for(let i=0;i<20;i++)a.draw(50);const t=a.binds;a.draw();return {binds:a.binds-t,parity:a.compare()};});
 console.log('SHADOW_ROPE_SETTLED',JSON.stringify(ropeSettled));assert.equal(ropeSettled.binds,0);assert.equal(ropeSettled.parity.changed,0);
 // Actual solver movement / fracture / debris geometry in production sync.
 const moving=await page.evaluate(()=>{
  const a=window.__shadowAudit,{lab,step}=a,records=[];
  for(let i=0;i<12;i++){for(let k=0;k<8;k++)step();a.sync();const t=a.binds;a.draw();records.push({tick:lab.simulationTick,binds:a.binds-t,parity:a.compare()});}
  return records;
 });console.log('SHADOW_REAL_ROLL',JSON.stringify(moving));assert.ok(moving.some(x=>x.binds===1));assert.ok(moving.every(x=>x.parity.changed===0));
 await reset('grid');await measure('grid-empty');
 await page.evaluate(()=>{
  const a=window.__shadowAudit,{lab,controllers,match,Controller}=a;
  for(let i=0;i<6;i++){const id=lab.addDummyAt({x:(i%2?1:-1)*1.5,y:0,z:-2+Math.floor(i/2)*2},0,42+i,i%2?'red':'blue');if(id===null)throw Error('fighter fixture');controllers[id]=new Controller(lab,id);match().addFighter(id);if(i===0)match().equipThunder(id);if(i===1)match().equipFist(id);}
  a.sync();a.draw();
 });
 await measure('six-fighters-paused');
 const battle=await page.evaluate(()=>{const a=window.__shadowAudit,r=[];for(let i=0;i<8;i++){for(let k=0;k<4;k++)a.step();a.sync();const t=a.binds;a.draw();r.push({tick:a.lab.simulationTick,binds:a.binds-t,parity:a.compare()});}return r;});
 console.log('SHADOW_MOVING_BATTLE',JSON.stringify(battle));assert.ok(battle.every(x=>x.binds===1&&x.parity.changed===0));
 // Same user-visible checkbox as normal mode; shadow off must never render
 // shadow target, on must refresh first frame and reuse stable map thereafter.
 await page.locator('#shadows').uncheck();
 const off=await page.evaluate(()=>{const a=window.__shadowAudit,t=a.binds;a.draw();a.draw();return {binds:a.binds-t,enabled:a.view.renderer.shadowMap.enabled};});assert.deepEqual(off,{binds:0,enabled:false});
 await page.locator('#shadows').check();
 const on=await page.evaluate(()=>{const a=window.__shadowAudit,t=a.binds;a.draw();const first=a.binds-t;a.draw();return {first,second:a.binds-t-first,parity:a.compare()};});
 console.log('SHADOW_TOGGLE',JSON.stringify(on));assert.equal(on.first,1);assert.equal(on.second,0);assert.equal(on.parity.changed,0);
 await reset('timber');await measure('timber-reset');await page.locator('#viewport canvas').screenshot({path:'audit-results/shadow-cache-timber.png'});
 // Normal live mode: RAF and actual simulation continue. Verify meaningful
 // reduction when an empty arena is truly static, not a paused-only trick.
 await page.evaluate(()=>{const a=window.__shadowAudit;a.view.render=a.render;});
 await page.goto(new URL('/ragdoll.html',base).href,{waitUntil:'networkidle'});await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
 await page.selectOption('#arena','grid');await page.locator('#shadows').check();
 const live=await page.evaluate(async()=>{
  const {view,clock}=window.__shadowAudit,r=view.renderer,shadow=view.sunlight.shadow,real=r.setRenderTarget.bind(r);let binds=0;
  r.setRenderTarget=(t,...rest)=>{if(t&&t===shadow.map)binds++;return real(t,...rest);};
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));const start=binds,tick=clock.ticks;
  for(let i=0;i<12;i++)await new Promise(resolve=>requestAnimationFrame(resolve));
  return {binds:binds-start,tickBefore:tick,tickAfter:clock.ticks,paused:clock.paused};
 });console.log('SHADOW_LIVE_STATIC',JSON.stringify(live));assert.equal(live.paused,false);assert.ok(live.tickAfter>live.tickBefore);assert.equal(live.binds,0);
 assert.deepEqual(errors,[]);console.log('SHADOW_CACHE_AUDIT_OK');
}finally{await browser.close();}
