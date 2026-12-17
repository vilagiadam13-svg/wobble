import {defineConfig} from 'vite';
import {fileURLToPath} from 'node:url';
export default defineConfig({build:{rollupOptions:{input:{lab:fileURLToPath(new URL('./index.html',import.meta.url)),ragdoll:fileURLToPath(new URL('./ragdoll.html',import.meta.url)),knight:fileURLToPath(new URL('./prototypes/equipment/knight.html',import.meta.url))}}}});