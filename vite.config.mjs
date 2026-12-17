import {defineConfig} from 'vite';
import {fileURLToPath} from 'node:url';
const entry=path=>fileURLToPath(new URL(path,import.meta.url));
export default defineConfig({build:{rollupOptions:{input:{
  lab:entry('./index.html'),
  ragdoll:entry('./ragdoll.html'),
  equipment:entry('./prototypes/equipment/index.html'),
  fieldKit:entry('./prototypes/equipment/field-kit.html')
}}}});
