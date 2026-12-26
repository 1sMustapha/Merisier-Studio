// Loads the pure logic functions of the original index.html (source of truth) for parity tests.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..', '..');

function extractScripts(html) {
  return [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)]
    .map((m) => m[1])
    .filter((s) => s.trim());
}

function skipString(s, i) {
  const q = s[i];
  i++;
  while (i < s.length) {
    if (s[i] === '\\') {
      i += 2;
      continue;
    }
    if (s[i] === q) return i;
    i++;
  }
  return i;
}

function findFunction(src, name) {
  const re = new RegExp(`(?:^|\\n)function\\s+${name}\\s*\\(`);
  const m = re.exec(src);
  if (!m) throw new Error('source function not found: ' + name);
  const start = m.index + (m[0].startsWith('\n') ? 1 : 0);
  let i = src.indexOf('{', start);
  let depth = 0;
  for (let j = i; j < src.length; j++) {
    const ch = src[j];
    if (ch === '"' || ch === "'" || ch === '`') {
      j = skipString(src, j);
      continue;
    }
    if (ch === '/' && src[j + 1] === '/') {
      const nl = src.indexOf('\n', j);
      j = nl < 0 ? src.length : nl;
      continue;
    }
    if (ch === '/' && src[j + 1] === '*') {
      j = src.indexOf('*/', j) + 1;
      continue;
    }
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return src.slice(start, j + 1);
    }
  }
  throw new Error('unterminated function: ' + name);
}

function findConst(src, name) {
  const idx = src.indexOf('const ' + name + '=');
  if (idx < 0) throw new Error('source const not found: ' + name);
  let i = src.indexOf('=', idx) + 1;
  let depth = 0;
  for (let j = i; j < src.length; j++) {
    const ch = src[j];
    if (ch === '"' || ch === "'" || ch === '`') {
      j = skipString(src, j);
      continue;
    }
    if (ch === '/' && src[j + 1] === '/') {
      const nl = src.indexOf('\n', j);
      j = nl < 0 ? src.length : nl;
      continue;
    }
    if (ch === '/' && src[j + 1] === '*') {
      j = src.indexOf('*/', j) + 1;
      continue;
    }
    if (ch === '{' || ch === '(' || ch === '[') depth++;
    else if (ch === '}' || ch === ')' || ch === ']') depth--;
    else if (ch === ';' && depth === 0) return 'const ' + name + '=' + src.slice(i, j) + ';';
  }
  return 'const ' + name + '=' + src.slice(i) + ';';
}

export function createSourceEnv() {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const scripts = extractScripts(html);
  const all = scripts.join('\n');

  const fnNames = [
    'autoSize',
    'size',
    'isPk',
    'geom',
    'crossH',
    'crossV',
    'routeGeo',
    'finishGeo',
    'buildMLDLinks',
    'check',
    'build',
    'layout',
    'stripRefUnref',
    'meta',
    'model',
    'syncMLD',
    'sql',
  ];
  const constNames = ['nodeById', 'ident', 'card', 'parse', 'tableColor', 'PREF', 'pagePx', 'PALETTE'];
  const parts = [];
  for (const n of constNames) parts.push(findConst(all, n));
  for (const n of fnNames) parts.push(findFunction(all, n));

  const i = html.indexOf('const I18N=');
  const j = html.indexOf("let lang='fr'");
  const i18nCode = html.slice(i, j);

  const ctxStub = {
    font: '',
    measureText(text) {
      return { width: [...String(text)].length * 7 };
    },
  };

  const sandbox = {
    D: { n: [], l: [], page: 'A4 l', fs: 12, views: {}, mld: null, dic: [] },
    lang: 'fr',
    db: 'mysql',
    ctx: ctxStub,
    SIZES: { A4: [210, 297], A3: [297, 420] },
    window: {},
    console,
  };
  sandbox.T = (k) => {
    const table = sandbox.__I18N || {};
    return table[sandbox.lang]?.[k] ?? table.fr?.[k] ?? k;
  };
  vm.createContext(sandbox);
  vm.runInContext(i18nCode + ';globalThis.__I18N=I18N;globalThis.__EN=window.EN;', sandbox);
  const code =
    parts.join('\n') +
    `\n;globalThis.__api={ident,card,parse,tableColor,geom,crossH,crossV,routeGeo,finishGeo,buildMLDLinks,check,build,layout,pagePx,stripRefUnref,autoSize,size,isPk,meta,model,syncMLD,sql};`;
  vm.runInContext(code, sandbox);

  return {
    api: sandbox.__api,
    I18N: sandbox.__I18N,
    ctx: ctxStub,
    setD(D) {
      sandbox.D = D;
    },
    setLang(l) {
      sandbox.lang = l;
    },
    setDb(db) {
      sandbox.db = db;
    },
    getD() {
      return sandbox.D;
    },
  };
}
