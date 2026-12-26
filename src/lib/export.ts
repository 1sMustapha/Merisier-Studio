import type { DicRow, ProjectData } from '../types';
import { pageMM, pageOf, safeName } from './mcdLogic';
import { CSS, esc, worldMarkup } from './render';
import { SIZES, mm, px } from './geometry';

export function download(blob: Blob, name: string): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

const fname = (D: ProjectData, tab: 'mcd' | 'mld', ext: string): string =>
  safeName(D) + (tab === 'mld' ? '-mld' : '') + ext;

export function area(D: ProjectData, tab: 'mcd' | 'mld'): { x: number; y: number; w: number; h: number } {
  const [W, H] = px(pageOf(D, tab));
  const markup = worldMarkup(D, tab);
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-10000px;top:0;width:1px;height:1px;opacity:0;pointer-events:none';
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.innerHTML = `<style>${CSS}</style><g>${markup}</g>`;
  host.appendChild(svg);
  document.body.appendChild(host);
  const b = ((svg.firstElementChild as Element).nextElementSibling as SVGGraphicsElement).getBBox();
  host.remove();
  const x = Math.min(0, b.x);
  const y = Math.min(0, b.y);
  return { x, y, w: Math.max(W, b.x + b.width) - x, h: Math.max(H, b.y + b.height) - y };
}

export function raster(
  D: ProjectData,
  tab: 'mcd' | 'mld',
  done: (c: HTMLCanvasElement) => void,
): void {
  const b = area(D, tab);
  const W = Math.max(1, Math.ceil(b.w));
  const H = Math.max(1, Math.ceil(b.h));
  const s = `<svg xmlns="http://www.w3.org/2000/svg" width="${W * 2}" height="${H * 2}" viewBox="${b.x} ${b.y} ${b.w} ${b.h}"><style>${CSS}</style>${worldMarkup(D, tab)}</svg>`;
  const img = new Image();
  img.onload = () => {
    const c = document.createElement('canvas');
    c.width = W * 2;
    c.height = H * 2;
    const g = c.getContext('2d')!;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0);
    done(c);
  };
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s);
}

export function exportPng(D: ProjectData, tab: 'mcd' | 'mld'): void {
  raster(D, tab, (c) => c.toBlob((x) => x && download(x, fname(D, tab, '.png'))));
}

export function exportPdf(D: ProjectData, tab: 'mcd' | 'mld'): void {
  raster(D, tab, (c) => {
    const [W, H] = pageMM(D, tab).map((v) => +(v * (72 / 25.4)).toFixed(2));
    const jpg = atob(c.toDataURL('image/jpeg', 0.95).split(',')[1]!);
    const k = Math.min(W! / c.width, H! / c.height);
    const w = c.width * k;
    const h = c.height * k;
    const cont = `q ${w} 0 0 ${h} ${((W! - w) / 2).toFixed(2)} ${((H! - h) / 2).toFixed(2)} cm /I Do Q`
      .replace(/-?\d+\.\d+(e-?\d+)?/g, (v) => (+v).toFixed(2));
    const obj = [
      '<</Type/Catalog/Pages 2 0 R>>',
      '<</Type/Pages/Kids[3 0 R]/Count 1>>',
      `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${W} ${H}]/Resources<</XObject<</I 4 0 R>>>>/Contents 5 0 R>>`,
      `<</Type/XObject/Subtype/Image/Width ${c.width}/Height ${c.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpg.length}>>\nstream\n${jpg}\nendstream`,
      `<</Length ${cont.length}>>\nstream\n${cont}\nendstream`,
    ];
    let out = '%PDF-1.4\n';
    const pos = obj.map((o, i) => {
      const p = out.length;
      out += `${i + 1} 0 obj\n${o}\nendobj\n`;
      return p;
    });
    const x = out.length;
    out += `xref\n0 6\n0000000000 65535 f \n${pos.map((p) => String(p).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`;
    download(new Blob([Uint8Array.from(out, (ch) => ch.charCodeAt(0))], { type: 'application/pdf' }), fname(D, tab, '.pdf'));
  });
}

export function printPrepare(D: ProjectData, tab: 'mcd' | 'mld'): void {
  const b = area(D, tab);
  const [W, H] = pageMM(D, tab);
  const [z, o] = pageOf(D, tab).split(' ');
  const ps = document.getElementById('ps');
  if (ps) ps.textContent = `@page{size:${z} ${o === 'l' ? 'landscape' : 'portrait'};margin:0}`;
  const pr = document.getElementById('print');
  if (pr) {
    pr.innerHTML = `<svg width="${W}mm" height="${Math.max(1, H - 1)}mm" viewBox="${b.x} ${b.y} ${b.w} ${b.h}"><style>${CSS}</style>${worldMarkup(D, tab)}</svg>`;
  }
}

/* ---------- Dictionnaire (source: pages()/dictPdf/dictPrint) ---------- */

const HD = ['code', 'libellé', 'type', 'taille', 'formule'];
const DK = ['c', 'l', 't', 's', 'f'] as const;

export function dictPages(dic: DicRow[]): HTMLCanvasElement[] {
  const W = 794;
  const H = 1123;
  const X = 36;
  const col = [180, 265, 125, 55, 97];
  const out: HTMLCanvasElement[] = [];
  let g: CanvasRenderingContext2D;
  let y = 0;
  const wrap = (s: unknown, w: number): string[] => {
    const res: string[] = [];
    let line = '';
    for (const ch of String(s ?? '').split(/(?<=[ _])/)) {
      if (line && g.measureText(line + ch).width > w) {
        res.push(line);
        line = '';
      }
      line += ch;
      while (g.measureText(line).width > w) {
        let n = line.length - 1;
        while (n > 1 && g.measureText(line.slice(0, n)).width > w) n--;
        res.push(line.slice(0, n));
        line = line.slice(n);
      }
    }
    res.push(line);
    return res;
  };
  const row = (cells: unknown[], head?: boolean): void => {
    g.font = (head ? 'bold ' : '') + '12px Arial';
    const t = cells.map((c, i) => wrap(c, col[i]! - 10));
    const h = Math.max(...t.map((a) => a.length)) * 15 + 9;
    if (!head && y + h > H - 40) {
      page();
      g.font = '12px Arial';
    }
    let x = X;
    col.forEach((w, i) => {
      if (head) {
        g.fillStyle = '#d9d9d9';
        g.fillRect(x, y, w, h);
      }
      g.fillStyle = '#000';
      g.strokeStyle = '#555';
      g.strokeRect(x, y, w, h);
      t[i]!.forEach((s, j) => g.fillText(s, x + 5, y + 17 + j * 15));
      x += w;
    });
    y += h;
  };
  function page(): void {
    const c = document.createElement('canvas');
    c.width = W * 2;
    c.height = H * 2;
    g = c.getContext('2d')!;
    g.scale(2, 2);
    g.fillStyle = '#fff';
    g.fillRect(0, 0, W, H);
    g.strokeStyle = '#555';
    g.fillStyle = '#000';
    out.push(c);
    y = 40;
    if (out.length === 1) {
      g.font = 'bold 18px Arial';
      g.textAlign = 'center';
      g.fillText('Dictionnaire de données', W / 2, 48);
      g.textAlign = 'left';
      y = 66;
    }
    row(HD, true);
  }
  page();
  dic.forEach((r) => row(DK.map((k) => r[k])));
  return out;
}

export function dictPdf(dic: DicRow[]): void {
  const P = dictPages(dic);
  const obj = ['<</Type/Catalog/Pages 2 0 R>>', `<</Type/Pages/Count ${P.length}/Kids[${P.map((_p, i) => 3 + i * 3 + ' 0 R').join(' ')}]>>`];
  P.forEach((c, i) => {
    const n = 3 + i * 3;
    const j = atob(c.toDataURL('image/jpeg', 0.93).split(',')[1]!);
    const s = 'q 595.28 0 0 841.89 0 0 cm /I Do Q';
    obj.push(
      `<</Type/Page/Parent 2 0 R/MediaBox[0 0 595.28 841.89]/Resources<</XObject<</I ${n + 1} 0 R>>>>/Contents ${n + 2} 0 R>>`,
      `<</Type/XObject/Subtype/Image/Width ${c.width}/Height ${c.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${j.length}>>\nstream\n${j}\nendstream`,
      `<</Length ${s.length}>>\nstream\n${s}\nendstream`,
    );
  });
  let o = '%PDF-1.4\n';
  const pos = obj.map((b, i) => {
    const p = o.length;
    o += `${i + 1} 0 obj\n${b}\nendobj\n`;
    return p;
  });
  const x = o.length;
  o += `xref\n0 ${obj.length + 1}\n0000000000 65535 f \n${pos.map((p) => String(p).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size ${obj.length + 1}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`;
  download(new Blob([Uint8Array.from(o, (c) => c.charCodeAt(0))], { type: 'application/pdf' }), 'dictionnaire.pdf');
}

export function dictPrint(dic: DicRow[]): void {
  const ps = document.getElementById('ps');
  if (ps) ps.textContent = '@page{size:A4 portrait;margin:0}';
  const pr = document.getElementById('print');
  if (pr) {
    pr.innerHTML = dictPages(dic)
      .map((c) => `<img style="display:block;width:210mm;height:296mm" src="${c.toDataURL()}">`)
      .join('');
  }
}

export { SIZES, mm, esc };
