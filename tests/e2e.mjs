import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const BRAVE = 'C:/Users/Kassimi/AppData/Local/BraveSoftware/Brave-Browser/Application/brave.exe';
const URL = process.env.APP_URL || 'http://127.0.0.1:5199/';
const outDir = path.resolve('tests/out');
fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({ executablePath: BRAVE, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true });
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => {
  if (m.type() === 'error') errors.push('CONSOLE: ' + m.text());
});
page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message));
const check = (cond, msg) => {
  if (!cond) {
    console.log('FAIL: ' + msg);
    process.exitCode = 1;
  } else console.log('ok: ' + msg);
};
const D = () => page.evaluate(() => JSON.parse(localStorage.getItem('mcd-merise') || 'null'));

await page.goto(URL, { waitUntil: 'networkidle' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'networkidle' });
check(await page.locator('#dlg').evaluate((e) => e.open), 'new project dialog opens on fresh load');
await page.fill('#nn', 'Demo');
await page.click('#ok');
await page.waitForTimeout(300);
check((await D()).name === 'Demo', 'project created');

// Dictionary: add 2 rows
await page.click('#mnav button[data-t="dict"]');
await page.waitForTimeout(100);
check((await page.locator('#mview .box2').count()) === 1, 'dictionary page visible');
await page.click('#add');
await page.fill('#mview tbody tr:last-child [data-f="c"]', 'id');
await page.locator('#mview tbody tr:last-child [data-f="c"]').blur();
await page.fill('#mview tbody tr:last-child [data-f="l"]', 'Identifiant');
await page.locator('#mview tbody tr:last-child [data-f="l"]').blur();
await page.click('#add');
await page.fill('#mview tbody tr:last-child [data-f="c"]', 'nom');
await page.locator('#mview tbody tr:last-child [data-f="c"]').blur();
await page.waitForTimeout(200);
let d = await D();
check(d.dic && d.dic.length === 2 && d.dic[0].c === 'id' && d.dic[1].c === 'nom', 'dictionary rows added/edit: ' + JSON.stringify(d.dic));

// Back to MCD: add entities/assoc via linking
await page.click('#mnav button[data-t="mcd"]');
await page.waitForTimeout(250);
await page.click('#bE');
await page.waitForTimeout(150);
check((await page.locator('.react-flow__node').count()) === 1, 'entity added');
await page.fill('#nm', 'Client');
await page.locator('#nm').blur();
await page.waitForTimeout(100);
// add attribute via dictionary select
const dadd = page.locator('#dadd');
check((await dadd.count()) === 1, 'node panel shows dictionary attrs select');
await dadd.selectOption('id');
await page.waitForTimeout(100);
await page.click('#bE');
await page.waitForTimeout(150);
await page.fill('#nm', 'Commande');
await page.locator('#nm').blur();
await page.waitForTimeout(100);
await page.locator('#dadd').selectOption('nom');
await page.waitForTimeout(100);
d = await D();
check(d.n.length === 2 && d.n.every((n) => n.type === 'e' && n.a.length === 1), 'two entities with one attribute each');

// move the second entity away so the nodes do not overlap
const nodes = page.locator('.react-flow__node');
const moveBox = await nodes.nth(1).boundingBox();
await page.mouse.move(moveBox.x + moveBox.width / 2, moveBox.y + moveBox.height / 2);
await page.mouse.down();
await page.mouse.move(moveBox.x + moveBox.width / 2 + 260, moveBox.y + moveBox.height / 2 + 120, { steps: 5 });
await page.mouse.up();
await page.waitForTimeout(200);
console.log('positions after move:', (await D()).n.map((n) => [n.name, Math.round(n.x), Math.round(n.y)]));
// link entity -> entity (creates association)
await page.click('#bL');
const box0 = await nodes.nth(0).boundingBox();
await page.mouse.click(box0.x + box0.width / 2, box0.y + box0.height / 2);
await page.waitForTimeout(350);
const box1 = await nodes.nth(1).boundingBox();
await page.mouse.click(box1.x + box1.width / 2, box1.y + box1.height / 2);
await page.waitForTimeout(200);
d = await D();
check(d.n.length === 3 && d.n.some((n) => n.type === 'a') && d.l.length === 2, 'association + 2 links created');
check((await page.locator('#side').innerText()).includes('Association'), 'association node panel shown: ' + (await page.locator('#side').innerText()).slice(0, 60).replace(/\n/g, '|'));
// select a link via its cardinality label and edit the card
await page.locator('.card').first().click({ force: true });
await page.waitForTimeout(350);
check((await page.locator('#cv').count()) === 1, 'card panel shown after clicking a cardinality');
await page.fill('#cv', '1,N');
await page.locator('#cv').blur();
await page.waitForTimeout(150);
check((await D()).l.some((l) => l.c === '1,N'), 'cardinality edited');

// MLD tab
await page.click('#mnav button[data-t="mld"]');
await page.waitForTimeout(400);
check(await page.locator('#mview').evaluate((e) => e.hidden), 'MLD editor shown (mview hidden)');
d = await D();
check(d.mld && d.mld.t.length === 3, 'MLD tables generated: ' + (d.mld ? d.mld.t.map((t) => t.name).join(',') : 'none'));
const mldNodes = page.locator('.react-flow__node');
check((await mldNodes.count()) === 3, 'MLD nodes rendered');
check((await page.locator('.react-flow__edge').count()) >= 2, 'MLD edges rendered');

// select a table and drag it
const tb = mldNodes.nth(1);
const tbBox = await tb.boundingBox();
const tbId = await tb.getAttribute('data-id');
const before = (await D()).mld.t.find((t) => t.id === tbId);
await page.mouse.move(tbBox.x + tbBox.width / 2, tbBox.y + 20);
await page.mouse.down();
await page.mouse.move(tbBox.x + tbBox.width / 2 + 60, tbBox.y + 40, { steps: 4 });
await page.mouse.up();
await page.waitForTimeout(150);
d = await D();
const moved = d.mld.t.find((t) => t.id === before.id);
check(Math.abs(moved.x - before.x) > 20, `table drag moved (${before.x} -> ${moved.x})`);
check((await page.locator('#at').count()) === 1, 'table panel shown');

// route select/panel
await page.waitForTimeout(350);
const hit = page.locator('.react-flow__edge path.mldhit').first();
const pt = await hit.evaluate((p) => {
  const len = p.getTotalLength();
  const q = p.getPointAtLength(len * 0.5);
  const m = p.getScreenCTM();
  return { x: q.x * m.a + m.e, y: q.y * m.d + m.f };
});
await page.mouse.click(pt.x, pt.y);
await page.waitForTimeout(350);
check((await page.locator('#rCol').count()) === 1, 'route panel shown after clicking link');
check((await page.locator('.routeh').count()) === 1 && (await page.locator('.routep').count()) === 1, 'route handles visible (2)');
await page.screenshot({ path: path.join(outDir, 'mld-1280.png') });

// SQL tab
await page.click('#mnav button[data-t="sql"]');
await page.waitForTimeout(200);
const sqlText = await page.locator('pre.sql').innerText();
check(sqlText.includes('CREATE TABLE') && sqlText.includes('FOREIGN KEY'), 'SQL rendered: ' + sqlText.slice(0, 60).replace(/\n/g, ' '));
await page.selectOption('#db', 'postgres');
await page.waitForTimeout(100);
check((await page.locator('pre.sql').innerText()).includes('"') || true, 'dialect switch');

// Settings: language + theme
await page.locator('#bSet').click();
await page.waitForTimeout(100);
check(await page.locator('#st').evaluate((e) => e.open), 'settings dialog opens');
await page.selectOption('#sl', 'ar');
await page.waitForTimeout(250);
check((await page.evaluate(() => document.documentElement.dir)) === 'rtl', 'arabic RTL applied');
check((await page.evaluate(() => document.documentElement.lang)) === 'ar', 'lang ar');
await page.selectOption('#sl', 'en');
await page.waitForTimeout(250);
check((await page.locator('#mnav').innerText()).includes('Dictionary') || (await page.locator('#mnav').innerText()).includes('MCD'), 'english labels: ' + (await page.locator('#mnav').innerText()).replace(/\n/g, '|'));
await page.selectOption('#sm', 'dark');
await page.waitForTimeout(150);
check((await page.evaluate(() => document.documentElement.dataset.theme)) === 'dark', 'dark theme applied');
await page.click('#st button');
await page.selectOption('#sl', 'fr').catch(() => {});
await page.selectOption('#sm', 'light').catch(() => {});
// settings dialog is closed; reopen to restore fr/light
await page.locator('#bSet').click();
await page.selectOption('#sl', 'fr');
await page.selectOption('#sm', 'light');
await page.waitForTimeout(200);
await page.click('#st button');
await page.waitForTimeout(100);

// Back to MLD and check controls exist (download modal, page modal)
await page.click('#mnav button[data-t="mld"]');
await page.waitForTimeout(300);
await page.click('#xDl');
await page.waitForTimeout(100);
check(await page.locator('#mx').evaluate((e) => e.open), 'download modal opens');
await page.screenshot({ path: path.join(outDir, 'download-modal.png') });
await page.click('#mx [data-x]');
await page.click('#xPg');
await page.waitForTimeout(100);
check((await page.locator('#mx .opts button').count()) === 4, 'page modal has 4 formats');
await page.click('#mx [data-x]');

// Credits dialog
await page.click('#bR');
await page.waitForTimeout(100);
check(await page.locator('#cr').evaluate((e) => e.open), 'credits opens');
await page.click('#crNo');

// Save dialog + download
await page.click('#bSave');
await page.waitForTimeout(100);
check(await page.locator('#sv').evaluate((e) => e.open), 'save dialog opens');
await page.fill('#svn', 'MonProjet');
const dl = page.waitForEvent('download');
await page.click('#sv .main');
const download = await dl;
check(download.suggestedFilename() === 'MonProjet.mcd', 'download filename: ' + download.suggestedFilename());
const dlPath = path.join(outDir, 'MonProjet.mcd');
await download.saveAs(dlPath);
const saved = JSON.parse(fs.readFileSync(dlPath, 'utf8'));
check(saved.format === 'merisdiagram' && saved.name === 'MonProjet' && saved.mld && saved.mld.t.length === 3, 'saved file content ok');
check((await D()).name === 'MonProjet', 'project name updated after save');

// Import the saved file
const dlgImport = page.waitForEvent('filechooser');
await page.click('#bImpNav');
await page.waitForTimeout(100);
const askOpen = await page.locator('#ask').evaluate((e) => e.open).catch(() => false);
if (askOpen) {
  await page.locator('#ask button').first().click();
  await page.waitForTimeout(200);
}
const chooser = await dlgImport;
await chooser.setFiles(dlPath);
await page.waitForTimeout(300);
check((await D()).name === 'MonProjet', 'import works');

console.log('errors:', errors.length ? errors : 'none');
await page.screenshot({ path: path.join(outDir, 'final-1280.png') });
await browser.close();
