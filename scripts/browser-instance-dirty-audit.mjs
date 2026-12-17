// #88 exact dirty matrix optimization versus the already approved active
// prefix upload. Same Three renderer, same CPU arrays, actual GL subdata.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname)&&!base.username&&!base.password);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const report={scenes:[],notes:['Baseline is the verified active prefix, not old full-capacity upload.','Only matrix writes/dirty ranges switch; colors unchanged.','Frozen and interpolated real solver snapshots, not device FPS.']};
await mkdir('audit-results',{recursive:true});const save=()=>writeFile('audit-results/instance-dirty.json',JSON.stringify(report,null,2)+'\n');
try{
 const page=await browser.newPage({viewport:{width:1100,height:780},deviceScaleFactor:1}),errors=[];
 page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.route('**/src/ragdoll-main.ts*',async route=>{
  const response=await route.fetch(),source=await response.text(),anchor='function controls()';assert.ok(source.includes(anchor));
  await route.fulfill({response,body:source.replace(anchor,'window.__dirtyAudit={view,lab,clock,step,controllers,match:()=>match,Controller:ActiveRagdollController}; '+anchor)});
 });
 await page.route('**/src/ragdoll-view.ts*',async route=>{
  const response=await route.fetch();let source=await response.text();
  const pairs=[
   ['writeChangedMatrix(m.instanceMatrix,i,this.tmp.matrix.elements)','(globalThis.__prefixControl?m.setMatrixAt(i,this.tmp.matrix):writeChangedMatrix(m.instanceMatrix,i,this.tmp.matrix.elements))'],
   ['flushChangedMatrices(m.instanceMatrix)','(globalThis.__prefixControl?markActiveInstances(m.instanceMatrix,m.count):flushChangedMatrices(m.instanceMatrix))'],
   ['writeChangedMatrix(this.armJoints.instanceMatrix,jointCount,this.tmp.matrix.elements)','(globalThis.__prefixControl?this.armJoints.setMatrixAt(jointCount,this.tmp.matrix):writeChangedMatrix(this.armJoints.instanceMatrix,jointCount,this.tmp.matrix.elements))'],
   ['flushChangedMatrices(this.armJoints.instanceMatrix)','(globalThis.__prefixControl?markActiveInstances(this.armJoints.instanceMatrix,jointCount):flushChangedMatrices(this.armJoints.instanceMatrix))'],
   ['writeChangedMatrix(this.dots.instanceMatrix,i,this.tmp.matrix.elements)','(globalThis.__prefixControl?this.dots.setMatrixAt(i,this.tmp.matrix):writeChangedMatrix(this.dots.instanceMatrix,i,this.tmp.matrix.elements))'],
   ['flushChangedMatrices(this.dots.instanceMatrix)','(globalThis.__prefixControl?markActiveInstances(this.dots.instanceMatrix,i):flushChangedMatrices(this.dots.instanceMatrix))']
  ];
  for(const [a,b] of pairs){
   // Vite serves esbuild-formatted JS, not the original compact TS.
   const tokens=a.match(/[A-Za-z_$][\w$]*|[^\s]/g);
   const escaped=tokens.map(t=>/^[A-Za-z_][A-Za-z_0-9]*$/.test(t)?t:'\\'+t);
   const pattern=new RegExp(escaped.join('\\s*'),'g');
   const matches=[...source.matchAll(pattern)];assert.equal(matches.length,1,a+' (served JS)');
   source=source.replace(pattern,()=>b);
  }
  await route.fulfill({response,body:source});
 });
 await page.goto(new URL('/ragdoll.html?debug=1',base).href,{waitUntil:'networkidle'});await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
 await page.evaluate(()=>{
  const a=window.__dirtyAudit,{view}=a,r=view.renderer,gl=r.getContext();
  a.set=prefix=>{globalThis.__prefixControl=prefix;};
  a.render=view.render.bind(view);view.render=()=>{};a.now=performance.now();a.draw=()=>a.render(a.now);
  a.sync=(alpha=1)=>{view.setHealth(a.match().health);view.sync(a.lab,alpha,null);};
  a.matrices=()=>[...Object.entries(view.batches),['armJoints',view.armJoints],['anchors',view.dots]].map(([name,m])=>({name,array:m.instanceMatrix.array,attribute:m.instanceMatrix,count:m.count,visible:m.visible}));
  a.ranges=()=>a.matrices().map(({name,attribute,count,visible})=>({name,count,visible,version:attribute.version,ranges:attribute.updateRanges.map(x=>({...x}))}));
  let capture=null;const original=gl.bufferSubData.bind(gl);
  gl.bufferSubData=(target,offset,array,...args)=>{
   if(capture&&capture.arrays.has(array))capture.bytes+=(args.length>=2?args[1]:array.length)*array.BYTES_PER_ELEMENT;
   return original(target,offset,array,...args);
  };
  a.capture=()=>{
   const before=a.ranges();capture={arrays:new Set(a.matrices().map(x=>x.array)),bytes:0};a.draw();const uploaded=capture.bytes;capture=null;const after=a.ranges();
   const pixels=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
   return {pixels,uploaded,draws:r.info.render.calls,triangles:r.info.render.triangles,before,after};
  };
  a.compare=(alphas)=>{
   // Give both controls the same alpha-zero starting GPU state and shadow history.
   const warm=()=>{a.set(true);view.shadowInvalidation.invalidate();view.sunlight.shadow.needsUpdate=true;a.sync(0);a.draw();a.sync(0);a.draw();};
   warm();a.set(false);for(const alpha of alphas)a.sync(alpha);const dirty=a.capture();
   warm();a.set(true);for(const alpha of alphas)a.sync(alpha);const prefix=a.capture();
   let changed=0,nonuniform=0;for(let i=0;i<dirty.pixels.length;i++){if(dirty.pixels[i]!==prefix.pixels[i])changed++;if(dirty.pixels[i]!==dirty.pixels[i%4])nonuniform++;}
   const strip=({pixels,...rest})=>rest;
   a.set(false);
   return {changed,nonuniform,bytes:dirty.pixels.length,dirty:strip(dirty),prefix:strip(prefix)};
  };
  a.timing=(prefix,alphas)=>{
   a.set(prefix);const sync=[],render=[];
   for(let i=0;i<alphas.length;i++){let t=performance.now();a.sync(alphas[i]);sync.push(performance.now()-t);t=performance.now();a.draw();render.push(performance.now()-t);}
   return {prefix,sync,render};
  };
 });
 const reset=async arena=>{await page.selectOption('#arena',arena);await page.locator('#reset').click();await page.waitForFunction(a=>window.__dirtyAudit.lab.arena===a&&window.__dirtyAudit.view.arena===a&&window.__dirtyAudit.clock.paused,arena);await page.locator('#shadows').check();};
 const check=(p,label)=>{assert.ok(p.nonuniform>100,label+' nonblank');assert.equal(p.changed,0,label+' exact pixels');assert.equal(p.dirty.draws,p.prefix.draws);assert.equal(p.dirty.triangles,p.prefix.triangles);assert.ok(p.dirty.uploaded<=p.prefix.uploaded,label+' no greater upload');};
 for(const arena of ['grid','timber']){
  await reset(arena);
  const result=await page.evaluate(()=>{
   const a=window.__dirtyAudit,{lab,view,step,Controller,controllers}=a,m=a.match();
   document.getElementById('remove-corpses').checked=false;
   const spawn=(x,z,index,isDead)=>{
    const team=index%2?'blue':'red',id=lab.addDummyAt({x,y:lab.groundHeight(x,z),z},0,42+index,team);if(id===null)throw Error('spawn');
    controllers[id]=new Controller(lab,id);m.addFighter(id);if(isDead){m.fighters[id].hp=0;m.defeat(id,controllers);}return id;
   };
   const dead=[];for(let i=0;i<8;i++)dead.push(spawn(i%2?-1.5:1.5,(Math.floor(i/2)-1.5)*3,i,true));
   for(let i=0;i<180;i++)step();
   const living=[];for(let i=0;i<7;i++)living.push(spawn(i%2?-5:5,(Math.floor(i/2)-1.5)*2,8+i,false));
   m.equipThunder(living[0]);m.equipFist(living[1]);view.camera.position.set(12,13,18);view.controls.target.set(0,1,0);view.controls.update();
   const initial={units:lab.dummyCount,living:m.living,dead:lab.limpUnits.size};lab.collapse();const rest=a.compare([1,1]);
   for(let i=0;i<16;i++)step();
   const move=a.compare([.23,.81,1]);view.setAnchors(true);const anchors=a.compare([.13,.77]);view.setAnchors(false);
   const movingAlphas=Array.from({length:24},(_,i)=>(i%8)/7),frozenAlphas=Array(24).fill(1);
   const movingTiming=[true,false,false,true].map(prefix=>a.timing(prefix,movingAlphas));
   lab.collapse();const restTiming=[true,false,false,true].map(prefix=>a.timing(prefix,frozenAlphas));
   a.set(true);a.sync(1);a.draw();for(const id of dead)if(!lab.removeDummy(id))throw Error('retire corpse fixture');
   a.set(false);a.sync(1);const shrinkDirty=a.capture();a.set(true);a.sync(1);const shrinkPrefix=a.capture();
   const shrinkEqual=shrinkDirty.pixels.every((x,i)=>x===shrinkPrefix.pixels[i]);const reused=spawn(-3,4,91,false);
   a.set(false);a.sync(1);a.sync(1);const reuseDirty=a.capture();a.set(true);a.sync(1);const reusePrefix=a.capture();
   const reuseEqual=reuseDirty.pixels.every((x,i)=>x===reusePrefix.pixels[i]);a.set(false);
   return {initial,rest,move,anchors,movingTiming,restTiming,shrinkEqual,reuseEqual,reused,units:lab.dummyCount};
  });
  assert.deepEqual(result.initial,{units:15,living:7,dead:8});assert.equal(result.units,8);assert.ok(result.reused<8);
  report.scenes.push({arena,...result});await save();console.log('INSTANCE_DIRTY_WINDOW',JSON.stringify({arena,...result}));
  for(const label of ['rest','move','anchors'])check(result[label],arena+' '+label);
  assert.equal(result.rest.dirty.uploaded,0,'stationary matrix upload must be zero');assert.ok(result.rest.prefix.uploaded>0);
  assert.ok(result.shrinkEqual&&result.reuseEqual,'actual shrink/reuse pixels');
 }
 await reset('grid');const after=await page.evaluate(()=>{const a=window.__dirtyAudit;return {units:a.lab.dummyCount,parity:a.compare([1,1])};});
 check(after.parity,'reset');assert.equal(after.units,0);assert.deepEqual(errors,[]);
 console.log('INSTANCE_DIRTY_AUDIT_OK',JSON.stringify(after));
}finally{await save();await browser.close();}
