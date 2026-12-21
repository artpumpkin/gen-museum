import { chromium } from '@playwright/test';
import { preview } from 'vite';
import { readFileSync, writeFileSync } from 'node:fs';

const catalog = JSON.parse(readFileSync('src/data/custom.json', 'utf8'));
const capture = process.argv.includes('--capture');

const previews = JSON.parse(readFileSync('src/data/preview-overrides.json', 'utf8'));
const server = await preview({preview:{host:'127.0.0.1',port:0}});
try {
  const base = 'http://127.0.0.1:' + server.httpServer.address().port;
  const browser = await chromium.launch({args:['--enable-unsafe-swiftshader']});
  try {
    for (const item of catalog) {
      const page = await browser.newPage({viewport:{width:640,height:700}});
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      if (capture) {
        await page.goto(base + item.legacyUrl);
        await page.mouse.move(266, 320);
        await page.waitForFunction(() => window.frameCount >= 40);
        if (item.id === 'new-spirograph') await page.evaluate(() => window.redraw(380));
        previews[item.id] = '/previews/' + item.id + '.png';
        await page.screenshot({path:'public' + previews[item.id]});
      }
      await page.goto(base + '/?art=' + encodeURIComponent(item.id));
      await page.frameLocator('.iframe-stage iframe').locator('canvas').first().waitFor({state:'visible',timeout:10000});
      await page.getByRole('button',{name:'Close artwork',exact:true}).click();
      if (errors.length) throw new Error(errors.join(', '));
      console.log('OK', item.title);
      await page.close();
    }
    if (capture) writeFileSync('src/data/preview-overrides.json', JSON.stringify(previews,null,2)+'\n');
  } finally { await browser.close(); }
} finally { server.httpServer.close(); }
