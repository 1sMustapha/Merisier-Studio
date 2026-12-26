import type { DicRow, McdNode, ProjectData } from '../types';
import { ident, parseRows } from './geometry';
import { build } from './mcdLogic';

export type Db = 'mysql' | 'postgres' | 'sqlite' | 'sqlserver';

interface Meta {
  t: string;
  s: string;
  d: string;
}

export function meta(D: ProjectData, _n: McdNode | undefined, a: string): Meta {
  const r = (D.dic || []).find((x: DicRow) => x.c === a);
  if (r) {
    const sz = String(r.s || '').replace(/\s/g, '');
    const dec = /^\d+[,.]\d+$/.test(sz);
    const num = /^\d+$/.test(sz) && +sz > 0;
    const map: Record<string, string> = {
      Alphanumérique: 'VARCHAR',
      Texte: 'VARCHAR',
      Numérique: dec ? 'DECIMAL' : +sz > 9 ? 'BIGINT' : 'INT',
      Date: 'DATE',
      Heure: 'TIME',
      Booléen: 'BOOLEAN',
      Image: 'BLOB',
    };
    const t = map[r.t] || 'VARCHAR';
    return {
      t,
      s: t === 'DECIMAL' ? sz.replace('.', ',') : t === 'VARCHAR' ? (num ? sz : '255') : '',
      d: r.l,
    };
  }
  const t = /^(id|num|n°|code)|_id$|qte|quantit|age$/i.test(a)
    ? 'INT'
    : /date/i.test(a)
      ? 'DATE'
      : /prix|montant|salaire|total|solde/i.test(a)
        ? 'DECIMAL'
        : 'VARCHAR';
  return { t, s: t === 'VARCHAR' ? '50' : t === 'DECIMAL' ? '10,2' : '', d: '' };
}

export interface ModelCol {
  k: string;
  n: string;
  ref?: string | null;
  extra: string;
  type: string;
  pk: boolean;
  nul: boolean;
  uq: boolean;
}

export interface ModelTable {
  name: string;
  cols: ModelCol[];
}

export function model(D: ProjectData, fs = 12): ModelTable[] {
  return build(D, fs).t.map((t) => {
    const node = D.n.find((n) => 'T' + n.id === t.id);
    const near = [node, ...D.l.filter((l) => l.en === (node && node.id)).map((l) => D.n.find((n) => n.id === l.as))];
    const cols: ModelCol[] = parseRows(t.text).map((c) => {
      let m: Meta;
      if (c.ref) {
        const e = D.n.find((n) => n.type === 'e' && n.name === c.ref);
        const b = c.n.replace(/_\d+$/, '');
        m = meta(D, e, e && e.a.includes(c.n) ? c.n : e && e.a.includes(b) ? b : e ? e.a[0] || '' : c.n);
      } else {
        const base = near.some((n) => n && n.a.includes(c.n)) ? c.n : c.n.replace(/_\d+$/, '');
        m = meta(D, near.find((n) => n && n.a.includes(base)), base);
      }
      const type = m.t + (['VARCHAR', 'CHAR', 'DECIMAL'].includes(m.t) && m.s ? `(${m.s})` : '');
      return { ...c, type, pk: c.k.includes('PK'), nul: /NULL/.test(c.extra), uq: /UNIQUE/.test(c.extra) };
    });
    return { name: t.name, cols };
  });
}

export function sql(M: ModelTable[], db: Db): string {
  const q = (s: string) => {
    const x = ident(s);
    return db === 'mysql' ? '`' + x + '`' : db === 'sqlserver' ? '[' + x + ']' : '"' + x + '"';
  };
  const type = (t: string) =>
    db === 'postgres'
      ? t.replace('DATETIME', 'TIMESTAMP').replace('BLOB', 'BYTEA')
      : db === 'sqlserver'
        ? t
            .replace('BOOLEAN', 'BIT')
            .replace('BLOB', 'VARBINARY(MAX)')
            .replace('VARCHAR', 'NVARCHAR')
            .replace('TEXT', 'NVARCHAR(MAX)')
            .replace('DATETIME', 'DATETIME2')
        : t;
  const after: string[] = [];
  const creates = M.map((t) => {
    const pk = t.cols.filter((c) => c.pk);
    const lines = t.cols.map((c) => `  ${q(c.n)} ${type(c.type)}${c.nul ? ' NULL' : ' NOT NULL'}`);
    if (pk.length) lines.push(`  PRIMARY KEY (${pk.map((c) => q(c.n)).join(', ')})`);
    [...new Set(t.cols.filter((c) => c.ref).map((c) => c.ref))].forEach((ref) => {
      const to = M.find((x) => x.name === ref);
      const keys = to ? to.cols.filter((c) => c.pk).map((c) => q(c.n)) : [];
      const mine = t.cols.filter((c) => c.ref === ref);
      for (let i = 0; i < mine.length; i += keys.length || 1) {
        const part = mine.slice(i, i + (keys.length || 1));
        if (part.some((c) => c.uq)) {
          const cs = part.map((c) => q(c.n)).join(', ');
          if (db === 'sqlserver' && part.some((c) => c.nul)) {
            after.push(
              `CREATE UNIQUE INDEX ${q('ux_' + t.name + '_' + part[0]!.n)} ON ${q(t.name)} (${cs}) WHERE ${part
                .map((c) => q(c.n) + ' IS NOT NULL')
                .join(' AND ')};`,
            );
          } else lines.push(`  UNIQUE (${cs})`);
        }
        const fk = `FOREIGN KEY (${mine
          .slice(i, i + (keys.length || 1))
          .map((c) => q(c.n))
          .join(', ')}) REFERENCES ${q(ref!)} (${keys.join(', ')})`;
        if (db === 'sqlite') lines.push('  ' + fk);
        else after.push(`ALTER TABLE ${q(t.name)} ADD ${fk};`);
      }
    });
    return `CREATE TABLE ${q(t.name)} (\n${lines.join(',\n')}\n);`;
  });
  return [...creates, ...after].join('\n\n');
}

export const SQL_RX =
  /(`[^`]*`|"[^"]*"|\[[^\]]*\])|\b(CREATE|TABLE|ALTER|ADD|PRIMARY|FOREIGN|KEY|REFERENCES|UNIQUE|INDEX|ON|WHERE|IS|AND|NOT|NULL)\b|\b(BIGINT|INT|VARCHAR|NVARCHAR|CHAR|TEXT|DECIMAL|DATE|DATETIME2?|TIMESTAMP|TIME|BOOLEAN|BIT|BLOB|BYTEA|VARBINARY|MAX)\b|\b(\d+)\b/g;
