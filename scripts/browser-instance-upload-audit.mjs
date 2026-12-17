// #88 actual WebGL instance uploads, same physical pose and renderer.
// The native control suppresses ranges on the very same attributes;
// production CPU arrays, draw counts, shadow quality and geometry stay fixed.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname)&&!base.username&&!base.password);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const report={scenes:[],notes:['Actual gl.bufferSubData arguments, warm buffers only.','Native full upload control suppresses update ranges, without changing CPU geometry.','Fixture KOs use the production defeat helper. Not a hardware FPS estimate.']};
await mkdir('audit-results',{recursive:true});const save=()=>writeFile('audit-results/instance-upload.json',JSON.stringify(report,null,2)+'\n');
try{
 const page=await browser.newPage({viewport:{width:1100,height:780},deviceScaleFactor:1}),errors=[];
 page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.route('**/src/ragdoll-main.ts*',async route=>{
  const response=await route.fetch(),source=await response.text(),anchor='function controls()';assert.ok(source.includes(anchor));
  await route.fulfill({response,body:source.replace(anchor,'window.__uploadAudit={view,lab,clock,step,controllers,match:()=>match,Controller:ActiveRagdollController}; '+anchor)});
 });
 await page.goto(new URL('/ragdoll.html?debug=1',base).href,{waitUntil:'networkidle'});await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
 await page.evaluate(()=>{
  const a=window.__uploadAudit,{view}=a,r=view.renderer,gl=r.getContext();
  a.render=view.render.bind(view);view.render=()=>{};a.now=performance.now();a.draw=()=>a.render(a.now);
  a.entries=()=>[...Object.entries(view.batches),['armJoints',view.armJoints],['anchors',view.dots]].flatMap(([name,m])=>[['matrix',m.instanceMatrix],['color',m.instanceColor]].filter(([,at])=>!!at).map(([field,at])=>({name:name+'.'+field,at,count:m.count,visible:m.visible})));
  const originals=new WeakMap();
  a.set=partial=>{
   for(const {at} of a.entries()){if(!originals.has(at))originals.set(at,at.addUpdateRange);at.addUpdateRange=partial?originals.get(at):()=>{};}
  };
  a.sync=()=>{a.lab.collapse();view.setHealth(a.match().health);view.lastCount=-1;view.sync(a.lab,1,null);};
  let capture=null;const original=gl.bufferSubData.bind(gl);
  gl.bufferSubData=(target,offset,array,...args)=>{
   if(capture&&capture.arrays.has(array)){
    const label=capture.arrays.get(array),length=args.length>=2?args[1]:array.length,bytes=length*array.BYTES_PER_ELEMENT;
    capture.calls.push({label,offset,srcOffset:args[0]??0,length,bytes});
   }
   return original(target,offset,array,...args);
  };
  a.sample=partial=>{
   a.set(partial);a.sync();const entries=a.entries(),arrays=new Map(entries.map(e=>[e.at.array,e.name]));
   capture={arrays,calls:[]};a.draw();const calls=capture.calls;capture=null;
   const pixels=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
   const attrs=entries.map(e=>({label:e.name,count:e.count,capacity:e.at.count,itemSize:e.at.itemSize,bytes:e.at.array.BYTES_PER_ELEMENT,visible:e.visible}));
   return {pixels,attrs,calls,total:calls.reduce((n,x)=>n+x.bytes,0),draws:r.info.render.calls,triangles:r.info.render.triangles};
  };
  a.compare=()=>{
   // Warm all current attributes before measuring real sub-updates.
   a.set(true);a.sync();a.draw();a.sync();a.draw();
   const native=a.sample(false),partial=a.sample(true);let changed=0,nonuniform=0;
   for(let i=0;i<native.pixels.length;i++){if(native.pixels[i]!==partial.pixels[i])changed++;if(native.pixels[i]!==native.pixels[i%4])nonuniform++;}
   const strip=({pixels,...rest})=>rest;
   return {changed,nonuniform,bytes:native.pixels.length,native:strip(native),partial:strip(partial)};
  };
 });
 const reset=async arena=>{await page.selectOption('#arena',arena);await page.locator('#reset').click();await page.waitForFunction(a=>window.__uploadAudit.lab.arena===a&&window.__uploadAudit.view.arena===a&&window.__uploadAudit.clock.paused,arena);await page.locator('#shadows').check();};
 const check=(p,label,expectReduction=true)=>{
  assert.ok(p.nonuniform>100,label+' nonblank');assert.equal(p.changed,0,label+' exact pixels');assert.equal(p.native.draws,p.partial.draws);assert.equal(p.native.triangles,p.partial.triangles);
  for(const c of p.partial.calls){const a=p.partial.attrs.find(x=>x.label===c.label);assert.ok(a);assert.equal(c.offset,0);assert.equal(c.srcOffset,0);assert.equal(c.bytes,a.count*a.itemSize*a.bytes,label+' exact active bytes '+c.label);}
  for(const c of p.native.calls){const a=p.native.attrs.find(x=>x.label===c.label);assert.ok(a);assert.equal(c.bytes,a.capacity*a.itemSize*a.bytes,label+' native capacity bytes '+c.label);}
  if(expectReduction){assert.ok(p.native.total>0&&p.partial.total>0,label+' actual subdata');assert.ok(p.partial.total<p.native.total,label+' reduction');}
 };
 for(const arena of ['grid','timber']){
  await reset(arena);
  const result=await page.evaluate(()=>{
   const a=window.__uploadAudit,{lab,view,step,Controller,controllers}=a,m=a.match();
   document.getElementById('remove-corpses').checked=false;
   const spawn=(x,z,index,isDead)=>{
    const team=index%2?'blue':'red',id=lab.addDummyAt({x,y:lab.groundHeight(x,z),z},0,42+index,team);if(id===null)throw Error('spawn');
    controllers[id]=new Controller(lab,id);m.addFighter(id);if(isDead){m.fighters[id].hp=0;m.defeat(id,controllers);}return id;
   };
   const dead=[];for(let i=0;i<8;i++)dead.push(spawn(i%2?-1.5:1.5,(Math.floor(i/2)-1.5)*3,i,true));
   for(let i=0;i<180;i++)step();
   const living=[];for(let i=0;i<7;i++)living.push(spawn(i%2?-5:5,(Math.floor(i/2)-1.5)*2,8+i,false));
   m.equipThunder(living[0]);m.equipFist(living[1]);view.camera.position.set(12,13,18);view.controls.target.set(0,1,0);view.controls.update();
   const initial={units:lab.dummyCount,living:m.living,dead:lab.limpUnits.size};const mixed=a.compare();
   view.setAnchors(true);const anchors=a.compare();view.setAnchors(false);
   view.selected=lab.get('head',living[0]);const selected=a.compare();view.selected=null;
   for(const id of dead)if(!lab.removeDummy(id))throw Error('retire corpse fixture');
   const shrunk={units:lab.dummyCount,parity:a.compare()};
   const reused=spawn(-3,4,91,false);const grew={units:lab.dummyCount,reused,parity:a.compare()};
   // Real step after slot reuse, followed by two syncs before a single draw.
   for(let i=0;i<4;i++)step();a.sync();a.sync();const moved=a.compare();
   return {initial,mixed,anchors,selected,shrunk,grew,moved};
  });
  assert.deepEqual(result.initial,{units:15,living:7,dead:8});assert.equal(result.shrunk.units,7);assert.equal(result.grew.units,8);assert.ok(result.grew.reused<8);
  report.scenes.push({arena,...result});await save();
  for(const label of ['mixed','anchors','selected','moved'])check(result[label],arena+' '+label);
  check(result.shrunk.parity,arena+' shrink');check(result.grew.parity,arena+' reuse');
  console.log('INSTANCE_UPLOAD_WINDOW',JSON.stringify({arena,...result}));
 }
 await reset('grid');const after=await page.evaluate(()=>{const a=window.__uploadAudit;return {units:a.lab.dummyCount,parity:a.compare()};});
 check(after.parity,'reset',false);assert.equal(after.units,0);assert.equal(after.parity.partial.total,0);assert.deepEqual(errors,[]);
 console.log('INSTANCE_UPLOAD_AUDIT_OK',JSON.stringify(after));
}finally{await save();await browser.close();}
