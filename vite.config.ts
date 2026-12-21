import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import curation from './src/data/curation.json';
const hiddenIds = new Set(Object.keys(curation.hidden));
// Keep machine paths and backup provenance in the local catalog, out of the published bundle.
export default defineConfig({
 plugins: [react(), {name:'public-catalog', enforce:'pre', transform(code,id){
  if (['/src/data/imported.json', '/src/data/custom.json'].some(file => id.split('?')[0].endsWith(file))) {
   const items=JSON.parse(code).filter((item:Record<string,unknown>)=>item.origin !== 'work' && !hiddenIds.has(String(item.id)))
    .map((item:Record<string,unknown>)=>({...item,sourcePath:'',archivePath:'',variantPaths:undefined}));
   return JSON.stringify(items);
  }
 }}],
 server: { cors: true, watch: { ignored: ['**/tests/artifacts/**', '**/archive/**', '**/work/**'] } }
});
