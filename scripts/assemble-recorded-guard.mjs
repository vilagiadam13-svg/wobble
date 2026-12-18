// Only trims, filters and mixes CC0 recordings. No oscillator, generated
// waveform, random layer or resynthesis. Pass the four documented HQ MP3 previews.
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const rate=48000, root=new URL('../',import.meta.url), input=process.argv[2];
if(!input)throw Error('Usage: node scripts/assemble-recorded-guard.mjs directory-of-verified-previews');
const rows=[
 [182112,'PixelsphereStudios','Hammer and crowbar, recorded with dm-20SL2','182112_3371145','272e36e617411d5d1f78d7c7995eab8ba847b5ac983254a8ef97c9565bcfa612'],
 [321481,'dslrguide','Recorded metal clang, Rode VideoMic Pro and Zoom H5','321481_5485024','b07ee6df5f5f11dca6ace41ae98e0d020cbc736599a397485954ae6e54a7c15c'],
 [406272,'Anthousai','Recorded wood contact, Tascam DR-40','406272_5923045','952c06304d08b43f1cab459d5dbe50e7173b85b0df6c7e5d8438592e81769482'],
 [406275,'Anthousai','Recorded wood contact, Tascam DR-40','406275_5923045','eb522990d95a9065681e804715a4732fe3c93b07c03de814719021730e960bef'],
];
const hash=b=>createHash('sha256').update(b).digest('hex');
const sources={};
for(const [id,maker,recorded,preview,sha256] of rows){
 const path=resolve(input,id+'.mp3'),raw=readFileSync(path);
 if(hash(raw)!==sha256)throw Error('Source checksum mismatch: '+id);
 const decoded=execFileSync('ffmpeg',['-v','error','-i',path,'-ac','1','-ar',String(rate),'-f','f32le','pipe:1'],{maxBuffer:12*1024*1024});
 const pcm=new Float32Array(decoded.buffer.slice(decoded.byteOffset,decoded.byteOffset+decoded.byteLength));
 sources[id]={pcm,credit:{id,maker,recorded,page:`https://freesound.org/people/${maker}/sounds/${id}/`,preview:`https://cdn.freesound.org/previews/${String(id).slice(0,3)}/${preview}-hq.mp3`,license:'https://creativecommons.org/publicdomain/zero/1.0/',sha256}};
}
const metals=[.139,.645,1.410,1.883,3.126,4.264];
const M=(i,gain=1,length=.202,offset=0)=>({id:182112,start:metals[i%metals.length],length,gain,offset,hp:105,lp:11500});
const W=(i,gain=.47,length=.175,offset=.003)=>({id:i%2?406275:406272,start:0,length,gain,offset,hp:64,lp:2900});
const S=(gain=1,length=.298,offset=0)=>({id:321481,start:.015,length,gain,offset,hp:120,lp:12500});
const takes={'shield-foley':[],'knight-parry':[],'knight-shove':[]};
const add=(bank,id,duration,peak,layers,fallback)=>takes[bank].push({id,duration,peak,layers,fallback});
const bulk='shield-foley';
for(let i=0;i<8;i++){
 const shape=i<6?[M(i,1,.20+i*.005),W(i,.33+.03*i,.18,.009+i%3*.004)]:[S(.80,.196,.006),W(i,.60,.19,.003)];
 add(bulk,'shield-0'+(i+1),.264,.63,shape,'shield-09');
}
add(bulk,'steel-01',.29,.70,[S(1,.27)],'steel-03');
for(let i=0;i<4;i++)add(bulk,'shielddrop-0'+(i+1),.345,.53,[W(i,.78,.26,0),M(i+2,.45,.16,.021+i*.011)],'shielddrop-05');
add(bulk,'sworddrop-02',.295,.53,[S(.92,.26,.004),W(1,.17,.18,0)],'sworddrop-03');
add(bulk,'arrow-metal-03',.195,.53,[M(2,.77,.154),W(0,.15,.095,.006)],'arrow-metal-01');
for(let i=3;i<=4;i++)add(bulk,'ram-hit-0'+i,.310,.71,[M(i,.71,.22,.006),W(i,.78,.25,0)],'ram-hit-01');
for(let i=0;i<5;i++){
 add('knight-parry','knight-parry-0'+(i+1),.207+i*.009,.68,[M(i+1,1,.181+i*.007),W(i,.20,.14,.010)],null);
 add('knight-shove','knight-shove-0'+(i+1),.235+i*.008,.67,[W(i,.83,.197,0),M(i+3,.52,.163,.012+i*.004)],null);
}
function layer(l){
 const input=sources[l.id].pcm,first=Math.round(l.start*rate),length=Math.round(l.length*rate),out=new Float64Array(length);
 if(first+length>input.length)throw Error('Source trim exceeds sample');
 const hp=Math.exp(-2*Math.PI*l.hp/rate),lp=1-Math.exp(-2*Math.PI*l.lp/rate);
 let dc=input[first],smooth=0,peak=0;
 for(let i=0;i<length;i++){
  const x=input[i+first];dc=hp*dc+(1-hp)*x;smooth+=lp*(x-dc-smooth);
  out[i]=smooth*Math.min(1,i/35)*Math.min(1,(length-i)/1750);
  peak=Math.max(peak,Math.abs(out[i]));
 }
 if(peak<.025)throw Error('Quiet or corrupt selected source trim '+l.id);
 for(let i=0;i<length;i++)out[i]*=l.gain/peak;
 return out;
}
function encode(pcm){
 const out=Buffer.alloc(44+pcm.length*2);
 out.write('RIFF',0);out.writeUInt32LE(out.length-8,4);out.write('WAVEfmt ',8);
 out.writeUInt32LE(16,16);out.writeUInt16LE(1,20);out.writeUInt16LE(1,22);
 out.writeUInt32LE(rate,24);out.writeUInt32LE(rate*2,28);out.writeUInt16LE(2,32);out.writeUInt16LE(16,34);
 out.write('data',36);out.writeUInt32LE(pcm.length*2,40);
 for(let i=0;i<pcm.length;i++)out.writeInt16LE(pcm[i],44+i*2);
 return out;
}
const index={},ledger={encoding:'48kHz mono signed PCM (mixed from original platform HQ previews)',sources:Object.values(sources).map(x=>x.credit),banks:{}};
for(const [bank,clips] of Object.entries(takes)){
 const pad=3600,gap=5120,pcm=new Int16Array(gap+clips.reduce((n,x)=>n+Math.round(x.duration*rate)+gap,0));
 let start=pad;const list=[];
 for(const clip of clips){
  const mixed=new Float64Array(Math.round(clip.duration*rate));
  for(const l of clip.layers){
   const src=layer(l),offset=Math.round(l.offset*rate);
   for(let i=0;i<src.length&&i+offset<mixed.length;i++)mixed[i+offset]+=src[i];
  }
  let peak=0;for(const x of mixed)peak=Math.max(peak,Math.abs(x));
  const take={id:clip.id,bank,start:start/rate,duration:mixed.length/rate};
  for(let i=0;i<mixed.length;i++)pcm[start+i]=Math.round(32767*mixed[i]*clip.peak/peak*Math.min(1,(mixed.length-i)/500));
  list.push({...clip,...take});index[clip.id]=take;start+=mixed.length+gap;
 }
 const wav=encode(pcm.subarray(0,start-gap+pad));
 writeFileSync(new URL('audio/'+bank+'.wav',root),wav);
 ledger.banks[bank]={sha256:hash(wav),bytes:wav.length,takes:list};
}
writeFileSync(new URL('audio/RECORDED-GUARD-SOURCES.json',root),JSON.stringify(ledger,null,2)+'\n');
writeFileSync(new URL('src/recorded-guard-index.ts',root),`// Built by scripts/assemble-recorded-guard.mjs\nexport const GUARD_REPLACEMENTS=${JSON.stringify(index)} as const;\nexport const GUARD_FALLBACKS=${JSON.stringify(Object.fromEntries(takes[bulk].map(x=>[x.id,x.fallback])))} as const;\n`);
