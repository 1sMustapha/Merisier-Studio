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
  console.log((cond ? 'ok: ' : 'FAIL: ') + msg);
  if (!cond) process.exitCode = 1;
};
const D = () => page.evaluate(() => JSON.parse(localStorage.getItem('mcd-merise') || 'null'));

const project = JSON.parse(fs.readFileSync(path.join(outDir, 'MonProjet.mcd'), 'utf8'));
project.views = {};
await page.goto(URL, { waitUntil: 'networkidle' });
await page.evaluate((d) => {
  localStorage.clear();
  localStorage.setItem('mcd-merise', JSON.stringify(d));
  localStorage.setItem('mcd-lang', 'fr');
  localStorage.setItem('mcd-theme', 'light');
}, project);
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(400);

// --- MCD: keyboard actions, undo, resize handle, marquee, wheel/pan ---
const mcdNodes = page.locator('.react-flow__node');
check((await mcdNodes.count()) === 3, 'MCD nodes loaded from saved project');
let bb = await mcdNodes.nth(0).boundingBox();
await page.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2);
await page.waitForTimeout(300);
let d = await D();
const before = d.n.find((n) => n.name === 'Client');
await page.keyboard.press('ArrowRight');
await page.waitForTimeout(150);
d = await D();
const moved = d.n.find((n) => n.name === 'Client');
check(Math.round(moved.x - before.x) === 10, `arrow key moves node by 10 (${before.x} -> ${moved.x})`);
await page.keyboard.press('Control+z');
await page.waitForTimeout(150);
d = await D();
check(Math.abs(d.n.find((n) => n.name === 'Client').x - before.x) < 0.01, 'Ctrl+Z undoes the move');

// select Client again and resize from se handle
bb = await mcdNodes.nth(0).boundingBox();
await page.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2);
await page.waitForTimeout(350);
const rh = page.locator('.rh[data-h="se"]').first();
check((await page.locator('.rh').count()) === 4, 'four resize handles on selected node');
const hb = await rh.boundingBox();
if (hb) {
  await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
  await page.mouse.down();
  await page.mouse.move(hb.x + 50, hb.y + 30, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(200);
  d = await D();
  const cl = d.n.find((n) => n.name === 'Client');
  check(cl.W > 110 || cl.H > 45, `node resized (${cl.W}x${cl.H})`);
}
await page.keyboard.press('Control+z');
await page.waitForTimeout(150);

// wheel zoom on wrap (ctrl+wheel)
const wrap = await page.locator('#wrap').boundingBox();
await page.mouse.move(wrap.x + wrap.width / 2, wrap.y + wrap.height / 2);
await page.keyboard.down('Control');
await page.mouse.wheel(0, -200);
await page.keyboard.up('Control');
await page.waitForTimeout(200);
const trAfterZoom = await page.evaluate(() => document.querySelector('.react-flow__viewport').style.transform);
check(/scale\(/.test(trAfterZoom), 'ctrl+wheel zoom changes viewport: ' + trAfterZoom);
// reset view by keyboard? reload later not needed; change page triggers fit
await page.mouse.wheel(0, 200);
await page.waitForTimeout(150);

// --- MLD ---
await page.click('#mnav button[data-t="mld"]');
await page.waitForTimeout(500);
const tables = page.locator('.react-flow__node');
check((await tables.count()) === 3, 'MLD tables rendered');
await page.screenshot({ path: path.join(outDir, 'mld-loaded.png') });
// select a table
let tb = await tables.nth(0).boundingBox();
await page.mouse.click(tb.x + tb.width / 2, tb.y + 18);
await page.waitForTimeout(400);
check((await page.locator('#at').count()) === 1, 'table panel opens');
// In MLD mode the source hides #nm and the textarea group via body.vm CSS
check(!(await page.locator('#nm').isVisible()), 'table name input hidden in MLD like the source');
check(!(await page.locator('#at').isVisible()), 'table textarea hidden in MLD like the source');
// table width input
check((await page.locator('#tW').count()) === 1, 'table width input visible');
await page.fill('#tW', '260');
await page.locator('#tW').blur();
await page.waitForTimeout(250);
d = await D();
check(d.mld.t[0].W === 260, `table width applied (${d.mld.t[0].W})`);
await page.click('#treset');
await page.waitForTimeout(200);
d = await D();
check(d.mld.t[0].W === undefined && d.mld.t[0].H === undefined, 'treset removes W/H');
// table resize via handle
const rhT = page.locator('.rh[data-h="se"]').first();
const tbNow = await tables.nth(0).boundingBox();
if (tbNow && (await rhT.count())) {
  const rhb = await rhT.boundingBox();
  await page.mouse.move(rhb.x + rhb.width / 2, rhb.y + rhb.height / 2);
  await page.mouse.down();
  await page.mouse.move(rhb.x + 40, rhb.y + 25, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(200);
  d = await D();
  const t0 = d.mld.t[0];
  check((t0.W || 0) > 190 || (t0.H || 0) > 0, `table resized (${t0.W}x${t0.H})`);
  await page.click('#treset');
  await page.waitForTimeout(150);
  d = await D();
  check(d.mld.t[0].W === undefined && d.mld.t[0].H === undefined, 'treset after drag removes W/H');
}

// route panel + route handles
await page.waitForTimeout(350);
const hit = page.locator('.react-flow__edge path.mldhit').first();
const rk = await hit.getAttribute('data-rk');
const pt = await hit.evaluate((p) => {
  const len = p.getTotalLength();
  const q = p.getPointAtLength(len * 0.5);
  const m = p.getScreenCTM();
  return { x: q.x * m.a + m.e, y: q.y * m.d + m.f };
});
await page.mouse.click(pt.x, pt.y);
await page.waitForTimeout(400);
check((await page.locator('#rCol').count()) === 1, 'route panel open for ' + rk);
check((await page.locator('#rAuto').count()) === 1 && (await page.locator('#rRnd').count()) === 1, 'route panel controls');
// color random/auto
const colBefore = await page.locator('#rCol').inputValue();
await page.click('#rRnd');
await page.waitForTimeout(150);
d = await D();
check(d.mld.routes[rk]?.col && d.mld.routes[rk].col !== colBefore, 'random color stored: ' + JSON.stringify(d.mld.routes[rk]));
await page.click('#rAuto');
await page.waitForTimeout(150);
d = await D();
check(!d.mld.routes[rk]?.col, 'auto color removes col override');
// thickness slider
await page.locator('#swP').click();
await page.waitForTimeout(150);
d = await D();
check(!!d.mld.routes[rk]?.thick || !!d.mld.routes[rk]?.sw, 'thickness toggled: ' + JSON.stringify(d.mld.routes[rk]));
// round toggle
await page.locator('#rRnd').click();
await page.waitForTimeout(100);
// routeh drag (only for orthogonal route: not curve, not line)
let routeKey = rk;
const rhH = page.locator('.routeh').first();
if (await rhH.count()) {
  const hb2 = await rhH.boundingBox();
  await page.mouse.move(hb2.x + hb2.width / 2, hb2.y + hb2.height / 2);
  await page.mouse.down();
  await page.mouse.move(hb2.x + 30, hb2.y + 10, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(200);
  d = await D();
  check(d.mld.routes[rk] && (d.mld.routes[rk].x !== undefined || d.mld.routes[rk].c !== undefined), 'routeh drag stores x/c: ' + JSON.stringify(d.mld.routes[rk]));
} else console.log('note: selected link is a straight line, routeh hidden (source behavior)');
const rp = page.locator('.routep').first();
if (await rp.count()) {
  const pb = await rp.boundingBox();
  await page.mouse.move(pb.x + pb.width / 2, pb.y + pb.height / 2);
  await page.mouse.down();
  await page.mouse.move(pb.x + 10, pb.y + 25, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(200);
  d = await D();
  check(d.mld.routes[rk] && d.mld.routes[rk].ey !== undefined, 'routep drag stores ey: ' + JSON.stringify(d.mld.routes[rk]));
}
await page.screenshot({ path: path.join(outDir, 'mld-routes.png') });

// MLD downloads: PNG + PDF
await page.click('#xDl');
await page.waitForTimeout(100);
let dlP = page.waitForEvent('download');
await page.locator('#mx .opts button').nth(0).click();
let dl = await dlP;
check(/\.png$/.test(dl.suggestedFilename()), 'MLD PNG download: ' + dl.suggestedFilename());
await dl.saveAs(path.join(outDir, dl.suggestedFilename()));
await page.click('#xDl');
await page.waitForTimeout(100);
dlP = page.waitForEvent('download');
await page.locator('#mx .opts button').nth(1).click();
dl = await dlP;
check(/\.pdf$/.test(dl.suggestedFilename()), 'MLD PDF download: ' + dl.suggestedFilename());
await dl.saveAs(path.join(outDir, dl.suggestedFilename()));
const pdfFile = fs.readFileSync(path.join(outDir, dl.suggestedFilename()));
check(pdfFile.slice(0, 5).toString() === '%PDF-', 'PDF file has %PDF header (' + pdfFile.length + ' bytes)');

// MLD page modal
await page.click('#xPg');
await page.waitForTimeout(100);
await page.locator('#mx .opts button').nth(2).click(); // A3 p
await page.waitForTimeout(400);
d = await D();
check(d.mld.page === 'A3 p', 'MLD page changed to A3 p: ' + d.mld.page);
const pgRect = await page.locator('.mld-page').boundingBox();
check(pgRect && Math.abs(pgRect.width / pgRect.height - 297 / 420) < 0.02, 'MLD page rect A3 portrait ratio');
await page.click('#xPg');
await page.waitForTimeout(100);
await page.locator('#mx .opts button').nth(3).click(); // A3 l
await page.waitForTimeout(300);

// --- Dictionary page: delete rows selection, PDF ---
await page.click('#mnav button[data-t="dict"]');
await page.waitForTimeout(300);
check((await page.locator('#mview .tw tbody tr').count()) === 2, 'dictionary has 2 rows');
await page.locator('#mview .tw tbody tr').first().locator('input.ck').check();
await page.waitForTimeout(100);
check((await page.locator('.selbar').innerText()).includes('1'), 'selection bar shows count');
await page.click('#dc');
await page.waitForTimeout(100);
check((await page.locator('#mview .tw tbody tr').count()) === 2, 'clear selection keeps rows');
dlP = page.waitForEvent('download');
await page.click('#dpdf');
dl = await dlP;
check(/dictionnaire\.pdf$/.test(dl.suggestedFilename()), 'dictionary PDF: ' + dl.suggestedFilename());
// add a row then delete it
await page.click('#add');
await page.fill('#mview tbody tr:last-child [data-f="c"]', 'tmp');
await page.locator('#mview tbody tr:last-child [data-f="c"]').blur();
await page.waitForTimeout(100);
check((await page.locator('#mview .tw tbody tr').count()) === 3, 'dictionary row added');
await page.click('#mview tbody tr:last-child [data-del]');
await page.waitForTimeout(100);
check((await page.locator('#mview .tw tbody tr').count()) === 2, 'dictionary row deleted');

// --- SQL page: 4 dialects, download, warnings ---
await page.click('#mnav button[data-t="sql"]');
await page.waitForTimeout(300);
check((await page.locator('pre.sql').count()) === 1, 'SQL page visible');
for (const db of ['mysql', 'postgres', 'sqlite', 'sqlserver']) {
  await page.selectOption('#db', db);
  await page.waitForTimeout(100);
  const code = await page.locator('pre.sql').innerText();
  check(code.includes('CREATE TABLE'), `SQL generated for ${db} (${code.split('\n').length} lines)`);
}
dlP = page.waitForEvent('download');
await page.click('#dl');
dl = await dlP;
check(/\.sql$/.test(dl.suggestedFilename()), 'SQL download: ' + dl.suggestedFilename());

// --- Language switch while on SQL: labels update ---
await page.locator('#bSet').click();
await page.waitForTimeout(100);
await page.selectOption('#sl', 'ar');
await page.waitForTimeout(250);
check((await page.locator('#cp').innerText()).includes('نسخ'), 'SQL buttons localized in Arabic');
await page.selectOption('#sl', 'fr');
await page.waitForTimeout(250);
await page.click('#st button');
await page.waitForTimeout(100);

// --- Mobile: hamburger menu at 390 ---
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(400);
check((await page.locator('#bMenu').evaluate((e) => getComputedStyle(e).display)) === 'block', 'hamburger visible at 390');
await page.click('#bMenu');
await page.waitForTimeout(150);
check(await page.locator('#nr').evaluate((e) => e.classList.contains('open')), 'menu opens');
const navOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
check(navOverflow <= 0, 'no horizontal overflow at 390 with menu open: ' + navOverflow);
await page.screenshot({ path: path.join(outDir, 'mobile-menu-390.png') });
await page.click('#bSet');
await page.waitForTimeout(150);
check(await page.locator('#st').evaluate((e) => e.open), 'settings opens from hamburger');
await page.selectOption('#sm', 'dark');
await page.waitForTimeout(200);
check((await page.evaluate(() => document.documentElement.dataset.theme)) === 'dark', 'dark theme from mobile settings');
await page.click('#st button');
await page.waitForTimeout(100);
await page.locator('#bSet').count();
// close menu by clicking outside
await page.mouse.click(20, 300);
await page.waitForTimeout(100);

// --- Old .mcd import (no format/version fields) ---
const oldFile = JSON.parse(JSON.stringify(project));
delete oldFile.format;
delete oldFile.version;
const oldPath = path.join(outDir, 'old.mcd');
fs.writeFileSync(oldPath, JSON.stringify(oldFile));
await page.setViewportSize({ width: 1280, height: 800 });
await page.waitForTimeout(300);
await page.click('#mnav button[data-t="mcd"]');
await page.waitForTimeout(300);
const fc = page.waitForEvent('filechooser');
await page.click('#bImpNav');
await page.waitForTimeout(250);
if (await page.locator('#ask').evaluate((e) => e.open)) {
  // choose skip? guard buttons: save/skip/cancel. Use skip (second)
  await page.locator('#ask button').nth(1).click();
  await page.waitForTimeout(200);
}
const chooser = await fc;
await chooser.setFiles(oldPath);
await page.waitForTimeout(400);
d = await D();
check(d && d.name === 'MonProjet' && d.n.length === 3 && d.l.length === 2, 'legacy .mcd imports without loss');

console.log('errors:', errors.length ? errors : 'none');
await browser.close();
