import type { MldTable, RouteOverride, Routes, Side, TableRow } from '../types';
import { geom, tableColor, type TableGeom } from './geometry';

interface LinkDraft {
  key: string;
  from: MldTable;
  to: MldTable;
  row: TableRow;
  rowIdx: number;
  pkIdx: number;
  ov: RouteOverride;
  lane: number;
  gA: TableGeom;
  gB: TableGeom;
  color: string;
}

export interface MldLink extends LinkDraft {
  side: Side;
  cx: number;
  entry: Side;
  startX: number;
  endX: number;
  sy: number;
  ty: number;
  ty0?: number;
  line: boolean;
  curve: boolean;
  d: string;
  arrow: string;
  tipX: number;
  tipY: number;
  hx: number;
  hy: number;
  pathLen: number;
}

interface Rect {
  l: number;
  r: number;
  t: number;
  b: number;
}

interface Candidate {
  side: Side;
  cx: number;
  entry: Side;
}

interface RouteGeom {
  side: Side;
  cx: number;
  entry: Side;
  startX: number;
  endX: number;
  sy: number;
  ty: number;
  line?: boolean;
  curve?: boolean;
}

function crossH(x1: number, x2: number, y: number, rect: Rect): number {
  const lo = Math.min(x1, x2);
  const hi = Math.max(x1, x2);
  if (y <= rect.t + 1 || y >= rect.b - 1) return 0;
  const ov = Math.min(hi, rect.r - 1) - Math.max(lo, rect.l + 1);
  return ov > 2 ? 1 : 0;
}

function crossV(x: number, y1: number, y2: number, rect: Rect): number {
  const lo = Math.min(y1, y2);
  const hi = Math.max(y1, y2);
  if (x <= rect.l + 1 || x >= rect.r - 1) return 0;
  const ov = Math.min(hi, rect.b - 1) - Math.max(lo, rect.t + 1);
  return ov > 2 ? 1 : 0;
}

function routeGeo(L: LinkDraft, infos: Map<MldTable, TableGeom>): RouteGeom | null {
  const { gA, gB, rowIdx: ri, pkIdx, lane, ov } = L;
  const a = gA.pos[ri];
  const b = gB.pos[pkIdx];
  if (!a || !b) return null;
  const aL = gA.x;
  const aR = gA.x + gA.w;
  const aC = gA.x + gA.w / 2;
  const bL = gB.x;
  const bR = gB.x + gB.w;
  const bC = gB.x + gB.w / 2;
  const sy = a.ry + gA.lh / 2;
  const ty = b.ry + gB.lh / 2;
  const m = 14;
  const ld = [0, 22, -22, 44, -44, 66, -66, 88, -88][lane % 9]!;
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

  if (ov.curve && ov.x == null) {
    const facing: Side = bC >= aC ? 'r' : 'l';
    const side: Side = ov.side || facing;
    const entry: Side = ov.in || (side === 'r' ? 'l' : 'r');
    const cx = side === 'r' ? aR : aL;
    return {
      side,
      cx,
      entry,
      startX: side === 'r' ? aR : aL,
      endX: entry === 'l' ? bL : bR,
      sy,
      ty,
      curve: true,
    };
  }

  const fixSide = (cx: number, side: Side, free: boolean): number => {
    if (side === 'r') {
      cx = Math.max(cx, aR + m);
      if (!free && cx > bL - m && cx < bR + m) cx = Math.max(cx, bR + m);
      cx = Math.max(cx, aR + m);
    } else {
      cx = Math.min(cx, aL - m);
      if (!free && cx > bL - m && cx < bR + m) cx = Math.min(cx, bL - m);
      cx = Math.min(cx, aL - m);
    }
    return cx;
  };

  const build = (side: Side, cx: number, free: boolean): Candidate => {
    cx = fixSide(cx, side, free);
    if (ov.in === 'l') cx = Math.min(cx, bL - 6);
    if (ov.in === 'r') cx = Math.max(cx, bR + 6);
    return { side, cx, entry: ov.in || (cx <= bL - 4 ? 'l' : 'r') };
  };

  const score = (c: Candidate): number => {
    const startX = c.side === 'r' ? aR : aL;
    const endX = c.entry === 'l' ? bL : bR;
    let cross = 0;
    infos.forEach((g) => {
      if (g === gA || g === gB) return;
      const rect: Rect = { l: g.x - 6, r: g.x + g.w + 6, t: g.y - 6, b: g.y + g.h + 6 };
      cross +=
        crossH(startX, c.cx, sy, rect) +
        crossV(c.cx, sy, ty, rect) +
        crossH(c.cx, endX, ty, rect);
    });
    const len = Math.abs(c.cx - startX) + Math.abs(ty - sy) + Math.abs(endX - c.cx);
    const pref = c.side === (bC >= aC ? 'r' : 'l') ? 0 : 180;
    return cross * 250000 + len + pref + lane * 18;
  };

  let cands: Candidate[] = [];
  if (ov.x != null) {
    const side: Side = ov.side || (ov.x >= aC ? 'r' : 'l');
    cands.push(build(side, ov.x, true));
  } else {
    const facing: Side = bC >= aC ? 'r' : 'l';
    const sides: Side[] = ov.side ? [ov.side] : [facing, facing === 'r' ? 'l' : 'r'];
    sides.forEach((side) => {
      if (side === 'r') {
        if (bL > aR + 24) {
          const g = (aR + bL) / 2;
          cands.push(build(side, clamp(g + ld * Math.min(1, (bL - aR) / 150), aR + 12, bL - 12), false));
        }
        cands.push(build(side, Math.max(aR, bR) + 36 + lane * 22, false));
      } else {
        if (bR < aL - 24) {
          const g = (aL + bR) / 2;
          cands.push(build(side, clamp(g - ld * Math.min(1, (aL - bR) / 150), bR + 12, aL - 12), false));
        }
        cands.push(build(side, Math.min(aL, bL) - 36 - lane * 22, false));
      }
    });
  }
  let best = cands[0]!;
  let bs = 1e18;
  cands.forEach((c) => {
    const s = score(c);
    if (s < bs) {
      bs = s;
      best = c;
    }
  });
  const startX = best.side === 'r' ? aR : aL;
  const endX = best.entry === 'l' ? bL : bR;
  return {
    side: best.side,
    cx: best.cx,
    entry: best.entry,
    startX,
    endX,
    sy,
    ty,
    line: !!ov.line,
    curve: !!ov.curve,
  };
}

function finishGeo(L: MldLink): void {
  const { startX, endX, cx, entry, sy, ty } = L;
  let d: string;
  if (L.curve) {
    const mx = (startX + endX) / 2;
    const my = (sy + ty) / 2;
    const off = L.ov.c || [0, 0];
    const Cx = mx + off[0];
    const Cy = my + off[1];
    let ux = endX - Cx;
    let uy = ty - Cy;
    let len = Math.hypot(ux, uy);
    if (len < 1) {
      ux = endX - startX;
      uy = ty - sy;
      len = Math.hypot(ux, uy) || 1;
    }
    const nx = ux / len;
    const ny = uy / len;
    const bx = endX - nx * 10;
    const by = ty - ny * 10;
    const px = -ny * 4.5;
    const py = nx * 4.5;
    L.d = `M${startX} ${sy}Q${Cx} ${Cy} ${endX} ${ty}`;
    L.arrow = `M${endX} ${ty}L${bx + px} ${by + py}L${bx - px} ${by - py}Z`;
    L.tipX = endX;
    L.tipY = ty;
    L.hx = 0.25 * startX + 0.5 * Cx + 0.25 * endX;
    L.hy = 0.25 * sy + 0.5 * Cy + 0.25 * ty;
    L.pathLen = Math.hypot(Cx - startX, Cy - sy) + Math.hypot(endX - Cx, ty - Cy);
    return;
  }
  if (L.line) {
    const ux = endX - startX;
    const uy = ty - sy;
    const len = Math.hypot(ux, uy) || 1;
    const nx = ux / len;
    const ny = uy / len;
    const bx = endX - nx * 10;
    const by = ty - ny * 10;
    const px = -ny * 4.5;
    const py = nx * 4.5;
    L.d = `M${startX} ${sy}L${endX} ${ty}`;
    L.arrow = `M${endX} ${ty}L${bx + px} ${by + py}L${bx - px} ${by - py}Z`;
    L.tipX = endX;
    L.tipY = ty;
    L.hx = (startX + endX) / 2;
    L.hy = (sy + ty) / 2;
    L.pathLen = len;
    return;
  }
  if (Math.abs(ty - sy) < 0.6) {
    d = `M${startX} ${sy}L${endX} ${sy}`;
  } else {
    const d1 = cx - startX;
    const d2 = ty - sy;
    const d3 = endX - cx;
    const r1 = Math.min(10, Math.abs(d1) / 2, Math.abs(d2) / 2);
    const r2 = Math.min(10, Math.abs(d3) / 2, Math.abs(d2) / 2);
    const s1 = Math.sign(d1) || 1;
    const s2 = Math.sign(d2);
    const s3 = Math.sign(d3) || 1;
    d = `M${startX} ${sy}H${cx - s1 * r1}Q${cx} ${sy} ${cx} ${sy + s2 * r1}V${ty - s2 * r2}Q${cx} ${ty} ${cx + s3 * r2} ${ty}H${endX}`;
  }
  const dir = entry === 'l' ? 1 : -1;
  L.d = d;
  L.arrow = `M${endX} ${ty}L${endX - dir * 9} ${ty - 4.5}L${endX - dir * 9} ${ty + 4.5}Z`;
  L.tipX = endX;
  L.tipY = ty;
  L.hx = cx;
  L.hy = (sy + ty) / 2;
  L.pathLen = Math.abs(cx - startX) + Math.abs(ty - sy) + Math.abs(endX - cx);
}

export function buildMLDLinks(list: MldTable[], routes: Routes, fs = 12): MldLink[] {
  const infos = new Map<MldTable, TableGeom>(list.map((t) => [t, geom(t, false, fs)]));
  const out: MldLink[] = [];
  const lanes: Record<string, number> = {};

  list.forEach((from) => {
    const gA = infos.get(from)!;
    gA.rows.forEach((row, ri) => {
      if (!row.ref) return;
      const to = list.find((t) => t.name === row.ref);
      if (!to) return;
      const gB = infos.get(to)!;
      let pki = gB.rows.findIndex((r) => r.k.includes('PK'));
      if (pki < 0) pki = 0;
      if (!gA.pos[ri] || !gB.pos[pki]) return;
      const key = from.id + '|' + row.n;
      const ov = routes[key] || {};
      const pair = [from.id, to.id].sort().join('~');
      const lane = (lanes[pair] = lanes[pair] || 0);
      lanes[pair] = lane + 1;
      out.push({
        key,
        from,
        to,
        row,
        rowIdx: ri,
        pkIdx: pki,
        ov,
        lane,
        gA,
        gB,
        color: tableColor(to),
        side: 'r',
        cx: 0,
        entry: 'l',
        startX: NaN,
        endX: 0,
        sy: 0,
        ty: 0,
        line: false,
        curve: false,
        d: '',
        arrow: '',
        tipX: 0,
        tipY: 0,
        hx: 0,
        hy: 0,
        pathLen: 0,
      });
    });
  });

  const groups: Record<string, MldLink[]> = {};
  out.forEach((L) => {
    const r = routeGeo(L, infos);
    if (!r) return;
    Object.assign(L, r);
    if (r.line === undefined) delete (L as Partial<MldLink>).line;
    L.ty0 = r.ty;
    const gk = L.to.id + '|' + L.pkIdx + '|' + L.entry;
    (groups[gk] = groups[gk] || []).push(L);
  });

  Object.values(groups).forEach((arr) => {
    arr.forEach((L, i) => {
      if (arr.length < 2) return;
      const base = L.gB.pos[L.pkIdx]!;
      const step = Math.min(9, Math.max(5, L.gB.lh * 0.45));
      L.ty = base.ry + L.gB.lh / 2 + (i - (arr.length - 1) / 2) * step;
    });
  });

  return out
    .filter((L) => Number.isFinite(L.startX))
    .map((L) => {
      if (L.ov && L.ov.ey != null) {
        L.ty = Math.min(L.gB.y + L.gB.h - 8, Math.max(L.gB.y + 8, L.gB.y + L.ov.ey));
      }
      finishGeo(L);
      return L;
    });
}
