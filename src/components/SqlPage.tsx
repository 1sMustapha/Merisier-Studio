import { useMemo } from 'react';
import { useAppStore } from '../store/useAppStore';
import { check } from '../lib/mcdLogic';
import { L, T } from '../lib/i18n';
import { esc } from '../lib/render';
import { model, sql, SQL_RX, type Db } from '../lib/sql';
import { ident } from '../lib/geometry';
import { McdErrors } from './PrintAndErrors';

const DBS: [Db, string][] = [
  ['mysql', 'MySQL'],
  ['postgres', 'PostgreSQL'],
  ['sqlite', 'SQLite'],
  ['sqlserver', 'SQL Server'],
];

export function SqlPage() {
  const D = useAppStore((s) => s.D);
  const lang = useAppStore((s) => s.lang);
  const db = useAppStore((s) => s.db);
  const setDb = useAppStore((s) => s.setDb);
  const c = useMemo(() => check(D, lang), [D, lang]);
  if (c.err.length) return <McdErrors />;

  const M = model(D, D.fs || 12);
  const code = sql(M, db);
  const text = code || '-- ' + L(lang, 'Aucune table', 'لا توجد جداول');
  const hi = text
    .split('\n')
    .map(
      (l) =>
        `<span class="ln">${esc(l)
          .replace(/&quot;/g, '"')
          .replace(SQL_RX, (m, id, kw, ty) => `<b class="${id ? 'i' : kw ? 'k' : ty ? 't' : 'n'}">${m}</b>`)}</span>`,
    )
    .join('');

  return (
    <div className="ed">
      {c.warn.length ? (
        <details>
          <summary>
            {L(lang, 'Remarques', 'ملاحظات')} ({c.warn.length})
          </summary>
          <ul>
            {c.warn.map((e, i) => (
              <li key={i}>{esc(e)}</li>
            ))}
          </ul>
        </details>
      ) : null}
      <div className="etop">
        <span className="etab">
          <em>SQL</em> schema.sql
        </span>
        <select id="db" value={db} onChange={(e) => setDb(e.target.value as Db)}>
          {DBS.map(([v, n]) => (
            <option key={v} value={v}>
              {n}
            </option>
          ))}
        </select>
        <button id="cp" type="button" onClick={() => void navigator.clipboard.writeText(code)}>
          {L(lang, 'Copier', 'نسخ')}
        </button>
        <button
          id="dl"
          type="button"
          onClick={() => {
            const a = document.createElement('a');
            a.href = URL.createObjectURL(new Blob([code], { type: 'text/plain' }));
            a.download = ident(D.name || 'merise') + '.sql';
            a.click();
          }}
        >
          ⤓ .sql
        </button>
      </div>
      <pre className="sql" dangerouslySetInnerHTML={{ __html: hi }} />
    </div>
  );
}

export function MldErrorPage() {
  return <McdErrors />;
}

export function useT() {
  const lang = useAppStore((s) => s.lang);
  return (k: string, ...args: any[]) => T(lang, k, ...args);
}
