import type { McdNode, MldTable, TableRow } from '../types';

export const SIZES: Record<string, [number, number]> = {
  A4: [210, 297],
  A3: [297, 420],
};

export const SIZE_OPT = [10, 11, 12, 13, 14, 16, 18, 20, 24];

export const FONTS = ['system-ui', 'Arial', 'Cambria', 'Calibri', 'Tahoma', 'Verdana', 'Times New Roman', 'Georgia', 'Courier New', 'Comic Sans MS', 'Trebuchet MS', 'Garamond', 'Palatino Linotype', 'Lucida Console', 'Impact'];

export const CARDS = ['0,1', '1,1', '0,N', '1,N'];

const PALETTE = ['#1b9e4b', '#0a84ff', '#bf5af2', '#ff9f0a', '#ff375f', '#5e5ce6', '#1f9bb3', '#a17a4a'];

export const mm = (pg: string): [number, number] => {
  const [z, o] = String(pg || 'A3 l').split(' ');
  const [a, b] = SIZES[z ?? ''] ?? SIZES.A3!;
  return o === 'l' ? [b, a] : [a, b];
};

export const px = (pg: string): [number, number] => {
  const [w, h] = mm(pg);
  return [(w * 96) / 25.4, (h * 96) / 25.4];
};

export const clampV = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

export const ident = (t: unknown): string => String(t).replace(/[^\wÀ-ÿ\u0600-\u06FF]+/g, '_');

export function parseRows(text: string | undefined): TableRow[] {
  return String(text || '')
    .split('\n')
    .filter((s) => s.trim())
    .map((s) => {
      const m = s
        .trim()
        .match(/^(?:(PK,FK|PK|FK)\s+)?(.*?)(?:\s*->\s*(\S+)((?:\s+(?:NULL|UNIQUE))*))?$/i);
      if (!m) return { k: '', n: s.trim(), ref: null, extra: '' };
      return { k: (m[1] || '').toUpperCase(), n: m[2] ?? '', ref: m[3] as string | undefined, extra: m[4] || '' };
    });
}

export const tableColor = (t?: { name?: string } | null): string => {
  let h = 0;
  for (const ch of String((t && t.name) || '')) h = (h * 31 + (ch.codePointAt(0) ?? 0)) >>> 0;
  return PALETTE[h % PALETTE.length]!;
};

const ctx = document.createElement('canvas').getContext('2d')!;

export const measureText = (font: string, text: string): number => {
  ctx.font = font;
  return ctx.measureText(text).width;
};

export interface TableGeom {
  f: number;
  cp: boolean;
  rows: TableRow[];
  parts: number[][];
  ws: number[];
  lh: number;
  hh: number;
  w: number;
  h: number;
  x: number;
  y: number;
  pos: { px: number; cw: number; ry: number }[];
  colX: number[];
}

export function geom(t: MldTable, raw = false, fs = 12): TableGeom {
  const cp = !!t.cp;
  const f = t.f || fs;
  const rows = parseRows(t.text);
  const lh = Math.round(f * (cp ? 1.26 : 1.65));
  const hh = cp ? Math.round(f * 1.75) + 2 : f * 2 + 4;
  ctx.font = `bold ${f}px ${t.ff || 'system-ui'}`;
  const lim = t.r || 18;
  let parts: number[][] = [rows.map((_, i) => i)];
  if (rows.length > lim) {
    const fk: number[] = [];
    const rest: number[] = [];
    rows.forEach((r, i) => (r.k.includes('FK') ? fk : rest).push(i));
    const n = Math.max(1, Math.ceil(rows.length / 2) - fk.length);
    const ps = [[...rest.slice(0, n), ...fk], rest.slice(n)].filter((c) => c.length);
    if (ps.length) parts = ps;
  }
  const base = cp ? 122 : 190;
  const pad = cp ? 48 : 75;
  let ws = parts.map((col) =>
    Math.max(base, ...col.map((i) => ctx.measureText(rows[i]!.n + (rows[i]!.ref || '')).width + pad)),
  );
  const nat = ws.reduce((a, b) => a + b, 0);
  const floor = cp ? 64 : 90;
  const natW = Math.max(
    nat,
    t.mw || 0,
    cp ? 122 : 190,
    ctx.measureText(t.name).width + (cp ? 20 : 30),
  );
  const w = raw ? floor : t.W != null ? Math.max(floor, t.W) : natW;
  ws = ws.map((v) => (v * w) / nat);
  let h = hh + Math.max(1, ...parts.map((c) => c.length)) * lh + (cp ? 3 : 6);
  if (!raw && t.H && t.H > h) h = t.H;
  const x = t.x - w / 2;
  const y = t.y - h / 2;
  const pos: TableGeom['pos'] = [];
  const colX: number[] = [];
  let X = x;
  parts.forEach((col, p) => {
    colX.push(X);
    col.forEach((ri, i) => {
      pos[ri] = { px: X, cw: ws[p]!, ry: y + hh + (cp ? 1 : 3) + i * lh };
    });
    X += ws[p]!;
  });
  return { f, cp, rows, parts, ws, lh, hh, w, h, x, y, pos, colX };
}

export function clampTable(t: MldTable, page: string, fs = 12): MldTable {
  const [PW, PH] = px(page);
  const g = geom(t, false, fs);
  const x = clampV(t.x, g.w / 2, Math.max(g.w / 2, PW - g.w / 2));
  const y = clampV(t.y, g.h / 2, Math.max(g.h / 2, PH - g.h / 2));
  if (x === t.x && y === t.y) return t;
  return { ...t, x, y };
}

/* ---------- MCD node sizing (source autoSize/size) ---------- */

export interface NodeGeom {
  f: number;
  hh: number;
  lh: number;
  per: number;
  xs: number[];
  w: number;
  h: number;
}

export function autoSize(n: McdNode, fs = 12): NodeGeom {
  const f = n.f || fs;
  const ff = n.ff || 'system-ui';
  ctx.font = `bold ${f + 1}px ${ff}`;
  const nameW = ctx.measureText(n.name).width;
  ctx.font = `bold ${f}px ${ff}`;
  const per = Math.max(1, n.r || 14);
  const xs: number[] = [];
  let cw = 0;
  for (let i = 0; i < n.a.length; i += per) {
    xs.push(cw);
    const mx = Math.max(0, ...n.a.slice(i, i + per).map((a) => ctx.measureText(a).width));
    cw += mx + 24;
  }
  const hh = f * 2 + 1;
  const lh = Math.round(f * 1.35);
  return {
    f,
    hh,
    lh,
    per,
    xs,
    w: Math.max(100, nameW + 24, n.a.length ? cw : 0),
    h: hh + (n.a.length ? Math.min(per, n.a.length) * lh + 8 : 6),
  };
}

export function size(n: McdNode, fs = 12): NodeGeom {
  const s = autoSize(n, fs);
  s.w = Math.max(s.w, n.W || 0);
  s.h = Math.max(s.h, n.H || 0);
  return s;
}
