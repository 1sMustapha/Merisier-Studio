import test from 'node:test';
import assert from 'node:assert/strict';
import { createSourceEnv } from './sourceHarness.mjs';

// The geometry module measures text with a canvas. Use the same deterministic stub as the source harness.
const ctxStub = {
  font: '',
  measureText(text: unknown) {
    return { width: [...String(text)].length * 7 };
  },
};
(globalThis as any).document = {
  createElement: () => ({ getContext: () => ctxStub }),
};

const geo = await import('../src/lib/geometry');
const mldLinks = await import('../src/lib/mldLinks');
const mcdLogic = await import('../src/lib/mcdLogic');
const sqlMod = await import('../src/lib/sql');

const src = createSourceEnv();
const A = src.api;

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

function deepEq(actual: unknown, expected: unknown, msg?: string) {
  const a = JSON.parse(JSON.stringify(actual));
  const b = JSON.parse(JSON.stringify(expected));
  if (msg) assert.deepEqual(a, b, msg);
  else assert.deepEqual(a, b);
}

const baseD: any = {
  name: 'Test',
  page: 'A4 l',
  fs: 12,
  views: {},
  n: [
    { id: 'client', type: 'e', name: 'CLIENT', a: ['id', 'nom', 'ville', 'date_naissance'], pk: ['id'], x: 210, y: 190 },
    { id: 'commande', type: 'e', name: 'COMMANDE', a: ['id', 'num', 'date_commande', 'montant'], pk: ['num'], x: 640, y: 170 },
    { id: 'produit', type: 'e', name: 'PRODUIT', a: ['id', 'libelle', 'prix', 'stock', 'photo'], pk: ['id'], x: 210, y: 500 },
    { id: 'adresse', type: 'e', name: 'ADRESSE', a: ['id', 'rue', 'code_postal'], pk: ['id'], x: 640, y: 480 },
    { id: 'passer', type: 'a', name: 'PASSER', a: ['actif'], x: 420, y: 130 },
    { id: 'contenir', type: 'a', name: 'CONTENIR', a: ['quantite'], x: 430, y: 340 },
    { id: 'demeurer', type: 'a', name: 'DEMEURER', a: ['date_debut'], x: 640, y: 330 },
    { id: 'vente', type: 'a', name: 'VENTE', a: [], x: 420, y: 560 },
  ],
  l: [
    { id: 'l1', as: 'passer', en: 'client', c: '0,N' },
    { id: 'l2', as: 'passer', en: 'commande', c: '1,1' },
    { id: 'l3', as: 'contenir', en: 'commande', c: '1,N' },
    { id: 'l4', as: 'contenir', en: 'produit', c: '0,N' },
    { id: 'l5', as: 'demeurer', en: 'client', c: '1,1' },
    { id: 'l6', as: 'demeurer', en: 'adresse', c: '0,1' },
    { id: 'l7', as: 'vente', en: 'client', c: '0,N' },
    { id: 'l8', as: 'vente', en: 'commande', c: '0,N' },
    { id: 'l9', as: 'vente', en: 'produit', c: '1,N' },
  ],
  dic: [
    { c: 'id', l: 'Identifiant', t: 'Numérique', s: '11', f: '' },
    { c: 'nom', l: 'Nom', t: 'Alphanumérique', s: '50', f: '' },
    { c: 'montant', l: 'Montant', t: 'Numérique', s: '10,2', f: '' },
    { c: 'date_commande', l: 'Date commande', t: 'Date', s: '', f: '' },
    { c: 'quantite', l: 'Quantité', t: 'Numérique', s: '4', f: '' },
    { c: 'stock', l: 'Stock', t: 'Numérique', s: '8', f: '' },
    { c: 'libelle', l: 'Libellé', t: 'Texte', s: '', f: '' },
    { c: 'actif', l: 'Actif', t: 'Booléen', s: '', f: '' },
    { c: 'photo', l: 'Photo', t: 'Image', s: '', f: '' },
    { c: 'prix', l: 'Prix', t: 'Numérique', s: '10.2', f: '' },
    { c: 'rue', l: 'Rue', t: 'Alphanumérique', s: '80', f: '' },
  ],
  mld: null,
};

test('parse, ident, card, tableColor match the source', () => {
  const samples = [
    'PK id',
    'FK client_id -> CLIENT',
    'PK,FK id_y -> TABLE NULL UNIQUE',
    'FK foo -> BAR UNIQUE',
    'nom',
    '  PK   code   ',
    'FK montant -> T1  NULL',
    '',
    'x -> y extra',
  ];
  samples.forEach((s) => {
    deepEq(geo.parseRows(s), A.parse({ text: s }));
    deepEq(geo.parseRows(s).map((r: any) => r.n), A.parse({ text: s }).map((r: any) => r.n));
  });
  ['a b', 'éàç 12', 'x->y', 'A_B', '123', ''].forEach((v) => {
    assert.equal(geo.ident(v), A.ident(v));
  });
  ['0,1', '1,1', '0,N', '1,N', '1,n', '0..1', '2,3', 'x', ''].forEach((c) => {
    deepEq(mcdLogic.card(c), A.card(c));
  });
  ['CLIENT', 'COMMANDE', 'FACTURE', '', 'abc'].forEach((name) => {
    assert.equal(geo.tableColor({ name }), A.tableColor({ name }));
  });
});

test('geometry geom() and MCD autoSize/size match the source', () => {
  const tables: any[] = [
    { id: 'T1', name: 'CLIENT', text: 'PK id\nnom\ntelephone', x: 300, y: 200 },
    {
      id: 'T2',
      name: 'COMMANDE',
      text: 'PK id\nPK num\nFK client_id -> CLIENT NULL\nFK client_num -> CLIENT UNIQUE\ndate_commande\nmontant',
      x: 1200,
      y: 800,
      r: 3,
      cp: true,
      W: 260,
      H: 220,
      f: 13,
      ff: 'Arial',
    },
    {
      id: 'T3',
      name: 'T',
      text: 'a\nb\nc\nd\ne\nf\ng',
      x: 100,
      y: 100,
      cp: true,
      H: 50,
    },
    { id: 'T4', name: 'LONGTABLENAME', text: 'x -> LONGTABLENAME', x: 500, y: 500, W: 40, H: 10 },
  ];
  const fs = 13;
  src.setD({ ...baseD, fs });
  tables.forEach((t) => {
    deepEq(geo.geom(t, false, fs), A.geom(t, false), 'geom ' + t.id);
    deepEq(geo.geom(t, true, fs), A.geom(t, true), 'geom raw ' + t.id);
  });
  const nodes: any[] = [
    { id: 'n1', type: 'e', name: 'CLIENT', a: ['id', 'nom', 'telephone', 'ville', 'cp'], x: 100, y: 100, r: 3 },
    { id: 'n2', type: 'a', name: 'ASSOCIATION', a: ['date', 'montant'], x: 300, y: 300, W: 250, H: 90, f: 15 },
    { id: 'n3', type: 'e', name: 'X', a: [], x: 20, y: 20 },
  ];
  src.setD({ ...baseD, fs: 12 });
  nodes.forEach((n) => {
    deepEq(geo.autoSize(n, 12), A.autoSize(n));
    deepEq(geo.size(n, 12), A.size(n));
  });
});

test('MLD link geometry both with default routes and all overrides', () => {
  const tables: any[] = [
    { id: 'Tclient', name: 'CLIENT', text: 'PK id\nnom\ntelephone', x: 340, y: 260 },
    {
      id: 'Tcommande',
      name: 'COMMANDE',
      text: 'PK id\nFK client_id -> CLIENT\ndate_commande\nmontant',
      x: 820,
      y: 560,
    },
    {
      id: 'Tfacture',
      name: 'FACTURE',
      text: 'PK id\nFK commande_id -> COMMANDE\nFK client_id -> CLIENT\ndate_facture',
      x: 1240,
      y: 300,
    },
    {
      id: 'Tligne',
      name: 'LIGNE',
      text: 'PK,FK commande_id -> COMMANDE\nPK id\nFK produit_id -> PRODUIT\nquantite',
      x: 800,
      y: 900,
    },
    { id: 'Tproduit', name: 'PRODUIT', text: 'PK id\nlibelle\nprix', x: 1240, y: 800 },
    {
      id: 'Tdouble',
      name: 'DOUBLE',
      text: 'PK id\nFK client_id -> CLIENT\nFK client_id2 -> CLIENT',
      x: 800,
      y: 260,
    },
  ];
  const routeSets: any[] = [
    {},
    {
      'Tcommande|client_id': { x: 560, side: 'r' },
      'Tfacture|commande_id': { ey: 40, in: 'r' },
      'Tfacture|client_id': { line: true, col: '#ff0000', sw: 3.2 },
      'Tligne|commande_id': { curve: true, c: [30, -40], side: 'r', in: 'l' },
      'Tligne|produit_id': { curve: true },
      'Tdouble|client_id': { x: 420, side: 'l' },
      'Tdouble|client_id2': { in: 'l', ey: 120 },
    },
  ];
  routeSets.forEach((routes) => {
    const s = A.buildMLDLinks();
    void s;
    src.setD({ ...baseD, mld: { t: tables, page: 'A3 l', routes } });
    const expected = A.buildMLDLinks();
    const actual = mldLinks.buildMLDLinks(tables, routes, 12);
    deepEq(
      actual.map((L: any) => ({
        key: L.key,
        side: L.side,
        cx: L.cx,
        entry: L.entry,
        startX: L.startX,
        endX: L.endX,
        sy: L.sy,
        ty: L.ty,
        ty0: L.ty0,
        line: L.line,
        curve: L.curve,
        d: L.d,
        arrow: L.arrow,
        tipX: L.tipX,
        tipY: L.tipY,
        hx: L.hx,
        hy: L.hy,
        pathLen: L.pathLen,
        color: L.color,
        lane: L.lane,
        row: L.row,
        from: L.from.id,
        to: L.to.id,
      })),
      expected.map((L: any) => ({
        key: L.key,
        side: L.side,
        cx: L.cx,
        entry: L.entry,
        startX: L.startX,
        endX: L.endX,
        sy: L.sy,
        ty: L.ty,
        ty0: L.ty0,
        line: L.line,
        curve: L.curve,
        d: L.d,
        arrow: L.arrow,
        tipX: L.tipX,
        tipY: L.tipY,
        hx: L.hx,
        hy: L.hy,
        pathLen: L.pathLen,
        color: L.color,
        lane: L.lane,
        row: L.row,
        from: L.from.id,
        to: L.to.id,
      })),
    );
    assert.equal(actual.length, expected.length);
  });
});

test('check() errors and warnings match the source in fr/ar/en', () => {
  const cases: any[] = [
    clone(baseD),
    { ...clone(baseD), n: [], l: [] },
    {
      ...clone(baseD),
      n: [
        { id: 'e1', type: 'e', name: '', a: ['id'], x: 1, y: 1 },
        { id: 'e2', type: 'e', name: 'DUP', a: ['id'], x: 2, y: 2 },
        { id: 'e3', type: 'e', name: 'DUP', a: [], x: 3, y: 3 },
        { id: 'e4', type: 'e', name: 'SOLO', a: ['x'], x: 4, y: 4 },
        { id: 'a1', type: 'a', name: 'A', a: [], x: 5, y: 5 },
        { id: 'a2', type: 'a', name: 'B', a: ['p'], x: 6, y: 6 },
      ],
      l: [
        { id: 'll1', as: 'a1', en: 'e2', c: '2,3' },
        { id: 'll2', as: 'a2', en: 'e2', c: '1,1' },
        { id: 'll3', as: 'a2', en: 'e3', c: '0,1' },
        { id: 'll4', as: 'a2', en: 'e4', c: '0,N' },
        { id: 'll5', as: 'a1', en: 'e4', c: 'bad' },
      ],
    },
  ];
  (['fr', 'ar', 'en'] as const).forEach((lang) => {
    src.setLang(lang);
    cases.forEach((D) => {
      src.setD(clone(D));
      const expected = A.check();
      const actual = mcdLogic.check(D, lang);
      deepEq(actual, expected, 'check ' + lang);
    });
  });
});

test('build(), layout() and MLD generation match the source', () => {
  [12, 10, 16].forEach((fs) => {
    src.setD({ ...clone(baseD), fs });
    const expected = A.build();
    const actual = mcdLogic.build(clone(baseD), fs);
    deepEq(actual, expected, 'build fs=' + fs);

    const list1 = Object.values(
      (expected as any).t.reduce((acc: any, t: any) => {
        acc[t.id] = clone(t);
        return acc;
      }, {}),
    );
    void list1;

    const listS = clone((expected as any).t);
    const listP = clone((actual as any).t);
    src.setD({ ...clone(baseD), fs });
    A.layout(listS, 'A3 l');
    mcdLogic.layout(listP, 'A3 l', fs);
    deepEq(listP, listS, 'layout fs=' + fs);
  });
});

test('syncMLD preserves table styles/positions/routes like the source', () => {
  src.setD({ ...clone(baseD), fs: 12, mld: null });
  const first = A.build();
  void first;
  const built = mcdLogic.build(clone(baseD), 12);
  const oldMld = {
    page: 'A4 p',
    t: built.t.map((t: any, i: number) => ({
      ...t,
      x: 100 + i * 90,
      y: 200 + i * 40,
      bg: '#ffeeee',
      cp: i === 0,
      W: 240 + i,
      r: 7,
    })),
    routes: { 'Tclient|id': { x: 300, side: 'r', sw: 2.4, col: '#123456' } },
  };
  const D1 = { ...clone(baseD), mld: clone(oldMld) };
  src.setD({ ...clone(D1), mld: clone(oldMld) });
  A.syncMLD();
  const expected = src.getD().mld;
  const D2 = { ...clone(D1), mld: clone(oldMld) };
  const actual = mcdLogic.syncMLD(D2, 12);
  deepEq(actual, expected, 'syncMLD existing');
  assert.equal(actual.page, 'A4 p');
  deepEq(actual.routes, oldMld.routes);
  assert.equal(actual.t[0].bg, '#ffeeee');

  // No previous MLD: positions come from MCD * 1.4
  src.setD({ ...clone(baseD), mld: null });
  A.syncMLD();
  const expected2 = src.getD().mld;
  const actual2 = mcdLogic.syncMLD(clone(baseD), 12);
  deepEq(actual2, expected2, 'syncMLD new');
});

test('model() and SQL output match the source for the 4 dialects', () => {
  const dialects = ['mysql', 'postgres', 'sqlite', 'sqlserver'] as const;
  const fixtures = [clone(baseD), { ...clone(baseD), dic: [] }];
  fixtures.forEach((D, idx) => {
    src.setD(clone(D));
    const Mexp = A.model();
    const Mact = sqlMod.model(clone(D), 12);
    deepEq(Mact, Mexp, 'model ' + idx);
    dialects.forEach((db) => {
      src.setDb(db);
      const sqlExp = A.sql(Mexp);
      const sqlAct = sqlMod.sql(Mact, db);
      assert.equal(sqlAct, sqlExp, `sql ${db} fixture ${idx}`);
    });
  });
});

test('stripRefUnref matches the source', () => {
  const tables = [
    { text: 'PK id\nFK client_id -> CLIENT\nFK x -> AUTRE NULL\nFK y -> CLIENT UNIQUE\na -> b' },
    { text: 'FK a -> CLIENT NULL UNIQUE\nFK b -> CLIENT2' },
  ];
  const predM = (names: string[]) => (m: any) => names.includes(m[3]);
  tables.forEach((t) => {
    const names = ['CLIENT', 'AUTRE'];
    const a = { ...t };
    const b = { ...t };
    A.stripRefUnref(a, predM(names));
    mcdLogic.stripRefUnref(b, predM(names));
    assert.equal(b.text, a.text);
  });
});

test('clampPage and legacy import normalization', () => {
  const D = clone(baseD);
  D.mld = {
    page: 'A4 p',
    t: [
      { id: 'T1', name: 'T', text: 'PK id\nnom', x: -500, y: 99999 },
      { id: 'T2', name: 'T2', text: 'PK id', x: 50, y: 50 },
    ],
    routes: {},
  };
  const Dp = clone(D);
  mcdLogic.clampPage(Dp, 'mcd', 12);
  mcdLogic.clampPage(Dp, 'mld', 12);
  // Source clampPage() on mld
  src.setD(clone(D));
  const api = A as any;
  void api;
  // manual expectation from source code: tables clamped inside the page
  const [PW, PH] = geo.px('A4 p');
  Dp.mld!.t.forEach((t) => {
    const g = geo.geom(t, false, 12);
    assert.ok(t.x >= g.w / 2 && t.x <= Math.max(g.w / 2, PW - g.w / 2));
    assert.ok(t.y >= g.h / 2 && t.y <= Math.max(g.h / 2, PH - g.h / 2));
  });
  Dp.n.forEach((n) => {
    const s = geo.size(n, 12);
    const [MW, MH] = geo.px('A4 l');
    assert.ok(n.x >= s.w / 2 && n.x <= Math.max(s.w / 2, MW - s.w / 2));
    assert.ok(n.y >= s.h / 2 && n.y <= Math.max(s.h / 2, MH - s.h / 2));
  });

  // Legacy .mcd file with top-level "view"
  const legacy = {
    format: 'merisdiagram',
    version: 1,
    name: 'vieux',
    page: 'A4 l',
    fs: 12,
    n: [],
    l: [],
    view: { x: 12, y: 34, k: 0.5 },
  };
  const norm = mcdLogic.normalizeData(legacy)!;
  deepEq(norm.views, { mcd: { x: 12, y: 34, k: 0.5 } });
  assert.equal((norm as any).view, undefined);
  assert.deepEqual(norm.dic, []);
  assert.equal(mcdLogic.normalizeData({ n: 'x', l: [] }), null);

  const payload = mcdLogic.savePayload({ ...norm, mld: { page: 'A3 l', t: [], routes: {} } });
  deepEq(Object.keys(payload), ['format', 'version', 'name', 'page', 'fs', 'dic', 'n', 'l', 'mld', 'views']);
  assert.equal(payload.format, 'merisdiagram');
  assert.equal(payload.version, 1);
});
