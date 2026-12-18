// Build short Wobbler cues by trimming and level-matching real CC0 recordings.
// There is no synthesis, time-stretch, voice conversion, or pitch shifting.
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const hz=48000,root=new URL('../',import.meta.url),input=process.argv[2];
if(!input)throw Error('Usage: node scripts/assemble-recorded-voices.mjs directory-of-verified-previews');
const rows=[
 [524558,'InfrawaveSound','SE 4400a microphone, Focusrite Clarett; noise cleaned','10946071','450c4c6e41518dda550e3a9d1182c5cc65e857098b0115e594cd5f441ccd1430'],
 [784919,'9voltfan','Uploader recorded their own voice','13922306','5e320319c2de31ce9bc0532c149ece61b09a56ff89913a89503f2d52960ed553'],
 [547199,'MrFossy','Adult male reaction recorded with Tascam DR-40x','129727','c898dc49cfb4fcb6ed697b5eefa827805a57ab910e6094505502d11f62cacf15'],
 [547200,'MrFossy','Adult male reaction recorded with Tascam DR-40x','129727','3934383d26f60f85d9672c9230670e11deb26db96de7a76a450dcffa496e120c'],
 [547201,'MrFossy','Adult male reaction recorded with Tascam DR-40x','129727','f58aa6cc77a0a5b5a9fc5055eccd27160e553360a6ded5da6284ad6c2195268f'],
 [547202,'MrFossy','Adult male reaction recorded with Tascam DR-40x','129727','99a6c2af1f3f84d55d84ba53da8bfe97351d4d9d4edff289cdb6fa8e2bae1db8'],
];
const hash=b=>createHash('sha256').update(b).digest('hex');
const sources={};
for(const [id,maker,capture,slug,sha256] of rows){
 const path=resolve(input,id+'.mp3');
 if(hash(readFileSync(path))!==sha256)throw Error('Source checksum mismatch '+id);
 const decoded=execFileSync('ffmpeg',['-v','error','-i',path,'-ac','1','-ar',String(hz),'-f','f32le','pipe:1'],{maxBuffer:24*1024*1024});
 sources[id]={pcm:new Float32Array(decoded.buffer.slice(decoded.byteOffset,decoded.byteOffset+decoded.byteLength)),
  credit:{id,maker,capture,page:`https://freesound.org/people/${maker}/sounds/${id}/`,preview:`https://cdn.freesound.org/previews/${String(id).slice(0,3)}/${id}_${slug}-hq.mp3`,license:'https://creativecommons.org/publicdomain/zero/1.0/',sha256}};
}
// Each window contains a separate physical performance, not a pitch variant
// of one grunt. The actor palettes are the game's existing tone groups.
const cuts=[
 ['effort-01','round',524558,2.230,2.500,.44],
 ['effort-02','round',524558,6.665,6.925,.48],
 ['effort-03','round',524558,9.255,9.620,.54],
 ['effort-04','round',524558,15.900,16.125,.48],
 ['effort-05','round',524558,24.255,24.510,.46],
 ['effort-06','round',524558,31.285,31.590,.52],
 ['effort-19','bright',784919,.035,.340,.43],
 ['effort-20','bright',784919,.690,1.013,.42],
 ['hurt-06','deep',547199,0,.329,.59],
 ['hurt-13','deep',547200,0,.318,.57],
 ['hurt-14','deep',547201,0,.290,.61],
 ['hurt-15','deep',547202,0,.242,.55],
];
const pad=4800, gap=6720, frames=n=>Math.round(n*hz);
const pcm=new Int16Array(pad+cuts.reduce((n,x)=>n+frames(x[4]-x[3])+gap,0));
let where=pad;const takes={},trace=[];
for(const [id,performer,source,start,end,targetPeak] of cuts){
 const original=sources[source].pcm,first=frames(start),n=frames(end-start);
 if(first+n>original.length)throw Error('Trim exceeds source '+id);
 const clip=new Float64Array(n);let peak=0,inputEnergy=0,dc=original[first],lp=0;
 const hpW=Math.exp(-2*Math.PI*75/hz),lpW=1-Math.exp(-2*Math.PI*9800/hz);
 for(let i=0;i<n;i++){
  const p=original[first+i];dc=hpW*dc+(1-hpW)*p;
  lp+=lpW*(p-dc-lp);clip[i]=lp*Math.min(1,i/270,(n-i)/1150);
  peak=Math.max(peak,Math.abs(clip[i]));inputEnergy+=clip[i]*clip[i];
 }
 if(peak<.075)throw Error('Too quiet/rising noise floor in source '+id);
 const targetRms=id.startsWith('effort-')?.087:.094;
 const gain=Math.min(4.5,targetPeak/peak,targetRms/Math.sqrt(inputEnergy/n));
 let energy=0;
 for(let i=0;i<n;i++){
  const sample=clip[i]*gain;energy+=sample**2;
  pcm[where+i]=Math.round(sample*32767);
 }
 const take={id,bank:'voice-foley',start:where/hz,duration:n/hz,performer};
 takes[id]=take;trace.push({...take,source,trim:[start,end],peak:peak*gain,rms:Math.sqrt(energy/n),highpassHz:75,lowpassHz:9800,gain});
 where+=n+gap;
}
const tail=where-gap+pad,b=Buffer.alloc(44+tail*2);
b.write('RIFF',0);b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);
b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);
b.writeUInt32LE(hz,24);b.writeUInt32LE(hz*2,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);
b.write('data',36);b.writeUInt32LE(tail*2,40);
for(let f=0;f<tail;f++)b.writeInt16LE(pcm[f],44+f*2);
const write=(name,data)=>writeFileSync(new URL(name,root),data);
write('audio/voice-foley.wav',b);
write('audio/VERIFIED-VOICE-SOURCES.json',JSON.stringify({encoding:'PCM 48 kHz mono; edited from official HQ previews',sha256:hash(b),bytes:b.length,sources:Object.values(sources).map(x=>x.credit),takes:trace},null,2)+'\n');
write('src/recorded-voice-foley-index.ts','// Built from recorded sources by scripts/assemble-recorded-voices.mjs\nexport const VOICE_FOLEY_REPLACEMENTS='+JSON.stringify(takes)+' as const;\n');
