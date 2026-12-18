// Lossless packaging of licensed recordings. No synthesis or new audio
// generation: FFmpeg decodes the public sources; this only trims/mixes them.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
const dir=process.argv[2];if(!dir)throw Error('Provide a directory containing the verified HQ source files.');
const rate=48000,gap=Math.round(rate*.13),license='https://creativecommons.org/publicdomain/zero/1.0/';
const sources=[
 {id:'855898',uploader:'qubodup',title:'Fire Explosion',type:'recorded field audio',ownerId:'71257',rate:48000},
 {id:'336004',uploader:'Rudmer_Rotteveel',title:'Sharp Explosion 3 (of 5)',type:'recorded field audio',ownerId:'4921277',rate:44100},
 {id:'336005',uploader:'Rudmer_Rotteveel',title:'Sharp Explosion 2 (of 5)',type:'recorded field audio',ownerId:'4921277',rate:44100},
 {id:'336006',uploader:'Rudmer_Rotteveel',title:'Sharp Explosion 1 (of 5)',type:'recorded field audio',ownerId:'4921277',rate:44100},
];
const hash=b=>createHash('sha256').update(b).digest('hex');
const decode=path=>{
 const r=spawnSync('ffmpeg',['-v','error','-i',path,'-af','highpass=f=32','-ac','1','-ar',String(rate),'-f','f32le','-'],{maxBuffer:10_000_000});
 assert.equal(r.status,0,r.stderr?.toString());return r.stdout;
};
const pcm=new Map(sources.map(s=>{
 const path=resolve(dir,s.id+'-hq.mp3'),bytes=readFileSync(path);
 Object.assign(s,{source:'https://freesound.org/people/'+s.uploader+'/sounds/'+s.id+'/',preview:'https://cdn.freesound.org/previews/'+s.id.slice(0,3)+'/'+s.id+'_'+s.ownerId+'-hq.mp3',license,sha256:hash(bytes)});
 return [s.id,decode(path)];
}));
const span=(id,time,gain,delay=0,from=0)=>({id,time,gain,delay,from});
const takes={
 'log-blast': [[.52,span('855898',.52,.83),span('336006',.28,.34)],
              [.48,span('855898',.48,.78),span('336005',.28,.40)],
              [.56,span('855898',.56,.84),span('336004',.31,.44)]],
 'powder-thump': [[.29,span('855898',.276,.48,.010,.030),span('336004',.24,.79)],
                  [.32,span('855898',.304,.55,.013,.024),span('336005',.25,.84)],
                  [.30,span('855898',.286,.47,.008,.040),span('336006',.24,.72)]],
};
const index={},edits={},out=[Buffer.alloc(gap*2)];let offset=gap;
for(const [cue,variants] of Object.entries(takes)){
 index[cue]=[];
 for(let i=0;i<variants.length;i++){
  const [seconds,...layers]=variants[i],n=Math.round(seconds*rate),mix=new Float32Array(n);
  for(const layer of layers){
   const src=pcm.get(layer.id),start=Math.round(layer.from*rate),delay=Math.round(layer.delay*rate);
   const length=Math.min(Math.round(layer.time*rate),src.length/4-start,n-delay);
   for(let j=0;j<length;j++){
    const envelope=Math.min(1,j/(rate*.0025),(length-1-j)/(rate*(layer.id==='855898'?.09:.042)));
    mix[j+delay]+=src.readFloatLE((j+start)*4)*layer.gain*envelope;
   }
  }
  let peak=0;for(const value of mix)peak=Math.max(peak,Math.abs(value));assert.ok(peak>.15);
  const buffer=Buffer.alloc(n*2);for(let j=0;j<n;j++)buffer.writeInt16LE(Math.round(mix[j]*26000/peak),j*2);
  const id=cue+'-0'+(i+1);
  index[cue].push({id,bank:'log-blast',start:offset/rate,duration:n/rate});
  edits[id]=layers;
  out.push(buffer,Buffer.alloc(gap*2));offset+=n+gap;
 }
}
const data=Buffer.concat(out),header=Buffer.alloc(44);
header.write('RIFF',0);header.writeUInt32LE(data.length+36,4);header.write('WAVEfmt ',8);
header.writeUInt32LE(16,16);header.writeUInt16LE(1,20);header.writeUInt16LE(1,22);
header.writeUInt32LE(rate,24);header.writeUInt32LE(rate*2,28);
header.writeUInt16LE(2,32);header.writeUInt16LE(16,34);
header.write('data',36);header.writeUInt32LE(data.length,40);
const wave=Buffer.concat([header,data]);
writeFileSync('audio/log-blast.wav',wave);
writeFileSync('audio/LOG-BLAST-SOURCES.json',JSON.stringify({method:'licensed field recordings, trimmed and mixed; no synthetic source',bitRate:'48 kHz mono PCM 16-bit; public HQ previews decoded without further lossy compression',sha256:hash(wave),sources,edits,index},null,2)+'\n');
writeFileSync('src/recorded-log-blast-index.ts','// Edited licensed recordings. See audio/LOG-BLAST-SOURCES.json.\nexport const LOG_BLAST_RECORDINGS='+JSON.stringify(index)+' as const;\n');
