import type { McdLink, MldTable, ProjectData } from '../types';
import { geom, measureText, px, size, tableColor } from './geometry';
import { buildMLDLinks } from './mldLinks';
import { isPk, nodeById } from './mcdLogic';

export const esc = (s: unknown): string =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export const CSS = `text{fill:#17263c}.page{fill:#fff;stroke:#d2d2d7}.box{fill:#fff;stroke:#1d4e89;stroke-width:1.3}.as{fill:#fdf0c8;stroke:#4a3b10}.head{fill:#dbe8f7;stroke:#1d4e89}.t{font-weight:bold;text-anchor:middle}.id{font-weight:bold;text-decoration:underline}.ln{fill:none;stroke:#44566f;stroke-width:1.3}.card{fill:#c0182b;font-weight:bold;text-anchor:middle;stroke:#fff;stroke-width:4;paint-order:stroke;cursor:move}.card.sel{stroke:#0066cc}.sel>rect:first-child,.ln.sel{stroke:#0066cc;stroke-width:3}.n{cursor:move}.rh{fill:#fff;stroke:#0066cc;stroke-width:2}.rh:hover{fill:#0066cc}.mldln{fill:none;stroke-linejoin:round;stroke-linecap:round}.mldhalo{fill:none;stroke:#fff;stroke-width:5;stroke-linejoin:round;stroke-linecap:round;opacity:.92}.arrow{stroke:none}.routeh,.routep{fill:#0066cc;stroke:#fff;stroke-width:2}.routeh{cursor:ew-resize}.routep{cursor:ns-resize}.routeh:hover,.routep:hover{fill:#0071e3}.mq{fill:rgba(0,102,204,.10);stroke:#0066cc;stroke-width:1;stroke-dasharray:4 3;pointer-events:none}`;

export interface McdLinkGeo {
  link: McdLink;
  mx: number;
  my: number;
  d: string;
  cf: number;
  ff: string;
  cx: number;
  cy: number;
  cw: number;
  curve: (q: number) => { x: number; y: number };
}

export function mcdLinkGeos(D: ProjectData): Map<string, McdLinkGeo> {
  const out = new Map<string, McdLinkGeo>();
  const seen: Record<string, number> = {};
  D.l.forEach((l) => {
    const a = nodeById(D, l.as);
    const e = nodeById(D, l.en);
    if (!a || !e) return;
    const k = l.as + l.en;
    const i = (seen[k] = (seen[k] || 0) + 1);
    const twin = D.l.filter((x) => x.as === l.as && x.en === l.en).length > 1;
    const dx = e.x - a.x;
    const dy = e.y - a.y;
    const d = Math.hypot(dx, dy) || 1;
    const off = twin ? (i % 2 ? 45 : -45) * Math.ceil(i / 2) : 0;
    const mx = (a.x + e.x) / 2 - (dy / d) * off * 2;
    const my = (a.y + e.y) / 2 + (dx / d) * off * 2;
    const dPath = `M${a.x} ${a.y}Q${mx} ${my} ${e.x} ${e.y}`;
    const sz = size(e, D.fs);
    const hwe = sz.w / 2;
    const hhe = sz.h / 2;
    const vx = mx - e.x;
    const vy = my - e.y;
    const tx = Math.abs(vx) > 0.001 ? hwe / Math.abs(vx) : 1e9;
    const ty = Math.abs(vy) > 0.001 ? hhe / Math.abs(vy) : 1e9;
    const tt = Math.min(tx, ty);
    const len = Math.hypot(vx, vy) || 1;
    const cf = l.f || D.fs;
    const ff = l.ff || 'system-ui';
    let cx = e.x + vx * tt + (vx / len) * 16;
    let cy = e.y + vy * tt + (vy / len) * 14 + 4;
    const curve = (q: number) => ({
      x: (1 - q) ** 2 * e.x + 2 * (1 - q) * q * mx + q * q * a.x,
      y: (1 - q) ** 2 * e.y + 2 * (1 - q) * q * my + q * q * a.y,
    });
    if (l.p != null) {
      const P = curve(l.p);
      cx = P.x;
      cy = P.y + cf / 3;
    }
    const cw = measureText(`bold ${cf}px ${ff}`, l.c) + 10;
    out.set(l.id, { link: l, mx, my, d: dPath, cf, ff, cx, cy, cw, curve });
  });
  return out;
}

/** Source cornerHandles(), for React Flow handle positions (screen radius adjusted by zoom). */
export function cornerPoints(x: number, y: number, w: number, h: number): [string, number, number][] {
  return [
    ['nw', x, y],
    ['ne', x + w, y],
    ['sw', x, y + h],
    ['se', x + w, y + h],
  ];
}

export function mcdWorldMarkup(D: ProjectData): string {
  const geos = mcdLinkGeos(D);
  let links = '';
  let cards = '';
  let nodes = '';
  D.l.forEach((l) => {
    const geo = geos.get(l.id);
    if (!geo) return;
    links += `<path class="ln" data-l="${l.id}" d="${geo.d}"/><path d="${geo.d}" fill="none" stroke="transparent" stroke-width="12" style="pointer-events:stroke;cursor:pointer" data-l="${l.id}"/>`;
    const st =
      `fill:${l.col || '#000000'};` +
      (l.b === false ? 'font-weight:normal;' : '') +
      (l.i ? 'font-style:italic;' : '') +
      (l.u ? 'text-decoration:underline;' : '') +
      'stroke:none;';
    cards +=
      `<rect data-c="${l.id}" x="${geo.cx - geo.cw / 2}" y="${geo.cy - geo.cf}" width="${geo.cw}" height="${geo.cf + 6}" rx="4" fill="${l.bg || '#ffffff'}" stroke="#000000" stroke-width="1"/>` +
      `<text class="card" data-c="${l.id}" font-family="${geo.ff}" font-size="${geo.cf}" style="${st}" x="${geo.cx}" y="${geo.cy}">${esc(l.c)}</text>`;
  });
  D.n.forEach((n) => {
    const sz = size(n, D.fs);
    const { w, h, f, hh, lh, per, xs } = sz;
    const x = n.x - w / 2;
    const y = n.y - h / 2;
    const as = n.type === 'a';
    const r = as ? 12 : 0;
    const fill = (c?: string) => (c ? `style="fill:${c}"` : '');
    const st =
      (n.col ? `fill:${n.col};` : '') +
      (n.b == null ? '' : `font-weight:${n.b ? 'bold' : 'normal'};`) +
      (n.i ? 'font-style:italic;' : '') +
      (n.u ? 'text-decoration:underline;' : '');
    nodes += `<g font-family="${n.ff || 'system-ui'}" class="n" data-n="${n.id}"><rect ${fill(n.bg)} class="box${as ? ' as' : ''}" x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"/>`;
    nodes += as
      ? n.a.length
        ? `<path class="ln" d="M${x} ${y + hh}h${w}"/>`
        : ''
      : `<rect ${fill(n.hd)} class="head" x="${x}" y="${y}" width="${w}" height="${hh}"/>`;
    nodes += `<text style="${st}${n.hc && !as ? `fill:${n.hc};` : ''}" class="t" font-size="${f + 1}" x="${n.x}" y="${y + f + 5}">${esc(n.name)}</text>`;
    nodes += n.a
      .map(
        (a, i) =>
          `<text style="${st}" class="${!as && isPk(n, a, i) ? 'id' : ''}" font-size="${f}" x="${x + 10 + (xs[Math.floor(i / per)] || 0)}" y="${y + hh + f + 4 + (i % per) * lh}">${esc(a)}</text>`,
      )
      .join('');
    nodes += '</g>';
  });
  return `<rect class="page" width="${px(D.page)[0]}" height="${px(D.page)[1]}"/>${links}${nodes}${cards}`;
}

export function mldWorldMarkup(D: ProjectData): string {
  if (!D.mld) return '';
  const list = D.mld.t;
  const fs = D.fs;
  const infos = new Map<MldTable, ReturnType<typeof geom>>(list.map((t) => [t, geom(t, false, fs)]));
  const mldLinks = buildMLDLinks(list, D.mld.routes || {}, fs);
  let lines = '';
  let boxes = '';
  mldLinks.forEach((L) => {
    const ovL = L.ov || {};
    const col = ovL.col || L.color;
    const th = !!ovL.thick;
    const sw = ovL.sw || (th ? 3.1 : 1.8);
    const lw = sw;
    lines += `<path class="mldhalo" d="${L.d}" style="stroke-width:${lw + 4}"/><path class="mldln" d="${L.d}" style="stroke:${col};stroke-width:${lw}"/><circle cx="${L.startX}" cy="${L.sy}" r="3.8" style="fill:${col}"/><circle cx="${L.endX}" cy="${L.ty}" r="3.8" style="fill:${col}"/><path d="${L.d}" fill="none" stroke="transparent" stroke-width="14" style="pointer-events:stroke;cursor:pointer" data-rk="${esc(L.key)}"/>`;
  });
  list.forEach((t) => {
    const g = infos.get(t)!;
    const { f, cp, rows, parts, lh, hh, w, h, x, y, pos, colX } = g;
    const edge = t.ln || '#1d3a66';
    const rx = t.join ? 10 : 0;
    let body = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" style="fill:${t.bg || (t.join ? '#fffaf0' : '#fff')};stroke:${edge};stroke-width:1"/>`;
    body += `<rect x="${x}" y="${y}" width="${w}" height="${hh}" rx="${rx}" style="fill:${t.hd || (t.join ? '#fdf0c8' : '#d6e3f5')};stroke:${edge};stroke-width:1"/>`;
    body += `<text x="${t.x}" y="${y + hh / 2 + f / 2}" font-size="${f + 2}" style="font-weight:bold;text-anchor:middle;fill:${t.hc || '#0b2e5c'}">${esc(t.name)}</text>`;
    for (let p = 1; p < parts.length; p++) body += `<path d="M${colX[p]} ${y + hh}V${y + h}" style="stroke:${edge};stroke-width:1"/>`;
    rows.forEach((r, i) => {
      const P = pos[i];
      if (!P) return;
      const ry = P.ry;
      const ty = ry + lh / 2 + f * 0.35;
      const fkr = r.k.includes('FK');
      const toR = r.ref && list.find((o) => o.name === r.ref);
      const rc = t.rf || (toR ? tableColor(toR) : '#b3131b');
      if (fkr)
        body += `<rect x="${P.px + 1}" y="${ry}" width="${P.cw - 2}" height="${lh}" style="fill:${t.fkb || '#fdecec'};fill-opacity:.75"/>`;
      body += `<text x="${P.px + (cp ? 4 : 6)}" y="${ty}" font-size="${f - 2}" style="font-weight:bold;fill:${fkr ? t.kc || '#b3131b' : t.kc || '#0b2e5c'}">${esc(r.k)}</text>`;
      body += `<text x="${P.px + (cp ? 38 : 47)}" y="${ty}" font-size="${f}" style="fill:${t.col || '#17263c'};font-weight:${r.k.includes('PK') || t.b ? 'bold' : 'normal'};font-style:${t.i ? 'italic' : 'normal'}">${esc(r.n)}</text>`;
      if (r.ref)
        body += `<text x="${P.px + P.cw - (cp ? 5 : 7)}" y="${ty}" font-size="${f - 2}" style="text-anchor:end;font-weight:bold;fill:${rc}">${esc(r.ref)}</text>`;
    });
    boxes += `<g class="n" data-t="${t.id}" font-family="${t.ff || 'system-ui'}">${body}</g>`;
  });
  return `<rect class="page" width="${px(D.mld.page)[0]}" height="${px(D.mld.page)[1]}"/>${lines}${boxes}`;
}

export function worldMarkup(D: ProjectData, tab: 'mcd' | 'mld'): string {
  return tab === 'mld' ? mldWorldMarkup(D) : mcdWorldMarkup(D);
}
