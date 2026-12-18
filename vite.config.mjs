import {defineConfig} from 'vite';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
const entry=path=>fileURLToPath(new URL(path,import.meta.url));
const version=JSON.parse(readFileSync(new URL('./package.json',import.meta.url),'utf8')).version;
function revision(){const supplied=process.env.VERCEL_GIT_COMMIT_SHA||process.env.GITHUB_SHA; if(supplied&&/^[a-f0-9]{40}$/i.test(supplied)&&!process.env.GITHUB_ACTIONS)return supplied;try{return execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();}catch{return 'local';}}
const sha=revision();
const buildIdentity={name:'wobble-build-identity',transformIndexHtml(html){return html.replace(/(<span class="version">)v[^<]+(<\/span>)/,`$1v${version} · Build ${sha.slice(0,8)}$2`);}};
export default defineConfig({plugins:[buildIdentity],build:{rollupOptions:{input:{
  lab:entry('./index.html'),
  ragdoll:entry('./ragdoll.html'),
  equipment:entry('./prototypes/equipment/index.html'),
  fieldKit:entry('./prototypes/equipment/field-kit.html'),
  knight:entry('./prototypes/equipment/knight.html'),
  bowman:entry('./prototypes/equipment/bowman.html'),
  powder:entry('./prototypes/equipment/powder-juggler.html')
},output:{manualChunks(id){
  // Keep the large, pinned physics engine cacheable when gameplay changes.
  return id.replaceAll('\\','/').includes('/node_modules/@dimforge/rapier3d-compat/')?'rapier-engine':undefined;
}}}}});
