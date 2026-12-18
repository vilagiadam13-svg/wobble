import {spawn} from 'node:child_process';
import {createWriteStream} from 'node:fs';
import {mkdir,mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createServer} from 'vite';

const root=fileURLToPath(new URL('../',import.meta.url));
const matrix=['thunder-audio','spring-audio','knight-combat-revamp','playable-bowman','powder-juggler',
 'object-audio','arrow-water','audio-crowd','audio-bank-recovery','audio-loading-cancel','voice-foley','timber-audio-cover'];
const optional=['mixed-kit-audio'];
const supplied=process.argv.slice(2);
if(supplied.includes('--help')){
 console.log('npm run test:audio-browser [-- '+[...matrix,...optional].join(' | ')+']');
} else {
 try{await import('playwright');}
 catch{throw Error('Install Playwright first: npm install --no-save playwright@1.66.1, then install its Chromium or set CHROMIUM_PATH.');}
 if(supplied.some(x=>!matrix.includes(x)&&!optional.includes(x)))throw Error('Unknown browser audio audit. Run with --help for the list.');
 const names=supplied.length?[...new Set(supplied)]:matrix;
 const outRoot=resolve(process.env.AUDIO_QA_REPORT_DIR||tmpdir());
 await mkdir(outRoot,{recursive:true});
 const evidence=await mkdtemp(join(outRoot,'wobble-audio-qa-'));
 const liveChildren=new Set();
 let ownServer,cache;
 try{
  let origin;
  if(process.env.AUDIT_URL)origin=new URL(process.env.AUDIT_URL);
  else{
   // Side-by-side playtests can share the dependency installation.
   // Their optimizer outputs must not overwrite one another mid-page.
   cache=await mkdtemp(join(tmpdir(),'wobble-audio-vite-'));
   ownServer=await createServer({root,cacheDir:cache,server:{host:'127.0.0.1',port:0,strictPort:true},logLevel:'error'});
   await ownServer.listen();
   origin=new URL('http://127.0.0.1:'+ownServer.httpServer.address().port);
  }
  if(origin.protocol!=='http:'||!['localhost','127.0.0.1'].includes(origin.hostname)||origin.username||origin.password)throw Error('Browser audio audits only run against a local HTTP app.');
  const html=await fetch(new URL('/ragdoll.html',origin));
  if(!html.ok)throw Error('The local Ragdoll sandbox HTTP check returned '+html.status);
  const marker=(await html.text()).match(/v0\.9\.\d+[^<]*(?:Build [0-9a-f]{8})?/)?.[0]?.trim();
  if(!marker)throw Error('The local page is not the expected versioned Wobble playtest.');
  let take=0;const results=[];
  async function worker(){
   while(take<names.length){
    const i=take++,name=names[i],log=join(evidence,name+'.log'),stream=createWriteStream(log);
    const started=Date.now();
    const child=spawn(process.execPath,[join(root,'scripts','browser-'+name+'-audit.mjs')],{
     cwd:root,env:{...process.env,AUDIT_URL:origin.origin},stdio:['ignore','pipe','pipe']
    });
    liveChildren.add(child);
    let expired=false;
    const timeout=setTimeout(()=>{expired=true;child.kill('SIGKILL');},180_000);
    child.stdout.pipe(stream,{end:false});child.stderr.pipe(stream,{end:false});
    const result=await new Promise(done=>{
     child.once('error',e=>{stream.write(String(e)+'\n');done({code:null,signal:null});});
     child.once('close',(code,signal)=>done({code,signal}));
    });
    clearTimeout(timeout);liveChildren.delete(child);
    await new Promise((done,fail)=>{stream.once('error',fail);stream.end(done);});
    results[i]={name,status:result.code===0&&!expired?'pass':expired?'timeout':'fail',elapsedMs:Date.now()-started,...result,log:name+'.log'};
    console.log(results[i].status.toUpperCase().padEnd(7),name);
   }
  }
  const jobs=process.env.AUDIO_QA_JOBS==='2'?2:1;
  await Promise.all(Array.from({length:Math.min(jobs,names.length)},worker));
  await writeFile(join(evidence,'summary.json'),JSON.stringify({marker,results},null,2)+'\n');
  console.log(results.filter(x=>x.status==='pass').length+'/'+results.length,'browser audio audits passed for',marker);
  console.log('Evidence:',evidence);
  if(results.some(x=>x.status!=='pass'))process.exitCode=1;
 }finally{
  for(const p of liveChildren)p.kill('SIGKILL');
  await ownServer?.close();
  if(cache)await rm(cache,{recursive:true,force:true});
 }
}
