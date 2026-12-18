import {execFileSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

// Reproducible, reviewed code/data changes only. Do not select silent
// outliers as references or auto-adjust signature cues from new metrics.
const families=['gate','gear','footstep-grass','rock'];
const audit=JSON.parse(execFileSync(process.execPath,['--experimental-strip-types',
 fileURLToPath(new URL('./audit-recorded-waveforms.mjs',import.meta.url)),'--json'],{encoding:'utf8',maxBuffer:8*1024*1024}));
const median=values=>{
 const sorted=[...values].sort((a,b)=>a-b),mid=Math.floor(sorted.length/2);
 return sorted.length%2?sorted[mid]:(sorted[mid-1]+sorted[mid])/2;
};
const rows=[];
for(const cue of families){
 const takes=audit.all.filter(t=>t.cue===cue);
 if(takes.length<3)throw Error('Insufficient related takes: '+cue);
 const mid=median(takes.map(w=>w.rmsDb));
 for(const {id,rmsDb,peakDb} of takes){
  if(peakDb> -2)throw Error('Peak needs separate review before calibrating '+id);
  const trimDb=Number(Math.max(-3,Math.min(4.5,(mid-rmsDb)*.72,-5-peakDb)).toFixed(2));
  rows.push({id,cue,rmsDb,peakDb,trimDb});
 }
}
writeFileSync(new URL('../audio/TAKE-MIX-CALIBRATION.json',import.meta.url),JSON.stringify({
 method:'48 kHz FFmpeg PCM with the original mono or stereo topology. Use RMS across the registered slice. Move 72% toward the family median; cap at -3/+4.5 dB and aim below -5 dBFS decoded take peak. Preserve waveform dynamics, selection, and spatial/dynamic priorities.',rows
},null,2)+'\n');
const entries=rows.map(({id,trimDb})=>" '"+id+"':"+trimDb+",").join('\n');
writeFileSync(new URL('../src/audio-take-trim.ts',import.meta.url),`// Measured from the checked-in recordings, not a random gain or a limiter.
// Evidence: audio/TAKE-MIX-CALIBRATION.json. Generator: scripts/refresh-audio-take-calibration.mjs.
const trimDb:Readonly<Record<string,number>>=Object.freeze({
${entries}
});
const gains:Readonly<Record<string,number>>=Object.freeze(Object.fromEntries(
 Object.entries(trimDb).map(([id,db])=>[id,10**(db/20)])
));
export function takeTrimGain(id:string){return Object.hasOwn(gains,id)?gains[id]:1;}
`);
console.log('Calibrated '+rows.length+' known takes across '+families.length+' cue families.');
