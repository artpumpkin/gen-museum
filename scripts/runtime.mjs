import { mkdirSync, copyFileSync } from 'node:fs';
mkdirSync('public/vendor', {recursive:true});
copyFileSync('node_modules/p5/lib/p5.min.js', 'public/vendor/p5.min.js');
copyFileSync('node_modules/p5/license.txt', 'public/vendor/p5-license.txt');
