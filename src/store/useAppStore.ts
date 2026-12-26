import { create } from 'zustand';
import type {
  AskOption,
  AskState,
  DicRow,
  Lang,
  McdLink,
  McdNode,
  MldTable,
  ProjectData,
  RouteOverride,
  Selection,
  Tab,
  Theme,
  View,
} from '../types';
import { parseRows, px, size } from '../lib/geometry';
import { isPhone, isPhoneOrTablet, isTablet } from '../components/canvasUtils';
import {
  check,
  clampPage,
  defaultProject,
  nodeById,
  normalizeData,
  reorderPk,
  savePayload,
  safeName,
  stripRef,
  stripRefUnref,
  syncMLD,
  uid,
} from '../lib/mcdLogic';
import { T } from '../lib/i18n';
import { download } from '../lib/export';
import { buildMLDLinks } from '../lib/mldLinks';

export const KEY = 'mcd-merise';
export const LANG_KEY = 'mcd-lang';
export const THEME_KEY = 'mcd-theme';

export const fileRef: { current: HTMLInputElement | null } = { current: null };

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

export function validMcd(D: ProjectData, lang: Lang): boolean {
  return check(D, lang).err.length === 0;
}

export function tabKeyOf(D: ProjectData, cur: Tab, lang: Lang): 'mcd' | 'mld' {
  return cur === 'mld' && validMcd(D, lang) ? 'mld' : 'mcd';
}

export function hasContent(D: ProjectData): boolean {
  return !!(D.n.length || (D.mld && D.mld.t.length));
}

function loadInitial(): { D: ProjectData; lang: Lang; theme: Theme; view: View } {
  let lang: Lang = 'fr';
  try {
    const l = localStorage.getItem(LANG_KEY) || 'fr';
    if (l === 'fr' || l === 'ar' || l === 'en') lang = l;
  } catch {
    /* ignore */
  }
  let theme: Theme = 'light';
  try {
    const t = localStorage.getItem(THEME_KEY) || 'light';
    if (t === 'dark' || t === 'light') theme = t;
  } catch {
    /* ignore */
  }
  let D: ProjectData = defaultProject();
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw);
      if (s && Array.isArray(s.n) && Array.isArray(s.l)) D = { ...defaultProject(), ...s };
    }
  } catch {
    /* ignore */
  }
  if (D.mld) {
    if (!Array.isArray(D.mld.t)) D.mld.t = [];
    if (!D.mld.routes || typeof D.mld.routes !== 'object') D.mld.routes = {};
    if (!D.mld.page) D.mld.page = 'A3 l';
  }
  if (!D.views || typeof D.views !== 'object') D.views = {};
  const mobile = isPhoneOrTablet();
  const initView: View | null = !mobile && D.views.mcd ? { ...D.views.mcd } : null;
  const defaultView = isPhone() ? { x: 0, y: 0, k: 0.24 } : isTablet() ? { x: 0, y: 0, k: 0.47 } : { x: 0, y: 0, k: 1 };
  return { D, lang, theme, view: initView || defaultView };
}

type FmtKind = 'node' | 'table' | 'link';

function itemOf(D: ProjectData, kind: FmtKind, id: string): any {
  if (kind === 'node') return D.n.find((n) => n.id === id);
  if (kind === 'link') return D.l.find((l) => l.id === id);
  return D.mld?.t.find((t) => t.id === id);
}

export interface AppState {
  D: ProjectData;
  cur: Tab;
  lang: Lang;
  theme: Theme;
  multi: string[];
  sel: Selection;
  selRoute: string | null;
  linking: boolean;
  from: string | null;
  view: View;
  hist: string[];
  fitTick: number;
  viewTick: number;
  db: 'mysql' | 'postgres' | 'sqlite' | 'sqlserver';
  dictPicked: number[];
  spaceDown: boolean;
  menuOpen: boolean;
  dlgNew: { first: boolean } | null;
  dlgSaveName: boolean;
  dlgCredits: boolean;
  dlgSettings: boolean;
  dlgDownload: boolean;
  dlgPage: boolean;
  ask: AskState | null;

  // low level
  push: () => void;
  pushRaw: (snapshot: string) => void;
  mutate: (fn: (D: ProjectData) => void, opts?: { push?: boolean; clamp?: boolean; persist?: boolean }) => void;
  apply: (fn: (D: ProjectData) => void) => void;
  persist: () => void;
  persistView: () => void;
  setView: (v: View) => void;
  requestFit: () => void;

  // dialogs
  alertMsg: (msg: string) => void;
  askUser: (q: string, opts: AskOption[]) => Promise<string>;
  answerAsk: (v: string) => void;
  guard: () => Promise<boolean>;
  openNew: (first: boolean) => void;
  closeNew: () => void;
  createNew: (name: string, page: string) => void;
  openSaveName: () => void;
  closeSaveName: () => void;
  confirmSaveName: (name: string) => void;
  setDlg: (k: 'dlgCredits' | 'dlgSettings' | 'dlgDownload' | 'dlgPage', v: boolean) => void;
  setMenuOpen: (v: boolean) => void;

  // files
  saveNow: () => void;
  importRaw: (raw: unknown) => void;
  clearPage: () => Promise<void>;

  // tabs / view / lang / theme
  showTab: (t: Tab) => void;
  changePage: (v: string) => void;
  changeLang: (l: Lang) => void;
  setTheme: (t: Theme) => void;
  setDb: (db: AppState['db']) => void;
  setSpaceDown: (v: boolean) => void;
  undo: () => void;

  // selection
  selectNodeMcd: (id: string, shift: boolean) => void;
  selectLinkMcd: (id: string) => void;
  selectTableMld: (id: string, shift: boolean) => void;
  selectRouteMld: (key: string) => void;
  clearSelection: () => void;
  setLinking: (v: boolean) => void;
  setFrom: (id: string | null) => void;
  selectAll: () => void;

  // edits
  addMcdNode: (type: 'e' | 'a', x: number, y: number) => void;
  linkNodes: (fromId: string, toId: string) => boolean;
  mcdLinkTable: (targetId: string) => void;
  moveMcdNodes: (moves: Record<string, { x: number; y: number }>) => void;
  moveMldTables: (moves: Record<string, { x: number; y: number }>) => void;
  resizeMcdNode: (id: string, x: number, y: number, W: number, H: number) => void;
  resizeMldTable: (id: string, x: number, y: number, W: number, H: number) => void;
  patchLinkP: (id: string, p: number | undefined) => void;
  removeLink: (id: string) => void;
  removeSelectedMCD: () => void;
  removeSelectedMCDByIds: (ids: string[], linkId: string | null) => void;
  removeSelectedMLD: () => void;
  deleteSel: () => void;
  mcdArrow: (dx: number, dy: number) => void;
  fmtApply: (kind: FmtKind, ids: string[], fn: (o: any, first: any, D: ProjectData) => void) => void;
  setItemFields: (kind: FmtKind, ids: string[], patch: Record<string, unknown>) => void;
  setNodeNameLive: (id: string, v: string) => void;
  setLinkCard: (id: string, c: string) => void;
  reorderNodePkAttr: (nodeId: string, attr: string) => void;
  updateTableText: (id: string, v: string) => void;
  renameTable: (id: string, v: string) => void;
  updateTableField: (id: string, key: keyof MldTable, v: unknown) => void;
  deleteTableField: (id: string, keys: (keyof MldTable)[]) => void;

  // MLD routes / panels
  patchRoute: (key: string, patch: Partial<RouteOverride>) => void;
  updateRouteRaw: (key: string, fn: (r: RouteOverride) => void) => void;
  deleteRoute: (key: string) => void;
  deleteRouteField: (key: string, field: keyof RouteOverride) => void;

  // dictionary
  dictAddRow: () => void;
  dictDeleteRows: (indices: number[]) => void;
  dictEdit: (index: number, key: string, v: string) => boolean;
  dictSetPicked: (picked: number[]) => void;
}

const initial = loadInitial();

export const useAppStore = create<AppState>((set, get) => ({
  D: initial.D,
  cur: 'mcd',
  lang: initial.lang,
  theme: initial.theme,
  multi: [],
  sel: null,
  selRoute: null,
  linking: false,
  from: null,
  view: initial.view,
  hist: [],
  fitTick: 0,
  viewTick: 0,
  db: 'mysql',
  dictPicked: [],
  spaceDown: false,
  menuOpen: false,
  dlgNew: null,
  dlgSaveName: false,
  dlgCredits: false,
  dlgSettings: false,
  dlgDownload: false,
  dlgPage: false,
  ask: null,

  push: () => {
    const s = get();
    const hist = [...s.hist, JSON.stringify(s.D)];
    if (hist.length > 80) hist.shift();
    set({ hist });
  },
  pushRaw: (snapshot) => {
    const s = get();
    const hist = [...s.hist, snapshot];
    if (hist.length > 80) hist.shift();
    set({ hist });
  },
  mutate: (fn, opts = {}) => {
    const s = get();
    const push = opts.push === true;
    if (push) {
      const hist = [...s.hist, JSON.stringify(s.D)];
      if (hist.length > 80) hist.shift();
      set({ hist });
    }
    const D = clone(get().D);
    fn(D);
    set({ D });
    if (opts.clamp) clampPage(D, tabKeyOf(D, get().cur, get().lang), D.fs || 12);
    if (opts.persist) get().persist();
  },
  apply: (fn) => get().mutate(fn, { push: true, clamp: true, persist: true }),
  persist: () => {
    const s = get();
    const tab = tabKeyOf(s.D, s.cur, s.lang);
    const D = s.D;
    D.views = { ...(D.views || {}), [tab]: { ...s.view } };
    set({ D: { ...D } });
    try {
      localStorage.setItem(KEY, JSON.stringify(D));
    } catch {
      /* ignore */
    }
  },
  persistView: () => get().persist(),
  setView: (v) => set({ view: v }),
  requestFit: () => set((s) => ({ fitTick: s.fitTick + 1 })),

  alertMsg: (msg) => {
    void get().askUser(msg, [['ok', T(get().lang, 'ok')]]);
  },
  askUser: (q, opts) =>
    new Promise<string>((resolve) => {
      set({ ask: { q, opts, resolve } });
    }),
  answerAsk: (v) => {
    const a = get().ask;
    set({ ask: null });
    a?.resolve(v);
  },
  guard: async () => {
    if (!hasContent(get().D)) return true;
    const lang = get().lang;
    const v = await get().askUser(T(lang, 'guardQ'), [
      ['save', T(lang, 'guardSave')],
      ['skip', T(lang, 'guardSkip')],
      ['', T(lang, 'cancel')],
    ]);
    if (v === 'save') get().saveNow();
    return !!v;
  },
  openNew: (first) => {
    const s = get();
    if (first && hasContent(s.D)) return;
    set({ dlgNew: { first } });
  },
  closeNew: () => set({ dlgNew: null }),
  createNew: (name, page) => {
    const s = get();
    const hist = [...s.hist, JSON.stringify(s.D)];
    if (hist.length > 80) hist.shift();
    const D: ProjectData = { n: [], l: [], page, fs: 12, views: {}, mld: null, name };
    set({
      hist,
      D,
      cur: 'mcd',
      multi: [],
      sel: null,
      selRoute: null,
      linking: false,
      from: null,
      dlgNew: null,
      fitTick: s.fitTick + 1,
    });
    clampPage(D, 'mcd', D.fs);
    get().persist();
  },
  openSaveName: () => set({ dlgSaveName: true }),
  closeSaveName: () => set({ dlgSaveName: false }),
  confirmSaveName: (name) => {
    set({ dlgSaveName: false });
    const D = clone(get().D);
    D.name = name;
    set({ D });
    get().persist();
    get().saveNow();
  },
  setDlg: (k, v) => set({ [k]: v } as Partial<AppState>),
  setMenuOpen: (v) => set({ menuOpen: v }),

  saveNow: () => {
    get().persist();
    const D = get().D;
    download(
      new Blob([JSON.stringify(savePayload(D), null, 2)], { type: 'application/json' }),
      safeName(D) + '.mcd',
    );
  },
  importRaw: (raw) => {
    const D = normalizeData(raw);
    if (!D) {
      get().alertMsg(T(get().lang, 'badFile'));
      return;
    }
    const s = get();
    const hist = [...s.hist, JSON.stringify(s.D)];
    if (hist.length > 80) hist.shift();
    set({ hist, D, multi: [], sel: null, selRoute: null, linking: false, from: null });
    get().showTab(s.cur);
  },
  clearPage: async () => {
    const s = get();
    const tab = tabKeyOf(s.D, s.cur, s.lang);
    const content = tab === 'mld' ? !!(s.D.mld && s.D.mld.t.length) : !!(s.D.n.length || s.D.l.length);
    if (!content) return;
    if (!(await get().guard())) return;
    get().apply((D) => {
      D.n = [];
      D.l = [];
    });
    set({ multi: [], sel: null, selRoute: null, linking: false, from: null });
  },

  showTab: (t) => {
    set({ cur: t, multi: [], sel: null, selRoute: null });
    const s = get();
    const D0 = s.D;
    const tab = tabKeyOf(D0, t, s.lang);
    const mobile = isPhoneOrTablet();
    if (t === 'mld' && tab === 'mld') {
      const D = clone(D0);
      D.mld = syncMLD(D, D.fs || 12);
      clampPage(D, 'mld', D.fs || 12);
      const saved = D.views.mld;
      if (saved && !mobile) set({ D, view: { ...saved }, viewTick: s.viewTick + 1 });
      else set({ D, fitTick: s.fitTick + 1 });
    } else if (t === 'mcd') {
      const D = clone(D0);
      clampPage(D, 'mcd', D.fs || 12);
      const saved = D.views.mcd;
      if (saved && !mobile) set({ D, view: { ...saved }, viewTick: s.viewTick + 1 });
      else set({ D, fitTick: s.fitTick + 1 });
    }
  },
  changePage: (v) => {
    const s = get();
    const tab = tabKeyOf(s.D, s.cur, s.lang);
    get().apply((D) => {
      if (tab === 'mld') {
        if (!D.mld) D.mld = { t: [], page: 'A3 l', routes: {} };
        if (!D.mld.routes) D.mld.routes = {};
        D.mld.page = v;
      } else D.page = v;
    });
    set({ fitTick: get().fitTick + 1 });
  },
  changeLang: (l) => {
    set({ lang: l });
    try {
      localStorage.setItem(LANG_KEY, l);
    } catch {
      /* ignore */
    }
    const cur = get().cur;
    const tab = tabKeyOf(get().D, cur, l);
    if (cur === 'mcd' || tab === 'mld') {
      get().showTab(cur);
    } else {
      get().persist();
    }
  },
  setTheme: (t) => {
    set({ theme: t });
    document.documentElement.dataset.theme = t;
    try {
      localStorage.setItem(THEME_KEY, t);
    } catch {
      /* ignore */
    }
  },
  setDb: (db) => set({ db }),
  setSpaceDown: (v) => set({ spaceDown: v }),
  undo: () => {
    const s = get();
    if (!s.hist.length) return;
    const hist = s.hist.slice();
    const last = hist.pop()!;
    set({ hist });
    let D: ProjectData;
    try {
      D = JSON.parse(last);
    } catch {
      return;
    }
    if (!D.views) D.views = {};
    if (D.mld && !D.mld.routes) D.mld.routes = {};
    set({ D, multi: [], sel: null, selRoute: null, linking: false, from: null });
    clampPage(D, tabKeyOf(D, s.cur, s.lang), D.fs || 12);
    get().persist();
  },

  selectNodeMcd: (id, shift) => {
    const s = get();
    if (shift) {
      if (s.multi.includes(id)) {
        const multi = s.multi.filter((x) => x !== id);
        set({ multi, sel: multi.length ? { kind: 'node', id: multi[multi.length - 1]! } : null, selRoute: null });
      } else {
        set({ multi: [...s.multi, id], sel: { kind: 'node', id }, selRoute: null });
      }
      return;
    }
    const multi = s.multi.includes(id) ? s.multi : [id];
    set({ multi, sel: { kind: 'node', id }, selRoute: null });
  },
  selectLinkMcd: (id) => set({ sel: { kind: 'link', id }, multi: [], selRoute: null }),
  selectTableMld: (id, shift) => {
    const s = get();
    if (shift) {
      if (s.multi.includes(id)) {
        const multi = s.multi.filter((x) => x !== id);
        set({ multi, sel: multi.length ? { kind: 'table', id: multi[multi.length - 1]! } : null, selRoute: null });
      } else {
        set({ multi: [...s.multi, id], sel: { kind: 'table', id }, selRoute: null });
      }
      return;
    }
    const multi = s.multi.includes(id) ? s.multi : [id];
    set({ multi, sel: { kind: 'table', id }, selRoute: null });
  },
  selectRouteMld: (key) => {
    const s = get();
    set({ selRoute: key, multi: [], sel: null, linking: false, from: s.linking ? null : s.from });
  },
  clearSelection: () => set({ multi: [], sel: null, selRoute: null }),
  setLinking: (v) => set({ linking: v, from: null }),
  setFrom: (id) => set({ from: id }),
  selectAll: () => {
    const s = get();
    const tab = tabKeyOf(s.D, s.cur, s.lang);
    if (tab === 'mld') {
      const D = clone(s.D);
      if (!D.mld) D.mld = { t: [], page: 'A3 l', routes: {} };
      if (!D.mld.routes) D.mld.routes = {};
      const ids = D.mld.t.map((t) => t.id);
      set({
        D,
        multi: ids,
        sel: ids.length ? { kind: 'table', id: ids[0]! } : null,
        selRoute: null,
      });
    } else {
      const nodeIds = s.D.n.map((n) => n.id);
      const linkIds = s.D.l.map((l) => l.id);
      // Select entities, associations and cardinality links together.
      set({
        multi: [...nodeIds, ...linkIds],
        sel: nodeIds.length
          ? { kind: 'node', id: nodeIds[0]! }
          : linkIds.length
            ? { kind: 'link', id: linkIds[0]! }
            : null,
        selRoute: null,
      });
    }
  },

  addMcdNode: (type, x, y) => {
    const id = uid();
    get().apply((D) => {
      D.n.push({
        id,
        type,
        name: type === 'e' ? 'ENTITE' : 'ASSOCIATION',
        a: [],
        x,
        y,
      });
    });
    set({ multi: [id], sel: { kind: 'node', id }, selRoute: null });
  },
  linkNodes: (fromId, toId) => {
    const s = get();
    const lang = s.lang;
    const a = nodeById(s.D, fromId);
    const b = nodeById(s.D, toId);
    if (!a || !b || a.id === b.id) {
      get().alertMsg(T(lang, 'errSelf'));
      return false;
    }
    if (a.type === 'a' && b.type === 'a') {
      get().alertMsg(T(lang, 'errTwoAssoc'));
      return false;
    }
    if (a.type === b.type) {
      const sId = uid();
      const x = (a.x + b.x) / 2;
      const y = (a.y + b.y) / 2 + (Math.abs(a.x - b.x) < 20 && Math.abs(a.y - b.y) < 20 ? 110 : 0);
      get().apply((D) => {
        D.n.push({ id: sId, type: 'a', name: 'ASSOCIATION', a: [], x, y });
        D.l.push({ id: uid(), as: sId, en: a.id, c: '0,N' });
        D.l.push({ id: uid(), as: sId, en: b.id, c: '0,N' });
      });
      set({ multi: [sId], sel: { kind: 'node', id: sId }, selRoute: null });
      return true;
    }
    const as = a.type === 'a' ? a : b;
    const en = a.type === 'a' ? b : a;
    if (s.D.l.some((l) => l.as === as.id && l.en === en.id)) {
      get().alertMsg(T(lang, 'errLinked'));
      return false;
    }
    const id = uid();
    get().apply((D) => {
      D.l.push({ id, as: as.id, en: en.id, c: '0,N' });
    });
    set({ multi: [], sel: { kind: 'link', id }, selRoute: null });
    return true;
  },
  mcdLinkTable: (targetId) => {
    const s = get();
    const lang = s.lang;
    const src = s.from ? s.D.mld?.t.find((t) => t.id === s.from) : undefined;
    const target = s.D.mld?.t.find((t) => t.id === targetId);
    if (!target) return;
    if (!src) {
      set({ from: targetId });
      return;
    }
    if (src.id === target.id) {
      get().alertMsg(T(lang, 'errSameTable'));
      return;
    }
    const rows = parseRows(src.text);
    const key = rows.find((r) => r.k.includes('PK'));
    if (!key) {
      get().alertMsg(T(lang, 'errNoPk'));
      set({ linking: false, from: null });
      return;
    }
    if (rows.some((r) => r.ref === target.name)) {
      get().alertMsg(T(lang, 'errHasFk'));
      set({ linking: false, from: null });
      return;
    }
    get().apply((D) => {
      const srcT = D.mld?.t.find((t) => t.id === src.id);
      if (!srcT) return;
      let n = key.n;
      if (rows.some((r) => r.n === n)) {
        let i = 2;
        while (rows.some((r) => r.n === n + '_' + i)) i++;
        n = n + '_' + i;
      }
      const txt = String(srcT.text || '');
      srcT.text = (txt.trim() ? txt.replace(/\s+$/, '') + '\n' : '') + `FK ${n} -> ${target.name}`;
    });
    set({
      multi: [src.id],
      sel: { kind: 'table', id: src.id },
      selRoute: null,
      linking: false,
      from: null,
    });
  },
  moveMcdNodes: (moves) => {
    const D = clone(get().D);
    Object.entries(moves).forEach(([id, p]) => {
      const n = D.n.find((x) => x.id === id);
      if (n) {
        n.x = p.x;
        n.y = p.y;
      }
    });
    set({ D });
  },
  moveMldTables: (moves) => {
    const D = clone(get().D);
    if (!D.mld) return;
    Object.entries(moves).forEach(([id, p]) => {
      const t = D.mld!.t.find((x) => x.id === id);
      if (t) {
        t.x = p.x;
        t.y = p.y;
      }
    });
    set({ D });
  },
  resizeMcdNode: (id, x, y, W, H) => {
    const D = clone(get().D);
    const n = D.n.find((o) => o.id === id);
    if (!n) return;
    n.x = x;
    n.y = y;
    n.W = W;
    n.H = H;
    set({ D });
  },
  resizeMldTable: (id, x, y, W, H) => {
    const D = clone(get().D);
    const t = D.mld?.t.find((o) => o.id === id);
    if (!t) return;
    t.x = x;
    t.y = y;
    t.W = W;
    t.H = H;
    set({ D });
  },
  patchLinkP: (id, p) => {
    const D = clone(get().D);
    const l = D.l.find((x) => x.id === id);
    if (!l) return;
    if (p === undefined) delete l.p;
    else l.p = p;
    set({ D });
  },
  removeLink: (id) => {
    get().removeSelectedMCDByIds([], id);
  },
  removeSelectedMCD: () => {
    const s = get();
    const linkSel = s.sel && s.sel.kind === 'link' ? s.sel.id : null;
    get().removeSelectedMCDByIds(s.multi.slice(), linkSel);
  },
  removeSelectedMCDByIds: (ids, linkId) => {
    get().mutate(
      (D) => {
        const setIds = new Set(ids);
        D.n = D.n.filter((n) => !setIds.has(n.id));
        D.l = D.l.filter((l) => !setIds.has(l.as) && !setIds.has(l.en) && !setIds.has(l.id) && l.id !== linkId);
      },
      { push: false, clamp: false, persist: false },
    );
    set({ multi: [], sel: null, selRoute: null });
  },
  removeSelectedMLD: () => {
    get().mutate(
      (D) => {
        if (!D.mld) return;
        const multi = get().multi;
        const removed = D.mld.t.filter((t) => multi.includes(t.id));
        const names = removed.map((t) => t.name);
        const ids = new Set(removed.map((t) => t.id));
        D.mld.t = D.mld.t.filter((t) => !ids.has(t.id));
        if (names.length) D.mld.t.forEach((t) => stripRefUnref(t, (m) => names.includes(m[3] ?? '')));
        if (D.mld.routes) {
          for (const k of Object.keys(D.mld.routes)) {
            if (ids.has(k.split('|')[0]!)) delete D.mld.routes[k];
          }
        }
      },
      { push: false, clamp: false, persist: false },
    );
    set({ multi: [], sel: null, selRoute: null });
  },
  deleteSel: () => {
    const s = get();
    const tab = tabKeyOf(s.D, s.cur, s.lang);
    if (tab === 'mld') {
      if (s.selRoute) {
        const links = s.D.mld ? buildMLDLinks(s.D.mld.t, s.D.mld.routes || {}, s.D.fs || 12) : [];
        const L = links.find((x) => x.key === s.selRoute);
        if (!L) return;
        get().push();
        const D = clone(s.D);
        const from = D.mld?.t.find((t) => t.id === L.from.id);
        if (from) stripRef(from, L.row.n);
        if (D.mld?.routes) delete D.mld.routes[s.selRoute];
        set({ D, selRoute: null });
        clampPage(D, 'mld', D.fs || 12);
        get().persist();
        return;
      }
      if (!s.multi.length) return;
      get().push();
      get().removeSelectedMLD();
      const D = get().D;
      clampPage(D, 'mld', D.fs || 12);
      get().persist();
    } else {
      const linkSel = s.sel && s.sel.kind === 'link';
      if (!s.multi.length && !linkSel) return;
      get().push();
      get().removeSelectedMCD();
      const D = get().D;
      clampPage(D, 'mcd', D.fs || 12);
      get().persist();
    }
  },
  mcdArrow: (dx, dy) => {
    const s = get();
    const ids = s.multi;
    if (!ids.length) return;
    const [PW, PH] = px(s.D.page);
    const moves: Record<string, { x: number; y: number }> = {};
    let moved = false;
    ids.forEach((id) => {
      const n = s.D.n.find((o) => o.id === id);
      if (!n) return;
      const g = size(n, s.D.fs || 12);
      const nx = Math.max(g.w / 2, Math.min(PW - g.w / 2, n.x + dx));
      const ny = Math.max(g.h / 2, Math.min(PH - g.h / 2, n.y + dy));
      if (nx !== n.x || ny !== n.y) {
        moved = true;
        moves[id] = { x: nx, y: ny };
      }
    });
    if (!moved) return;
    get().push();
    get().moveMcdNodes(moves);
    get().persist();
  },
  fmtApply: (kind, ids, fn) => {
    get().apply((D) => {
      const items = ids.map((id) => itemOf(D, kind, id)).filter(Boolean);
      const first = items[0];
      if (!first) return;
      items.forEach((o) => fn(o, first, D));
    });
  },
  setItemFields: (kind, ids, patch) => {
    get().apply((D) => {
      ids.forEach((id) => {
        const o = itemOf(D, kind, id);
        if (o) Object.assign(o, patch);
      });
    });
  },
  setNodeNameLive: (id, v) => {
    get().mutate(
      (D) => {
        const n = D.n.find((o) => o.id === id);
        if (n) n.name = v;
      },
      { persist: true },
    );
  },
  setLinkCard: (id, c) => {
    get().apply((D) => {
      const l = D.l.find((o) => o.id === id);
      if (l) l.c = c;
    });
  },
  reorderNodePkAttr: (nodeId, attr) => {
    get().mutate(
      (D) => {
        const n = D.n.find((o) => o.id === nodeId);
        if (n) {
          n.pk = (n.pk || []).filter((x) => x !== attr);
          reorderPk(n);
        }
      },
      { persist: true },
    );
  },
  updateTableText: (id, v) => {
    get().mutate(
      (D) => {
        const t = D.mld?.t.find((o) => o.id === id);
        if (t) t.text = v;
      },
      { persist: true },
    );
  },
  renameTable: (id, v) => {
    const s = get();
    const t = s.D.mld?.t.find((o) => o.id === id);
    if (!t) return;
    const old = t.name;
    get().apply((D) => {
      const tt = D.mld?.t.find((o) => o.id === id);
      if (!tt) return;
      D.mld!.t.forEach((x) => {
        x.text = String(x.text || '')
          .split('\n')
          .map((line) => line.replace(/(->\s*)(\S+)/, (_m, a, r) => a + (r === old ? v : r)))
          .join('\n');
      });
      tt.name = v;
    });
  },
  updateTableField: (id, key, v) => {
    get().apply((D) => {
      const t = D.mld?.t.find((o) => o.id === id);
      if (t) (t as any)[key] = v;
    });
  },
  deleteTableField: (id, keys) => {
    get().apply((D) => {
      const t = D.mld?.t.find((o) => o.id === id);
      if (!t) return;
      keys.forEach((k) => delete (t as any)[k]);
    });
  },

  patchRoute: (key, patch) => {
    get().apply((D) => {
      if (!D.mld) return;
      if (!D.mld.routes) D.mld.routes = {};
      const r = D.mld.routes[key] || (D.mld.routes[key] = {});
      Object.assign(r, patch);
    });
  },
  updateRouteRaw: (key, fn) => {
    const D = clone(get().D);
    if (!D.mld) return;
    if (!D.mld.routes) D.mld.routes = {};
    const r = D.mld.routes[key] || (D.mld.routes[key] = {});
    fn(r);
    set({ D });
  },
  deleteRoute: (key) => {
    get().apply((D) => {
      if (D.mld?.routes) delete D.mld.routes[key];
    });
  },
  deleteRouteField: (key, field) => {
    get().apply((D) => {
      const r = D.mld?.routes?.[key];
      if (r) delete (r as any)[field];
    });
  },

  dictAddRow: () => {
    get().apply((D) => {
      if (!D.dic) D.dic = [];
      D.dic.push({ c: '', l: '', t: 'Texte', s: '30', f: '' });
    });
  },
  dictDeleteRows: (indices) => {
    const s = get();
    if (!indices.length) return;
    get().apply((D) => {
      if (!D.dic) D.dic = [];
      const setIdx = new Set(indices);
      D.dic = D.dic.filter((_r, i) => !setIdx.has(i));
    });
    const sorted = indices.slice().sort((a, b) => a - b);
    const picked = s.dictPicked
      .filter((i) => !sorted.includes(i))
      .map((i) => i - sorted.filter((d) => d < i).length);
    set({ dictPicked: picked });
  },
  dictEdit: (index, key, v) => {
    const s = get();
    const dic = s.D.dic || [];
    const r = dic[index];
    if (!r) return false;
    if (key === 'c' && v) {
      if (/\s/.test(v) || v.includes('-') || /^\d/.test(v)) return false;
      if (dic.some((x, i) => i !== index && x.c.toLowerCase() === v.toLowerCase())) return false;
    }
    get().apply((D) => {
      const row = D.dic?.[index];
      if (row) (row as any)[key] = v;
    });
    return true;
  },
  dictSetPicked: (picked) => set({ dictPicked: picked }),
}));

export type { McdNode, McdLink, DicRow };
