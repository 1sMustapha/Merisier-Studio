import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const BRAVE = 'C:/Users/Kassimi/AppData/Local/BraveSoftware/Brave-Browser/Application/brave.exe';
const WS = path.resolve('..');
const DIST = path.resolve('dist');
const outDir = path.resolve('tests/out');
fs.mkdirSync(outDir, { recursive: true });

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' };
function serve(root, port) {
  const srv = http.createServer((req, res) => {
    const u = decodeURIComponent((req.url || '/').split('?')[0]);
    const file = path.join(root, u === '/' ? 'index.html' : u);
    if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404);
      res.end('not found');
      return;
    }
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => srv.listen(port, '127.0.0.1', () => resolve(srv)));
}

const s1 = await serve(WS, 5310);
const s2 = await serve(DIST, 5311);

const project = JSON.parse(fs.readFileSync('tests/out/MonProjet.mcd', 'utf8'));
project.views = {};
const seed = {
  'mcd-merise': JSON.stringify(project),
};

const sizes = [
  { w: 360, h: 800 },
  { w: 390, h: 844 },
  { w: 820, h: 1180 },
  { w: 1366, h: 768 },
  { w: 1600, h: 900 },
];
const langs = ['fr', 'ar', 'en'];
const themes = ['light', 'dark'];

const measure = () => {
  const R = (sel) => {
    const e = document.querySelector(sel);
    if (!e) return null;
    const r = e.getBoundingClientRect();
    const c = getComputedStyle(e);
    return { x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1), d: c.display, v: c.visibility };
  };
  const pageSel = document.querySelector('#c .page') ? '#c .page' : '.mld-page';
  const pg = document.querySelector(pageSel);
  const nodes = [...document.querySelectorAll('#c .n, .react-flow__node')].map((n) => {
    const r = n.getBoundingClientRect();
    return { t: (+r.x.toFixed(0)) + ',' + (+r.y.toFixed(0)) + ',' + (+r.width.toFixed(0)) + ',' + (+r.height.toFixed(0)), txt: (n.textContent || '').trim().slice(0, 16) };
  });
  const tabs = [...document.querySelectorAll('#mnav button')].map((b) => {
    const r = b.getBoundingClientRect();
    return { t: b.textContent.trim(), x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), on: b.classList.contains('on') };
  });
  const navKids = [...document.querySelectorAll('nav > *')].filter((e) => getComputedStyle(e).display !== 'none').map((e) => {
    const r = e.getBoundingClientRect();
    return { id: e.id || e.className, x: +r.x.toFixed(0), y: +r.y.toFixed(0), w: +r.width.toFixed(0), h: +r.height.toFixed(0) };
  });
  return {
    doc: { sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, sh: document.documentElement.scrollHeight, ch: document.documentElement.clientHeight },
    nav: R('nav'),
    nl: R('#nl'),
    mnav: R('#mnav'),
    nr: R('#nr'),
    side: R('#side'),
    shell: R('.shell'),
    rail: R('.rail'),
    wrap: R('#wrap'),
    page: pg ? { ...R(pageSel), bg: getComputedStyle(pg).fill || getComputedStyle(pg).backgroundColor } : null,
    tabs,
    navKids,
    nodes,
    sbH: !!document.querySelector('#sbH:not([hidden])'),
    sbV: !!document.querySelector('#sbV:not([hidden])'),
    sideText: (document.querySelector('#side')?.innerText || '').replace(/\s+/g, ' ').slice(0, 100),
    railText: (document.querySelector('.rail')?.innerText || '').replace(/\s+/g, ' ').slice(0, 100),
  };
};

const browser = await chromium.launch({ executablePath: BRAVE, headless: true });
const diffs = [];
const shotCombos = new Set(['360-fr-light', '390-ar-dark', '820-en-light', '1366-fr-dark', '1600-en-dark']);
const pageErrors = [];

for (const { w, h } of sizes) {
  for (const lang of langs) {
    for (const theme of themes) {
      const combo = `${w}-${lang}-${theme}`;
      const results = {};
      for (const [name, port] of [['src', 5310], ['app', 5311]]) {
        const ctx = await browser.newContext({ viewport: { width: w, height: h } });
        await ctx.addInitScript(({ seed, lang, theme }) => {
          try {
            for (const [k, v] of Object.entries(seed)) localStorage.setItem(k, v);
            localStorage.setItem('mcd-lang', lang);
            localStorage.setItem('mcd-theme', theme);
          } catch {}
        }, { seed, lang, theme });
        const page = await ctx.newPage();
        page.on('pageerror', (e) => pageErrors.push(`${name} ${combo}: ${e.message}`));
        page.on('console', (m) => {
          if (m.type() === 'error') pageErrors.push(`${name} ${combo}: ${m.text()}`);
        });
        await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle' });
        await page.waitForTimeout(500);
        results[name] = await page.evaluate(measure);
        if (shotCombos.has(combo)) await page.screenshot({ path: path.join(outDir, `cmp-${name}-${combo}.png`) });
        await ctx.close();
      }
      const s = results.src;
      const a = results.app;
      const problems = [];
      const cmp = (label, x, y, tol = 2) => {
        if (!x && !y) return;
        if (!x || !y) {
          problems.push(`${label}: ${x ? 'only src' : 'only app'}`);
          return;
        }
        for (const k of ['x', 'y', 'w', 'h']) {
          if (x[k] === undefined || y[k] === undefined) continue;
          if (Math.abs(x[k] - y[k]) > tol) problems.push(`${label}.${k}: src=${x[k]} app=${y[k]}`);
        }
      };
      cmp('nav', s.nav, a.nav);
      cmp('nl', s.nl, a.nl);
      cmp('mnav', s.mnav, a.mnav);
      cmp('nr', s.nr, a.nr);
      cmp('side', s.side, a.side);
      cmp('shell', s.shell, a.shell);
      cmp('rail', s.rail, a.rail);
      cmp('wrap', s.wrap, a.wrap);
      if (s.page && a.page) {
        cmp('page', { x: s.page.x + s.wrap.x, y: s.page.y + s.wrap.y, w: s.page.w, h: s.page.h }, { x: a.page.x + a.wrap.x, y: a.page.y + a.wrap.y, w: a.page.w, h: a.page.h }, 4);
      } else if (!!s.page !== !!a.page) problems.push(`page: src=${!!s.page} app=${!!a.page}`);
      if (s.sbH !== a.sbH) problems.push(`sbH src=${s.sbH} app=${a.sbH}`);
      if (s.sbV !== a.sbV) problems.push(`sbV src=${s.sbV} app=${a.sbV}`);
      if (s.doc.sw > s.doc.cw + 1 || a.doc.sw > a.doc.cw + 1) problems.push(`h-overflow src=${s.doc.sw}/${s.doc.cw} app=${a.doc.sw}/${a.doc.cw}`);
      if (s.doc.sh > s.doc.ch + 1 || a.doc.sh > a.doc.ch + 1) problems.push(`v-overflow src=${s.doc.sh}/${s.doc.ch} app=${a.doc.sh}/${a.doc.ch}`);
      const st = s.tabs.map((t) => `${t.t}@${t.x},${t.y},${t.w}`).join(' | ');
      const at = a.tabs.map((t) => `${t.t}@${t.x},${t.y},${t.w}`).join(' | ');
      if (st !== at) problems.push(`tabs: src[${st}] app[${at}]`);
      const sk = s.navKids.map((k) => `${k.id}@${k.x},${k.y},${k.w}`).join(' | ');
      const ak = a.navKids.map((k) => `${k.id}@${k.x},${k.y},${k.w}`).join(' | ');
      if (sk !== ak) problems.push(`navKids: src[${sk}] app[${ak}]`);
      if (s.nodes.length !== a.nodes.length) problems.push(`nodes count src=${s.nodes.length} app=${a.nodes.length}`);
      else {
        for (let i = 0; i < s.nodes.length; i++) {
          if (s.nodes[i].t !== a.nodes[i].t) problems.push(`node${i}: src=${s.nodes[i].t}(${s.nodes[i].txt}) app=${a.nodes[i].t}(${a.nodes[i].txt})`);
        }
      }
      if (s.sideText !== a.sideText) problems.push(`sideText: src="${s.sideText}" app="${a.sideText}"`);
      if (s.railText !== a.railText) problems.push(`railText: src="${s.railText}" app="${a.railText}"`);
      if (problems.length) diffs.push({ combo, problems });
      console.log(combo, problems.length ? 'DIFF ' + problems.length : 'ok');
    }
  }
}

for (const d of diffs) {
  console.log('\n=== ' + d.combo);
  for (const p of d.problems) console.log('  ' + p);
}
console.log('\npageErrors:', pageErrors.length ? pageErrors : 'none');
fs.writeFileSync(path.join(outDir, 'compare.json'), JSON.stringify({ diffs, pageErrors }, null, 2));
await browser.close();
s1.close();
s2.close();
