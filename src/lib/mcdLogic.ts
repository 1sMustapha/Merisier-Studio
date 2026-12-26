import type { Lang, McdNode, MldData, MldTable, ProjectData, SavePayload } from '../types';
import { clampV, geom, mm, px, size } from './geometry';
import { T } from './i18n';

export const uid = (): string => Math.random().toString(36).slice(2, 9);

export function card(c: unknown): { min: number; many: boolean } | null {
  const m = String(c).match(/([01])\s*[,.;]\s*(1|n|N|\*)/);
  return m ? { min: Number(m[1]), many: m[2] !== '1' } : null;
}

export function isPk(n: McdNode, a: string, i: number): boolean {
  return !i || (n.pk || []).includes(a);
}

export function nodeById(D: ProjectData, id: string | null | undefined): McdNode | undefined {
  return D.n.find((n) => n.id === id);
}

export function stripRefUnref(t: MldTable, pred: (m: RegExpMatchArray) => boolean): void {
  t.text = String(t.text || '')
    .split('\n')
    .map((s) => {
      const m = s.trim().match(/^(PK,FK|PK|FK)?\s*(.*?)\s*->\s*(\S+)\s*(NULL|UNIQUE)?\s*$/i);
      if (m && pred(m)) {
        const k = (m[1] || '').toUpperCase().replace(/^FK,?|,?FK$/, '');
        return (k ? k + ' ' : '') + (m[2] ?? '').trim();
      }
      return s;
    })
    .join('\n');
}

export const stripRef = (t: MldTable, col: string): void =>
  stripRefUnref(t, (m) => (m[2] ?? '').trim() === String(col).trim());

export function reorderPk(n: McdNode): void {
  if (!n || !n.a) return;
  const pks = n.a.filter((a, i) => isPk(n, a, i));
  const rest = n.a.filter((a, i) => !isPk(n, a, i));
  n.a = [...pks, ...rest];
  n.pk = pks.slice(1);
}

export function check(D: ProjectData, lang: Lang): { err: string[]; warn: string[] } {
  const err: string[] = [];
  const warn: string[] = [];
  const names: Record<string, number> = {};
  const props: Record<string, string> = {};
  const E = D.n.filter((n) => n.type === 'e');
  if (!E.length) err.push(T(lang, 'chkNoEntity'));
  D.n.forEach((n) => {
    const k = String(n.name || '').trim().toUpperCase();
    if (!k) err.push(T(lang, 'chkEmptyName'));
    else {
      if (names[k]) err.push(T(lang, 'chkDupName') + n.name);
      names[k] = 1;
    }
    const seen: Record<string, number> = {};
    n.a.forEach((a) => {
      const p = String(a).toLowerCase();
      if (seen[p]) warn.push(T(lang, 'chkDupProp').replace('%a', a).replace('%n', n.name));
      seen[p] = 1;
    });
    n.a.forEach((a) => {
      const p = String(a).toLowerCase();
      if (props[p] && props[p] !== n.name) warn.push(T(lang, 'chkDupProp2').replace('%a', a).replace('%p', props[p]!).replace('%n', n.name));
      props[p] = n.name;
    });
    if (n.type === 'e') {
      const L = D.l.filter((l) => l.en === n.id);
      if (!n.a.length) err.push(T(lang, 'chkNoProps') + n.name);
      if (!L.length && n.a.length) warn.push(T(lang, 'chkNotLinked') + n.name);
    } else {
      const L = D.l.filter((l) => l.as === n.id);
      if (L.length < 2) err.push(T(lang, 'chkNeedLinks') + n.name);
      L.forEach((l) => {
        if (!card(l.c)) err.push(T(lang, 'chkBadCard').replace('%c', l.c).replace('%n', n.name));
      });
      const one = L
        .map((l) => card(l.c))
        .filter(Boolean)
        .filter((c) => !c!.many).length;
      if (one && n.a.length) warn.push(T(lang, 'chkAssocProps').replace('%n', n.name));
      if (L.length === 2 && one === 2) warn.push(T(lang, 'chk1to1').replace('%n', n.name));
      if (L.length > 2 && one) warn.push(T(lang, 'chkNAry').replace('%n', n.name));
    }
  });
  return { err, warn };
}

const PREF = [
  'CLIENT VEHICULE',
  'AGENCE DEMANDE DEVIS CONSEILLER COMPORTER GARANTIE CONDUCTEUR_HABITUEL',
  'AGENT RECU POLICE DIRECTEUR_AGENCE CONDUCTEUR',
  'SINISTRE GESTIONNAIRE TIERS IMPLIQUER VEHICULE_TIERS',
].map((x) => x.split(' '));

export const pagePx = (pg: string): [number, number] => px(pg || 'A3 l');

interface BuiltTable {
  id: string;
  name: string;
  join?: boolean;
  text: string;
  x?: number;
  y?: number;
  W?: number;
  mw?: number;
  [k: string]: unknown;
}

interface BuiltTableDraft {
  id: string;
  name: string;
  join?: boolean;
  cols: { n: string; k: string; ref?: string; extra?: string }[];
}

export function layout(list: BuiltTable[], page: string, fs = 12): void {
  if (!list.length) return;
  const [PW, PH] = pagePx(page);
  const m = 24;
  const gx = 24;
  const gy = 16;
  const rank = (t: BuiltTable) => PREF.flat().indexOf(t.name);
  const order = [...list].sort((a, b) => rank(a) - rank(b));
  list.forEach((t) => {
    delete t.mw;
    delete t.W;
  });
  const nat = order.map((t) => geom(t as unknown as MldTable, false, fs));
  const natMax = Math.max(...nat.map((g) => g.w));
  let best: { C: number; W: number } | null = null;
  for (let C = 1; C <= 4; C++) {
    const fitW = Math.floor((PW - 2 * m - (C - 1) * gx) / C);
    const W = Math.min(natMax, fitW);
    if (W < 180) continue;
    const H = new Array<number>(C).fill(0);
    order.forEach((_t, i) => {
      let j = 0;
      for (let k = 1; k < C; k++) if (H[k]! < H[j]!) j = k;
      H[j]! += nat[i]!.h + gy;
    });
    if (Math.max(...H) - gy <= PH - 2 * m) {
      best = { C, W };
      break;
    }
  }
  if (!best) {
    const C = 4;
    best = { C, W: Math.min(natMax, Math.max(180, Math.floor((PW - 2 * m - (C - 1) * gx) / C))) };
  }
  const { C, W } = best;
  const cols: BuiltTable[][] = Array.from({ length: C }, () => []);
  const H = new Array<number>(C).fill(0);
  list.forEach((t) => {
    t.W = Math.round(W);
  });
  order.forEach((t) => {
    let j = 0;
    for (let k = 1; k < C; k++) if (H[k]! < H[j]!) j = k;
    cols[j]!.push(t);
    H[j]! += geom(t as unknown as MldTable, false, fs).h + gy;
  });
  let x = m;
  cols.forEach((c) => {
    if (!c.length) return;
    let y = m;
    c.forEach((t) => {
      const h = geom(t as unknown as MldTable, false, fs).h;
      t.x = x + W / 2;
      t.y = y + h / 2;
      y += h + gy;
    });
    x += W + gx;
  });
}

export function build(D: ProjectData, fs = 12): MldData {
  const TT: Record<string, BuiltTableDraft> = {};
  const add = (id: string, name: string, join?: boolean): BuiltTableDraft => {
    const tbl: BuiltTableDraft = { id: 'T' + id, name, join, cols: [] };
    TT[id] = tbl;
    return tbl;
  };
  const has = (t: { cols: { n: string }[] }, n: string) => t.cols.some((c) => c.n === n);
  const uniq = (t: { cols: { n: string }[] }, n: string) => {
    let x = n;
    let i = 2;
    while (has(t, x)) x = n + '_' + i++;
    return x;
  };
  const E = D.n.filter((n) => n.type === 'e');
  E.forEach((e) => {
    const t = add(e.id, e.name);
    e.a.forEach((a, i) => t.cols.push({ n: a, k: isPk(e, a, i) ? 'PK' : '' }));
  });
  const fk = (t: BuiltTableDraft, e: McdNode | undefined, k: string, extra = '') => {
    if (!e) return;
    e.a
      .filter((a, i) => isPk(e, a, i))
      .forEach((a) => t.cols.push({ n: uniq(t, a), k, ref: e.name, extra }));
  };
  D.n
    .filter((n) => n.type === 'a')
    .forEach((a) => {
      const L = D.l
        .filter((l) => l.as === a.id)
        .map((l) => {
          const c = card(l.c);
          return { e: nodeById(D, l.en), min: c ? c.min : 0, many: c ? c.many : false, ok: !!c };
        })
        .filter((x) => x.e && x.ok);
      const ones = L.filter((l) => !l.many);
      if (L.length === 2 && ones.length) {
        const host =
          ones.length === 2
            ? ones.find((l) => l.min === 1 && ones.some((o) => o.min === 0)) || ones[1]!
            : ones[0]!;
        const other = L.find((l) => l !== host);
        const t = TT[host.e!.id];
        if (other && t) {
          fk(t, other.e, 'FK', (host.min ? '' : ' NULL') + (ones.length === 2 ? ' UNIQUE' : ''));
          a.a.forEach((p) => t.cols.push({ n: uniq(t, p), k: '' }));
        }
      } else {
        const t = add(a.id, a.name, true);
        const nary = L.length > 2;
        L.forEach((l) => fk(t, l.e, nary || l.many ? 'PK,FK' : 'FK'));
        a.a.forEach((p) => t.cols.push({ n: uniq(t, p), k: '' }));
      }
    });
  const list: BuiltTable[] = Object.values(TT).map((t) => ({
    id: t.id,
    name: t.name,
    join: t.join,
    text: t.cols
      .map((c) => (c.k ? c.k + ' ' : '') + c.n + (c.ref ? ' -> ' + c.ref + c.extra : ''))
      .join('\n'),
  }));
  layout(list, 'A3 l', fs);
  return { t: list as unknown as MldTable[], page: 'A3 l', routes: {} };
}

export function syncMLD(D: ProjectData, fs = 12): MldData {
  const old = D.mld;
  const n = build(D, fs);
  const k = 1.4;
  n.t.forEach((t) => {
    const o = old && old.t.find((x) => x.id === t.id);
    const node = D.n.find((x) => 'T' + x.id === t.id);
    if (o) Object.assign(t, { ...o, name: t.name, text: t.text, join: t.join });
    else if (node) {
      t.x = node.x * k;
      t.y = node.y * k;
    }
  });
  if (old) {
    n.page = old.page;
    n.routes = old.routes || {};
  }
  return n;
}

export function clampPage(D: ProjectData, tab: 'mcd' | 'mld', fs = 12): void {
  if (tab === 'mld') {
    if (!D.mld) return;
    const [PW, PH] = px(D.mld.page);
    D.mld.t.forEach((t) => {
      const g = geom(t, false, fs);
      t.x = clampV(t.x, g.w / 2, Math.max(g.w / 2, PW - g.w / 2));
      t.y = clampV(t.y, g.h / 2, Math.max(g.h / 2, PH - g.h / 2));
    });
  } else {
    const [PW, PH] = px(D.page);
    D.n.forEach((n) => {
      const s = size(n, fs);
      n.x = clampV(n.x, s.w / 2, Math.max(s.w / 2, PW - s.w / 2));
      n.y = clampV(n.y, s.h / 2, Math.max(s.h / 2, PH - s.h / 2));
    });
  }
}

export function defaultProject(): ProjectData {
  return { n: [], l: [], page: 'A4 l', fs: 12, views: {}, mld: null };
}

export function normalizeData(raw: any): ProjectData | null {
  if (!raw || !Array.isArray(raw.n) || !Array.isArray(raw.l)) return null;
  const legacyView = raw.view;
  const D: ProjectData = {
    n: [],
    l: [],
    page: 'A4 l',
    fs: 12,
    views: {},
    mld: null,
    dic: [],
    ...raw,
  };
  delete (D as any).view;
  if (!Array.isArray(D.dic)) D.dic = [];
  if (D.mld) {
    if (!Array.isArray(D.mld.t)) D.mld.t = [];
    if (!D.mld.routes || typeof D.mld.routes !== 'object') D.mld.routes = {};
    if (!D.mld.page) D.mld.page = 'A3 l';
  }
  if (!D.views || typeof D.views !== 'object') D.views = {};
  if (legacyView && !D.views.mcd) D.views.mcd = legacyView;
  return D;
}

export function savePayload(D: ProjectData): SavePayload {
  return {
    format: 'merisdiagram',
    version: 1,
    name: D.name || '',
    page: D.page || 'A4 l',
    fs: D.fs || 12,
    dic: Array.isArray(D.dic) ? D.dic : [],
    n: D.n || [],
    l: D.l || [],
    mld: D.mld || null,
    views: D.views || {},
  };
}

export function safeName(D: ProjectData): string {
  return (D.name || 'projet').replace(/[\\/:*?"<>|]/g, '_');
}

export const pageOf = (D: ProjectData, tab: 'mcd' | 'mld'): string =>
  tab === 'mld' && D.mld ? D.mld.page : D.page;

export const pageMM = (D: ProjectData, tab: 'mcd' | 'mld') => mm(pageOf(D, tab));
