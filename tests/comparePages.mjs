import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const BRAVE = 'C:/Users/Kassimi/AppData/Local/BraveSoftware/Brave-Browser/Application/brave.exe';
const WS = path.resolve('..');
const DIST = path.resolve('dist');
const outDir = path.resolve('tests/out');
const MIME = { '.html': 'text/html; charset=utf-8' };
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
const combos = [
  { w: 1366, h: 768, lang: 'fr', theme: 'light' },
  { w: 390, h: 844, lang: 'ar', theme: 'dark' },
  { w: 820, h: 1180, lang: 'en', theme: 'light' },
  { w: 1600, h: 900, lang: 'ar', theme: 'light' },
];

const browser = await chromium.launch({ executablePath: BRAVE, headless: true });
const problemsAll = [];
for (const c of combos) {
  const tag = `${c.w}-${c.lang}-${c.theme}`;
  for (const tab of ['dict', 'mld', 'sql']) {
    const res = {};
    for (const [name, port] of [['src', 5310], ['app', 5311]]) {
      const ctx = await browser.newContext({ viewport: { width: c.w, height: c.h } });
      await ctx.addInitScript(({ project, c }) => {
        localStorage.setItem('mcd-merise', JSON.stringify(project));
        localStorage.setItem('mcd-lang', c.lang);
        localStorage.setItem('mcd-theme', c.theme);
      }, { project, c });
      const page = await ctx.newPage();
      const errs = [];
      page.on('pageerror', (e) => errs.push(e.message));
      page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
      await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(400);
      await page.click(`#mnav button[data-t="${tab}"]`);
      await page.waitForTimeout(600);
      res[name] = await page.evaluate((tab) => {
        const rect = (sel) => {
          const e = document.querySelector(sel);
          if (!e) return null;
          const r = e.getBoundingClientRect();
          const s = getComputedStyle(e);
          return { x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1), bg: s.backgroundColor, color: s.color };
        };
        const base = {
          sw: document.documentElement.scrollWidth,
          cw: document.documentElement.clientWidth,
          sh: document.documentElement.scrollHeight,
          ch: document.documentElement.clientHeight,
          mview: rect('#mview'),
          box2: rect('.box2'),
          tabOn: document.querySelector('#mnav .on')?.textContent.trim(),
        };
        if (tab === 'dict') {
          return {
            ...base,
            h2: document.querySelector('.box2 h2')?.textContent.trim(),
            heads: [...document.querySelectorAll('.box2 thead th')].map((e) => e.textContent.trim()),
            rows: [...document.querySelectorAll('.box2 tbody tr')].map((tr) => [...tr.querySelectorAll('input,select')].map((i) => i.type === 'checkbox' ? i.checked : i.value)),
            btns: [...document.querySelectorAll('.box2 .bar button')].map((b) => b.textContent.trim()),
            tableW: rect('.box2 table'),
          };
        }
        if (tab === 'mld') {
          const tables = [...document.querySelectorAll('#c .n, .react-flow__node')].map((n) => {
            const r = n.getBoundingClientRect();
            const rectEl = n.querySelector('rect');
            const t = n.querySelector('text');
            return { t: (+r.x.toFixed(0)) + ',' + (+r.y.toFixed(0)) + ',' + (+r.width.toFixed(0)) + ',' + (+r.height.toFixed(0)), txt: (t?.textContent || '').trim(), bow: rectEl ? getComputedStyle(rectEl).stroke : '' };
          });
          const pg = document.querySelector('#c .page, .mld-page');
          const pr = pg ? pg.getBoundingClientRect() : null;
          return {
            ...base,
            side: (document.querySelector('#side')?.innerText || '').replace(/\s+/g, ' ').slice(0, 80),
            rail: [...document.querySelectorAll('.rail button')].filter((b) => getComputedStyle(b).display !== 'none').map((b) => b.id),
            page: pr ? { x: +pr.x.toFixed(0), y: +pr.y.toFixed(0), w: +pr.width.toFixed(0), h: +pr.height.toFixed(0) } : null,
            tables,
            edges: [...document.querySelectorAll('path.mldln')].map((p) => p.getAttribute('d')).sort(),
          };
        }
        const pre = document.querySelector('pre.sql');
        return {
          ...base,
          db: document.querySelector('#db')?.value,
          sql: pre ? pre.innerText : null,
          sqlBg: pre ? getComputedStyle(pre).backgroundColor : null,
          sqlColor: pre ? getComputedStyle(pre).color : null,
          details: document.querySelector('.ed details summary')?.textContent.trim() || null,
          etop: rect('.etop'),
          sqlRect: rect('pre.sql'),
          buttons: [...document.querySelectorAll('.etop button')].map((b) => b.textContent.trim()),
        };
      }, tab);
      if (errs.length) res[name].errs = errs;
      await ctx.close();
    }
    const s = res.src;
    const a = res.app;
    const probs = [];
    for (const k of ['sw', 'cw', 'sh', 'ch', 'tabOn']) if (s[k] !== a[k]) probs.push(`${k}: src=${s[k]} app=${a[k]}`);
    for (const k of ['mview', 'box2', 'tableW', 'etop', 'sqlRect']) {
      if (!s[k] && !a[k]) continue;
      if (!s[k] || !a[k]) { probs.push(`${k}: only ${s[k] ? 'src' : 'app'}`); continue; }
      for (const f of ['x', 'y', 'w', 'h']) if (Math.abs(s[k][f] - a[k][f]) > 3) probs.push(`${k}.${f}: src=${s[k][f]} app=${a[k][f]}`);
    }
    if (JSON.stringify(s) !== JSON.stringify(a)) {
      for (const k of Object.keys(s)) {
        if (['mview', 'box2', 'tableW', 'etop', 'sqlRect', 'sw', 'cw', 'sh', 'ch', 'tabOn'].includes(k)) continue;
        if (JSON.stringify(s[k]) !== JSON.stringify(a[k])) {
          if (k === 'sql' && typeof s.sql === 'string' && typeof a.sql === 'string') {
            const sl = s.sql.split('\n');
            const al = a.sql.split('\n');
            for (let i = 0; i < Math.max(sl.length, al.length); i++) {
              if (sl[i] !== al[i]) {
                probs.push(`sql line ${i + 1}:\n   src: ${JSON.stringify(sl[i])}\n   app: ${JSON.stringify(al[i])}`);
                break;
              }
            }
          } else if (k === 'tables') {
            const st = s.tables || [];
            const at = a.tables || [];
            if (st.length !== at.length) probs.push(`tables count src=${st.length} app=${at.length}`);
            for (let i = 0; i < Math.max(st.length, at.length); i++) {
              if (JSON.stringify(st[i]) !== JSON.stringify(at[i])) {
                const dx = st[i] && at[i] ? Math.abs(parseInt(st[i].t) - parseInt(at[i].t)) : 99;
                probs.push(`table${i}: src=${st[i]?.t}(${st[i]?.txt}) app=${at[i]?.t}(${at[i]?.txt}) bow ${st[i]?.bow}/${at[i]?.bow}`);
              }
            }
          } else if (k === 'edges') {
            // compare counts and approximate paths; exact path compare may differ when fit differs
            if ((s.edges || []).length !== (a.edges || []).length) probs.push(`edges count src=${s.edges?.length} app=${a.edges?.length}`);
          } else {
            probs.push(`${k}: src=${JSON.stringify(s[k])} app=${JSON.stringify(a[k])}`);
          }
        }
      }
    }
    if (s.errs || a.errs) probs.push(`errs src=${JSON.stringify(s.errs)} app=${JSON.stringify(a.errs)}`);
    console.log(`${tag} ${tab}: ${probs.length ? 'DIFF ' + probs.length : 'ok'}`);
    if (probs.length) problemsAll.push({ combo: tag, tab, probs });
    if (c.w === 1366 || c.w === 390) {
      // screenshots already taken above? take again quickly
    }
    for (const [name, port] of [['src', 5310], ['app', 5311]]) {
      if (!(tag === '1366-fr-light' || tag === '390-ar-dark')) continue;
      const ctx = await browser.newContext({ viewport: { width: c.w, height: c.h } });
      await ctx.addInitScript(({ project, c }) => {
        localStorage.setItem('mcd-merise', JSON.stringify(project));
        localStorage.setItem('mcd-lang', c.lang);
        localStorage.setItem('mcd-theme', c.theme);
      }, { project, c });
      const page = await ctx.newPage();
      await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(400);
      await page.click(`#mnav button[data-t="${tab}"]`);
      await page.waitForTimeout(600);
      await page.screenshot({ path: path.join(outDir, `page-${name}-${tab}-${tag}.png`) });
      await ctx.close();
    }
  }
}
for (const p of problemsAll) {
  console.log('\n=== ' + p.combo + ' ' + p.tab);
  for (const x of p.probs) console.log('  ' + x);
}
await browser.close();
s1.close();
s2.close();
