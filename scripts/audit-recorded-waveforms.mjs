import {execFileSync} from 'node:child_process';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {recordings} from '../src/recorded-audio.ts';

const rate=48000,windowFrames=rate/100,edgeFrames=rate/200;
const loopBanks=new Set(['timber-wind-clean','stream','waterfall']);
const fileByBank=new Map();
const fmt=n=>Number.isFinite(n)?Number(n.toFixed(2)):null;
const db=level=>20*Math.log10(Math.max(1e-8,level));
const p=(data,t)=>{const a=[...data].sort((a,b)=>a-b);return a[Math.floor((a.length-1)*t)]??0;};
const resolveBank=bank=>{
 const files=['wav','mp3','ogg'].map(ext=>new URL(`../audio/${bank}.${ext}`,import.meta.url)).filter(existsSync);
 if(files.length!==1)throw Error(`expected one runtime recording file for ${bank}; got ${files.length}`);
 return files[0];
};
function load(bank){
 let data=fileByBank.get(bank);if(data)return data;
 const url=resolveBank(bank),path=fileURLToPath(url);
 const channels=Number(execFileSync(process.env.FFPROBE||'ffprobe',['-v','error','-select_streams','a:0','-show_entries','stream=channels','-of','csv=p=0',path],{encoding:'utf8'}).trim());
 if(channels!==1&&channels!==2)throw Error('expected a mono or stereo game bank: '+bank);
 const raw=execFileSync(process.env.FFMPEG||'ffmpeg',['-v','error','-i',path,'-f','f32le','-ar',String(rate),'pipe:1'],{maxBuffer:128*1024*1024});
 if(raw.length%(channels*4))throw Error('misaligned PCM bank: '+bank);
 data={file:url.pathname.split('/').at(-1),channels,samples:new Float32Array(raw.buffer,raw.byteOffset,raw.length/4)};
 fileByBank.set(bank,data);return data;
}
function audioStats(samples,a,b,channels){
 let energy=0,peak=0,steps=0,maxRail=0,runs=Array(channels).fill(0),dq=[],windows=[];
 const head=[],tail=[];let windowSum=0,windowCount=0;
 for(let f=a;f<b;f++){
  let frame=0;
  for(let c=0;c<channels;c++){
   const x=samples[f*channels+c],follower=x*x,abs=Math.abs(x);
   frame+=follower;peak=Math.max(peak,abs);
   if(abs>=.995){runs[c]++;maxRail=Math.max(maxRail,runs[c]);}else runs[c]=0;
   if(f>a)dq.push(Math.abs(x-samples[(f-1)*channels+c]));
  }
  energy+=frame;windowSum+=frame;windowCount++;
  if(windowCount===windowFrames||f===b-1){windows.push(Math.sqrt(windowSum/(windowCount*channels)));windowSum=0;windowCount=0;}
  if(f-a<edgeFrames)head.push(frame);
  if(b-f<=edgeFrames)tail.push(frame);
  if(frame>.001**2*channels)steps++;
 }
 const rmsList=a=>Math.sqrt(a.reduce((s,n)=>s+n,0)/(Math.max(1,a.length)*channels));
 const seam=Math.max(...Array.from({length:channels},(_,c)=>Math.abs(samples[a*channels+c]-samples[(b-1)*channels+c])));
 const typicalStep=p(dq,.99),loudWindow=p(windows,.90);
 return {rmsDb:db(Math.sqrt(energy/((b-a)*channels))),peakDb:db(peak),headDb:db(rmsList(head)),tailDb:db(rmsList(tail)),
  activeShare:steps/(b-a),loudWindowDb:db(loudWindow),seamDb:db(seam),ordinaryStepP99Db:db(typicalStep),maxRail};
}
const takes=[],families=[];
for(const [cue,variants] of Object.entries(recordings)){
 const bucket=[];
 for(const take of variants){
  const {file,samples,channels}=load(take.bank),a=Math.round(take.start*rate),end=Math.round((take.start+take.duration)*rate),b=Math.min(end,samples.length/channels);
  if(a<0||b<=a||end-b>rate/100)throw Error(`outside decoded bank: ${take.id} ${a}–${end}, actual ${samples.length/channels}`);
  const s=audioStats(samples,a,b,channels),loop=loopBanks.has(take.bank),flags=[];
  // Flags prompt review; gain and timbre have different jobs in the game.
  if(s.maxRail>=3)flags.push('possible clipping');
  if(s.rmsDb<-37&&s.loudWindowDb<-33)flags.push('very quiet source');
  if(s.activeShare<.40)flags.push('quiet or silent span');
  if(loop){
   if(s.seamDb>s.ordinaryStepP99Db+4&&s.seamDb>-49)flags.push('seam transient');
   if(Math.abs(s.headDb-s.tailDb)>8)flags.push('loop level step');
  }else if(s.tailDb>-34&&s.tailDb>s.loudWindowDb-13)flags.push('abrupt tail candidate');
  const summary={cue,id:take.id,file,channels,loop,duration:take.duration,flags,...Object.fromEntries(Object.entries(s).map(([k,v])=>[k,fmt(v)]))};
  takes.push(summary);bucket.push(summary);
 }
 const span=p(bucket.map(s=>s.rmsDb),.9)-p(bucket.map(s=>s.rmsDb),.1);
 if(bucket.length>=3&&span>9)families.push({cue,count:bucket.length,rmsP10ToP90Db:fmt(span)});
}
const report={audit:'runtime recordings; metrics are review cues, not listening judgments',banks:fileByBank.size,takes:takes.length,
 loopProof:takes.filter(t=>t.loop),families:families.sort((a,b)=>b.rmsP10ToP90Db-a.rmsP10ToP90Db),flagged:takes.filter(t=>t.flags.length)};
if(process.argv.includes('--json'))console.log(JSON.stringify({...report,all:takes},null,2));
else console.log(JSON.stringify(report,null,2));
