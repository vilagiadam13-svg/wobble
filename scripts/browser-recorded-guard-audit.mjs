import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
const origin=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4784');
assert.ok(origin.protocol==='http:'&&['127.0.0.1','localhost'].includes(origin.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try {
 for(const touch of [false,true]){
  const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1250,height:840}});
  page.on('pageerror',e=>errors.push(String(e)));
  const requests=[];
  page.on('response',r=>{if(/(shield-foley|knight-shove|knight-parry)\.wav/.test(r.url()))requests.push([new URL(r.url()).pathname,r.status()]);});
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,audio}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html',origin).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  if(touch)await page.locator('#audio-toggle').tap();else await page.locator('#audio-toggle').click();
  await page.waitForFunction(()=>['knight-shove','knight-parry','shield-foley'].every(bank=>window.__audit.audio.fixed.ready(bank)));
  const proof=await page.evaluate(()=>{
   const {fixed}=window.__audit.audio,ids=['shield-01','shield-08','steel-01','shielddrop-04','sworddrop-02','arrow-metal-03','ram-hit-04','knight-parry-04','knight-shove-04'];
   const scan=resolved=>{
    if(!resolved)return null;
    const {buffer,start,duration,take}=resolved,pcm=buffer.getChannelData(0),i=Math.round(start*buffer.sampleRate),n=Math.round(duration*buffer.sampleRate);
    let sum=0,peak=0;for(let j=i;j<Math.min(pcm.length,i+n);j++){const x=pcm[j];sum+=x*x;peak=Math.max(peak,Math.abs(x));}
    return {id:take.id,bank:take.bank,rate:buffer.sampleRate,peak,rms:Math.sqrt(sum/n)};
   };
   const takes=ids.map(id=>scan(fixed.take(id)));
   // Simulate one optional cache miss without interfering with physical
   // combat or changing runtime selection logic.
   fixed.decoded.delete('shield-foley');
   const fallback=scan(fixed.take('shield-01'));
   return {takes,fallback};
  });
  for(const [i,t] of proof.takes.entries()){
   assert.ok(t&&t.peak>.38&&t.peak<.79&&t.rms>.025,JSON.stringify(proof));
   assert.equal(t.bank,i<7?'shield-foley':i===7?'knight-parry':'knight-shove');
  }
  assert.equal(proof.fallback?.id,'shield-09');assert.equal(proof.fallback.bank,'impacts');
  assert.equal(requests.filter(r=>r[1]===200).length,3);
  assert.deepEqual(errors,[]);
  console.log('RECORDED_GUARD_BROWSER',JSON.stringify({touch,requests,...proof}));
  await page.close();
 }
}finally{await browser.close();}
