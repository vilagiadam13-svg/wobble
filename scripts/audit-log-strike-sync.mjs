import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {recordings} from '../src/recorded-audio.ts';
import {CONTACT_RECORDINGS} from '../src/recorded-contact-index.ts';

const sampleRate=48000;
const path=fileURLToPath(new URL('../audio/contact-props.mp3',import.meta.url));
const raw=execFileSync(process.env.FFMPEG||'ffmpeg',['-v','error','-i',path,'-ac','1','-ar',String(sampleRate),'-f','f32le','pipe:1'],{maxBuffer:24*1024*1024});
const pcm=new Float32Array(raw.buffer,raw.byteOffset,raw.length/4);
const slice=take=>pcm.subarray(Math.round(take.start*sampleRate),Math.round((take.start+take.duration)*sampleRate));
const db=v=>20*Math.log10(Math.max(1e-8,v));
const rms=a=>Math.sqrt(a.reduce((s,n)=>s+n*n,0)/a.length);
function measure(a){
 let peak=0;
 for(let i=1;i<a.length;i++)if(Math.abs(a[i])>Math.abs(a[peak]))peak=i;
 return {peakMs:1000*peak/sampleRate,peakDb:db(Math.abs(a[peak])),
  startDb:db(rms(a.subarray(0,5*48))),endDb:db(rms(a.subarray(a.length-5*48))),
  first80Db:db(rms(a.subarray(0,80*48)))};
}
const edited=new Set(['log-05','log-07','log-08']);
for(const cue of ['logroll','logslide'])assert.deepEqual(recordings[cue],CONTACT_RECORDINGS[cue]);
assert.equal(recordings.log.length,CONTACT_RECORDINGS.log.length);
for(const [i,take] of recordings.log.entries()){
 const before=CONTACT_RECORDINGS.log[i];
 assert.equal(take.id,before.id);
 if(!edited.has(take.id)){assert.deepEqual(take,before);continue;}
 assert.equal(take.bank,before.bank);
 assert.ok(take.start>=before.start&&take.start+take.duration<=before.start+before.duration+1e-6);
 const old=measure(slice(before)),now=measure(slice(take));
 assert.ok(old.peakMs>200&&now.peakMs<40,JSON.stringify({id:take.id,old,now}));
 assert.ok(Math.abs(old.peakDb-now.peakDb)<.05&&now.first80Db>old.first80Db+1.5&&now.first80Db>-28,JSON.stringify({id:take.id,old,now}));
 assert.ok(now.startDb<-50&&now.endDb<-50,JSON.stringify({id:take.id,now}));
 console.log('LOG_STRIKE_SYNC',JSON.stringify({id:take.id,old,now}));
}
