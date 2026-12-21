import fs from 'node:fs';
import path from 'node:path';
const args=process.argv.slice(2),options={};
for(let i=0;i<args.length;i+=2)options[args[i].replace(/^--/,'')]=args[i+1];
if(!options.title||!options.file){console.error('Usage: npm run add:art -- --title "Artwork name" --category Geometry --file /path/to/sketch.js --description "What it does"');process.exit(1);}
const categories=['Geometry','Particles','Nature','Sound','Pixels','Play','Studies'];
const category=options.category||'Studies';if(!categories.includes(category))throw new Error('Unknown category');
const slug=options.title.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
if(!slug)throw new Error('The title needs at least one Latin letter or number for its artwork URL.');
const id='new-'+slug;
const root=process.cwd(),catalogPath=path.join(root,'src/data/custom.json');
const items=JSON.parse(fs.readFileSync(catalogPath,'utf8'));if(items.some(x=>x.id===id))throw new Error('This artwork already exists. Choose a unique title.');
const code=fs.readFileSync(path.resolve(options.file),'utf8');
if(!/function\s+setup\s*\(/.test(code))throw new Error('Provide a p5.js global-mode sketch with function setup().');
const dir=path.join(root,'public','art',id);if(fs.existsSync(dir))throw new Error('Artwork files already exist at this URL. Choose a unique title.');fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(path.join(dir,'sketch.js'),code);fs.writeFileSync(path.join(dir,'source.txt'),code);
const html=`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;overflow:hidden}canvas{display:block}</style><script>addEventListener('error',e=>parent.postMessage({type:'gen-error',message:e.message},'*'));addEventListener('unhandledrejection',e=>parent.postMessage({type:'gen-error',message:String(e.reason)},'*'));addEventListener('message',e=>{if(e.source===parent&&e.data?.type==='gen-control'){if(e.data.action==='pause'){window.noLoop?.();window.genPause?.();}if(e.data.action==='play'){window.loop?.();window.genPlay?.();}if(e.data.action==='save')window.saveCanvas?.('gen-artwork','png');}});addEventListener('load',()=>parent.postMessage({type:'gen-ready'},'*'));</script></head><body><script src="/vendor/p5.min.js"></script><script src="sketch.js"></script></body></html>`;
fs.writeFileSync(path.join(dir,'index.html'),html);
items.push({id,title:options.title,category,description:options.description||'An independent generative study.',technologies:['p5.js'],origin:'experiment',sourcePath:'',archivePath:'',entryFiles:['sketch.js'],status:'legacy',legacyUrl:`/art/${id}/index.html`,sourceUrl:`/art/${id}/source.txt`,featured:options.featured==='true'});
fs.writeFileSync(catalogPath,JSON.stringify(items,null,2)+'\n');console.log(`Added ${options.title}. Run npm run build to include it in the museum.`);
