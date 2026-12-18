import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium,devices} from 'playwright';
const urls=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:38229'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:40333')];
assert.ok(urls.every(u=>u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&!u.username&&!u.password));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const out=new URL('../audit-results/',import.meta.url);await mkdir(out,{recursive:true});
try{
 for(const touch of [false,true]){
  const pair=[];
  for(const [k,url] of urls.entries()){
   const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}}),errors=[];
   page.on('pageerror',e=>errors.push(String(e)));
   await page.addInitScript(()=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'timber',randomize:false,seed:'42','render-quality':'75',ffa:true})));
   await page.route('**/src/ragdoll-main.ts*',async request=>{
    const response=await request.fetch(),source=await response.text(),anchor='function controls()';
    assert.ok(source.includes(anchor));
    await request.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,step,controllers,match:()=>match,reset,addCatalogFighter}; '+anchor)});
   });
   await page.goto(new URL('/ragdoll.html?debug=1',url).href);
   await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
   const results=await page.evaluate(async()=>{
    const {view,lab,clock,step,controllers,match,reset,addCatalogFighter}=window.__audit;
    const {evaluatePlacement}=await import('/src/sandbox-catalog.ts');
    const {rotate}=await import('/src/ragdoll.ts');
    if(!document.querySelector('#ffa').checked)throw Error('Expected actual AI combat');
    clock.advance=()=>0;
    const rounds=[];
    for(const mode of ['throw','knockdown']){
     reset(true);clock.setPaused(true);
     const z0=-5.5;
     for(const [i,kind,seed,z,yaw,team] of [
      [0,'powder',87,z0,0,'red'],[1,mode==='throw'?'plain':'fist',76,z0+(mode==='throw'?4.5:2.4),Math.PI,'blue']
     ]){
      const x=1.75,point=evaluatePlacement(lab,kind,{x,y:lab.groundHeight(x,z),z},yaw).point;
      if(!point||addCatalogFighter(kind,point,yaw,team,seed)!==i)throw Error('Catalog placement failed');
     }
     const m=match(),s=m.powder.units.get(0);
     const frames=[];let wind=false,released=false,fallen=false;
     for(let i=1;i<=1000;i++){
      step();
      const p=lab.get('head',0),body=p.body.translation(),arm=lab.get('right forearm',0);
      const sample=()=>{
       const f=rotate({x:0,y:0,z:1},p.body.rotation()),angle=Math.atan2(f.x,f.z)+.22;
       view.camera.position.set(body.x+2.9*Math.sin(angle),Math.max(body.y+.26,1.22),body.z+2.9*Math.cos(angle));
       view.controls.target.set(body.x,Math.max(body.y-.36,.36),body.z);view.controls.update();
       lab.collapse();view.sync(lab,1,null);view.render(performance.now());
       const kit=view.powderVisuals.units.get(0),head=kit.root.getObjectByName('mount:head'),sleeve=kit.root.getObjectByName('mount:right forearm');
       let draws=0;kit.root.traverse(o=>{if(o.isMesh&&o.name.startsWith('powder-garment:'))draws++;});
       return {i,headScale:head.scale.x,headWant:p.def.size.x/.5,sleeveScale:sleeve.scale.x,sleeveWant:arm.def.size.x/.15,draws,
        attached:head.position.distanceTo(view.camera.position.clone().copy(body))<1e-5,render:view.renderer.info.render.calls,
        png:view.renderer.domElement.toDataURL(),pos:body,health:m.health[0],shots:s?.shots};
      };
      if(i===18&&mode==='throw')frames.push({name:'standing',...sample()});
      if(mode==='throw'&&!wind&&s?.wind>0){wind=true;frames.push({name:'windup',...sample()});}
      if(mode==='throw'&&s?.shots>0){released=true;frames.push({name:'release',...sample()});break;}
      if(mode==='knockdown'&&m.health[0]<100&&['fallen','recovering','passive'].includes(controllers[0]?.state)&&i>20){
       fallen=true;frames.push({name:'on-ground',...sample()});break;
      }
     }
     rounds.push({mode,wind,released,fallen,repairs:lab.integrityRepairs,frames});
    }
    return rounds;
   });
   for(const {mode,wind,released,fallen,repairs,frames} of results){
    assert.equal(repairs,0);
    if(mode==='throw')assert.ok(wind&&released);
    if(mode==='knockdown')assert.ok(fallen);
    for(const {png,name,...frame} of frames){
     assert.ok(frame.attached&&frame.draws<=11&&frame.render>0);
     if(k){
      assert.ok(Math.abs(frame.headScale-frame.headWant)<1e-7);
      assert.ok(Math.abs(frame.sleeveScale-frame.sleeveWant)<1e-7);
     }
     const picture=Buffer.from(png.split(',')[1],'base64');
     assert.ok(picture.length>3000);
     await writeFile(new URL('juggler-live-'+[touch?'touch':'desktop',k?'after':'before',name].join('-')+'.png',out),picture);
     console.log('POWDER_LIVE_FIT',JSON.stringify({touch,candidate:k===1,mode,name,...frame}));
    }
   }
   assert.deepEqual(errors,[]);
   pair.push(results.map(({frames,...round})=>({...round,poses:frames.map(({pos,i,health,shots})=>({pos,i,health,shots}))})));
   await page.close();
  }
  assert.deepEqual(pair[0],pair[1],'the art refit does not alter live contact, fall or throw physics');
 }
}finally{await browser.close();}
