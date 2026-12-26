// Rebuild the inexpensive field photographs used on tickets and static devices.
// Run from the project root with Playwright Chromium or a local chromium install.
import { chromium } from '@playwright/test';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';

const photos = [
  ['depot','County depot','dusk'],
  ['ferry','Ferry landing','dawn'],
  ['pump','Pumping station','night'],
  ['cistern','Cistern','day'],
  ['office','Motel office','dawn'],
  ['neon','Motel office','night',{restored:true,signStage:3}],
  ['garage','Garage','day'],
  ['van','Garage','dusk',{van:true}],
  ['clinic','Clinic','dusk'],
  ['diner','Diner','night'],
  ['yard','Courtyard','day'],
  ['bed','Courtyard','dawn',{garden:1}],
  ['garden','Courtyard','day',{garden:2}],
];
const dir = 'public/vacancy/assets/sites';
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({
  executablePath: existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined,
  args: ['--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage();
  await page.setContent('<canvas width="672" height="420"></canvas>');
  for (const name of ['field-models','street-buildings','street-renderer']) {
    await page.addScriptTag({path:'public/vacancy/'+name+'.js'});
  }
  await page.evaluate(() => { window.renderer = window.VacancyStreetRenderer.create(document.querySelector('canvas')); });
  for (const [id,place,sky,details] of photos) {
    const result = await page.evaluate(snapshot => {
      window.renderer.load(snapshot);
      window.renderer.draw(1,0,0,0);
      return document.querySelector('canvas').toDataURL('image/webp',.79);
    }, {place, sky, level:1, garden:0, ...details});
    if (!result.startsWith('data:image/webp;base64,')) throw new Error('WebP encoding failed');
    writeFileSync(dir+'/'+id+'.webp', Buffer.from(result.split(',')[1],'base64'));
  }
} finally {
  await browser.close();
}
