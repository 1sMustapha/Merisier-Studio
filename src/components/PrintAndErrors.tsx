import { useState } from 'react';
import { useAppStore } from '../store/useAppStore';
import { check } from '../lib/mcdLogic';
import { L, L3 } from '../lib/i18n';
import { dictPdf } from '../lib/export';
import type { DicRow } from '../types';

export function McdErrors() {
  const D = useAppStore((s) => s.D);
  const lang = useAppStore((s) => s.lang);
  const err = check(D, lang).err;
  return (
    <>
      <b>{L(lang, 'Corrigez le MCD avant de générer :', 'صحح MCD قبل التوليد:')}</b>
      <ul>
        {err.map((e, i) => (
          <li key={i}>{e}</li>
        ))}
      </ul>
    </>
  );
}

const TY = ['Alphanumérique', 'Texte', 'Numérique', 'Date', 'Heure', 'Booléen', 'Image'];
const K = ['c', 'l', 't', 's', 'f'] as const;
const HD = ['code', 'libellé', 'type', 'taille', 'formule'];
const HD_LOC: Record<string, string[]> = {
  en: ['code', 'label', 'type', 'size', 'formula'],
  ar: ['الرمز', 'التسمية', 'النوع', 'الحجم', 'الصيغة'],
};
const TY_LOC: Record<string, string[]> = {
  en: ['Alphanumeric', 'Text', 'Number', 'Date', 'Time', 'Boolean', 'Image'],
  ar: ['أبجدي رقمي', 'نص', 'رقمي', 'تاريخ', 'ساعة', 'منطقي', 'صورة'],
};

function fold(s: string): string {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

const TYPE_ALIASES: Record<string, string> = {
  alphanumerique: 'Alphanumérique',
  alphanumeric: 'Alphanumérique',
  texte: 'Texte',
  text: 'Texte',
  numerique: 'Numérique',
  numeric: 'Numérique',
  number: 'Numérique',
  date: 'Date',
  heure: 'Heure',
  time: 'Heure',
  booleen: 'Booléen',
  boolean: 'Booléen',
  image: 'Image',
  'أبجدي رقمي': 'Alphanumérique',
  نص: 'Texte',
  رقمي: 'Numérique',
  تاريخ: 'Date',
  ساعة: 'Heure',
  منطقي: 'Booléen',
  صورة: 'Image',
};

function normalizeType(raw: string): string {
  const v = String(raw || '').trim();
  if (!v) return 'Texte';
  return TYPE_ALIASES[fold(v)] || TYPE_ALIASES[v] || 'Texte';
}

function splitPastedLine(line: string): string[] {
  if (line.includes('\t')) return line.split('\t').map((x) => x.trim());
  if (line.includes(';')) return line.split(';').map((x) => x.trim());
  if (line.includes(',')) return line.split(',').map((x) => x.trim());
  if (/\s{2,}/.test(line)) return line.split(/\s{2,}/).map((x) => x.trim());
  return [line.trim()];
}

function looksLikeHeader(parts: string[]): boolean {
  const a = fold(parts[0] || '');
  const b = fold(parts[1] || '');
  return (a === 'code' || a === 'c' || a === 'رمز' || a === 'الرمز') && (b === 'libelle' || b === 'label' || b === 'l' || b === 'تسمية' || b === 'التسمية');
}

function fromPastedLine(line: string): DicRow {
  const p = splitPastedLine(line);
  return {
    c: p[0] || '',
    l: p[1] || '',
    t: normalizeType(p[2] || ''),
    s: p[3] || '',
    f: p[4] || '',
  };
}

export function DictionaryPage() {
  const D = useAppStore((s) => s.D);
  const lang = useAppStore((s) => s.lang);
  const picked = useAppStore((s) => s.dictPicked);
  const dic = D.dic || [];
  const [q, setQ] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [paste, setPaste] = useState('');
  const [preview, setPreview] = useState<DicRow[] | null>(null);
  const [focusIdx, setFocusIdx] = useState<number | null>(null);

  const L2 = (fr: string, ar: string, en?: string) => (en === undefined ? L(lang, fr, ar) : L3(lang, fr, ar, en));
  const heads = K.map((_k, j) => HD_LOC[lang]?.[j] || HD[j]!);
  const typeLabel = (tt: string, i: number) => TY_LOC[lang]?.[i] || tt;

  const usedAttrs = new Set((D.n || []).flatMap((n) => n.a || []));
  const filtered = dic
    .map((r, i) => ({ r, i }))
    .filter(({ r }) => {
      const v = q.trim().toLowerCase();
      if (v && !String(r.c || '').toLowerCase().includes(v) && !String(r.l || '').toLowerCase().includes(v)) return false;
      if (typeFilter && normalizeType(r.t) !== typeFilter) return false;
      return true;
    });

  const alerts: { msg: string; idx: number }[] = [];
  const seenLabels = new Map<string, number>();
  const seenCodes = new Map<string, number>();
  dic.forEach((r, i) => {
    const code = String(r.c || '').trim();
    const label = String(r.l || '').trim();
    const rowName = code || label || `#${i + 1}`;

    if (!label) {
      alerts.push({ msg: `${L2('Libellé vide', 'تسمية فارغة', 'Empty label')}: ${rowName}`, idx: i });
    } else {
      const key = fold(label);
      if (seenLabels.has(key)) {
        alerts.push({ msg: `${L2('Libellé en double', 'تسمية مكررة', 'Duplicate label')}: ${label}`, idx: i });
      } else {
        seenLabels.set(key, i);
      }
    }

    if (!code) {
      alerts.push({ msg: `${L2('Code vide', 'رمز فارغ', 'Empty code')}: ${rowName}`, idx: i });
    } else {
      const key = code.toLowerCase();
      if (seenCodes.has(key)) {
        alerts.push({ msg: `${L2('Code en double', 'رمز مكرر', 'Duplicate code')}: ${code}`, idx: i });
      } else {
        seenCodes.set(key, i);
      }
    }

    if (!String(r.s || '').trim()) {
      alerts.push({ msg: `${L2('Taille manquante', 'حجم ناقص', 'Missing size')}: ${rowName}`, idx: i });
    }

    if (code && !usedAttrs.has(code)) {
      alerts.push({ msg: `${L2('Non utilisé dans le MCD', 'غير مستخدم في MCD', 'Not used in MCD')}: ${code}`, idx: i });
    }
  });

  const countsByType: Record<string, number> = {};
  dic.forEach((r) => {
    const tt = normalizeType(r.t);
    countsByType[tt] = (countsByType[tt] || 0) + 1;
  });
  const usedCount = dic.filter((r) => r.c && usedAttrs.has(r.c)).length;
  const unusedCount = dic.length - usedCount;
  const filterActive = !!q.trim() || !!typeFilter;

  const addRow = () => {
    useAppStore.getState().dictAddRow();
    setTimeout(() => {
      const el = document.querySelector<HTMLInputElement>('#mview tbody tr:last-child [data-f="c"]');
      el?.focus();
    }, 0);
  };

  const allChecked = dic.length > 0 && picked.length === dic.length;

  const parsePaste = () => {
    const lines = paste
      .replace(/\r/g, '')
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line);
    const rows: DicRow[] = [];
    lines.forEach((line, idx) => {
      if (idx === 0 && looksLikeHeader(splitPastedLine(line))) return;
      rows.push(fromPastedLine(line));
    });
    setPreview(rows);
  };

  const confirmPaste = () => {
    if (!preview || !preview.length) return;
    useAppStore.getState().apply((DD) => {
      if (!DD.dic) DD.dic = [];
      preview.forEach((r) => DD.dic!.push({ ...r }));
    });
    setPaste('');
    setPreview(null);
  };

  const focusRow = (i: number) => {
    const row = useAppStore.getState().D.dic?.[i];
    if (row && filterActive) {
      const v = q.trim().toLowerCase();
      const matchQ = !v || String(row.c || '').toLowerCase().includes(v) || String(row.l || '').toLowerCase().includes(v);
      const matchT = !typeFilter || normalizeType(row.t) === typeFilter;
      if (!matchQ || !matchT) {
        setQ('');
        setTypeFilter('');
      }
    }
    setFocusIdx(i);
    const run = () => {
      const el = document.querySelector<HTMLInputElement>(`#mview tbody tr[data-i="${i}"] [data-f="c"]`);
      if (!el) return false;
      el.scrollIntoView({ block: 'nearest' });
      el.focus({ preventScroll: true });
      return true;
    };
    setTimeout(() => {
      if (!run()) setTimeout(run, 60);
    }, 0);
  };

  return (
    <div className="dict-layout">
      <aside className="dict-col dict-left" aria-label={L2('Recherche, filtre et résumé', 'بحث وتصفية وملخص', 'Search, filter and summary')}>
        <section className="dict-panel">
          <div className="dict-panel-head">
            <span className="dict-panel-title">{L2('Recherche et filtre', 'بحث وتصفية', 'Search and filter')}</span>
            {filterActive && (
              <button
                type="button"
                className="dict-clear"
                onClick={() => {
                  setQ('');
                  setTypeFilter('');
                }}
                style={{ height: 24, padding: '0 8px', fontSize: 11, borderRadius: 7 }}
              >
                {L2('Effacer', 'مسح', 'Clear')}
              </button>
            )}
          </div>
          <label className="dict-field">
            <span>{L2('Rechercher par code ou libellé', 'البحث بالرمز أو التسمية', 'Search by code or label')}</span>
            <input
              id="dictQ"
              type="search"
              placeholder={L2('Code ou libellé…', 'الرمز أو التسمية…', 'Code or label…')}
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </label>
          <label className="dict-field">
            <span>{L2('Type', 'النوع', 'Type')}</span>
            <select id="dictType" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
              <option value="">{L2('Tous les types', 'جميع الأنواع', 'All types')}</option>
              {TY.map((tt, n) => (
                <option key={tt} value={tt}>
                  {typeLabel(tt, n)}
                </option>
              ))}
            </select>
          </label>
          {filterActive && (
            <div style={{ fontSize: 11, color: 'var(--dim)' }}>
              {filtered.length} / {dic.length} {L2('lignes affichées', 'سطر معروض', 'rows shown')}
            </div>
          )}
        </section>

        <section className="dict-panel">
          <div className="dict-panel-head">
            <span className="dict-panel-title">{L2('Résumé', 'ملخص', 'Summary')}</span>
            <span className="dict-badge">{dic.length}</span>
          </div>
          <div className="dict-summary-list">
            <div className="dict-summary-row">
              <span>{L2('Total des propriétés', 'إجمالي الخصائص', 'Total properties')}</span>
              <b>{dic.length}</b>
            </div>
            {TY.map((tt, n) => (
              <div className="dict-summary-row" key={tt} style={{ opacity: countsByType[tt] ? 1 : 0.55 }}>
                <span>{typeLabel(tt, n)}</span>
                <b>{countsByType[tt] || 0}</b>
              </div>
            ))}
            <div className="dict-summary-row">
              <span>{L2('Utilisées dans le MCD', 'مستخدمة في MCD', 'Used in MCD')}</span>
              <b>{usedCount}</b>
            </div>
            <div className="dict-summary-row">
              <span>{L2('Non utilisées', 'غير مستخدمة', 'Unused')}</span>
              <b>{unusedCount}</b>
            </div>
          </div>
        </section>
      </aside>

      <div className="box2 dict-main">
        <div className="bar">
          <h2>{L2('Dictionnaire de données', 'قاموس المعطيات', 'Data dictionary')}</h2>
          <button id="add" type="button" onClick={addRow}>
            + {L2('Ajouter', 'إضافة', 'Add')}
          </button>
          <button id="dpdf" type="button" onClick={() => dictPdf(dic)}>
            ⤓ {L2('Télécharger PDF', 'تحميل PDF', 'Download PDF')}
          </button>
        </div>
        <div className="selbar" hidden={picked.length === 0}>
          <b>
            {picked.length} {L2('sélectionné(s)', 'محدد', 'selected')}
          </b>
          <button id="ds" className="red" type="button" onClick={() => useAppStore.getState().dictDeleteRows(picked)}>
            {L2('Supprimer la sélection', 'حذف المحدد', 'Delete selection')}
          </button>
          <button id="dc" type="button" onClick={() => useAppStore.getState().dictSetPicked([])}>
            {L2('Effacer', 'إلغاء التحديد', 'Clear')}
          </button>
        </div>
        <div className="tw">
          <table>
            <thead>
              <tr>
                <th>
                  <input
                    type="checkbox"
                    id="all"
                    checked={allChecked}
                    onChange={(e) =>
                      useAppStore.getState().dictSetPicked(e.target.checked ? dic.map((_r, i) => i) : [])
                    }
                  />
                </th>
                {heads.map((h, j) => (
                  <th key={j}>{h}</th>
                ))}
                <th />
              </tr>
            </thead>
            <tbody>
              {filtered.map(({ r, i }) => (
                <tr
                  key={i}
                  data-i={i}
                  className={(picked.includes(i) ? 'on ' : '') + (focusIdx === i ? 'dict-row-focus' : '')}
                >
                  <td>
                    <input
                      type="checkbox"
                      className="ck"
                      checked={picked.includes(i)}
                      onChange={(e) => {
                        const next = e.target.checked ? [...picked, i] : picked.filter((x) => x !== i);
                        useAppStore.getState().dictSetPicked(next);
                      }}
                    />
                  </td>
                  {K.map((k, j) => (
                    <td key={k} data-l={heads[j]}>
                      {k === 't' ? (
                        <select
                          data-f="t"
                          value={normalizeType(r.t)}
                          onChange={(e) => useAppStore.getState().dictEdit(i, 't', e.target.value.trim())}
                        >
                          {TY.map((tt, n) => (
                            <option key={tt} value={tt}>
                              {typeLabel(tt, n)}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          data-f={k}
                          value={r[k] || ''}
                          onChange={(e) => {
                            const el = e.target;
                            const v = el.value.trim();
                            if (
                              k === 'c' &&
                              v &&
                              (/\s/.test(v) ||
                                v.includes('-') ||
                                /^\d/.test(v) ||
                                dic.some((x, idx) => idx !== i && x.c.toLowerCase() === v.toLowerCase()))
                            ) {
                              el.value = r.c || '';
                              el.setCustomValidity(L2('Ce code existe déjà', 'هذا الرمز موجود', 'This code already exists'));
                              el.reportValidity();
                              el.setCustomValidity('');
                              return;
                            }
                            const ok = useAppStore.getState().dictEdit(i, k, v);
                            if (!ok) el.value = r[k] || '';
                          }}
                        />
                      )}
                    </td>
                  ))}
                  <td>
                    <button
                      type="button"
                      data-del=""
                      className="red"
                      onClick={() => useAppStore.getState().dictDeleteRows([i])}
                    >
                      <svg>
                        <use href="#i-trash" />
                      </svg>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {filtered.length === 0 && (
          <div className="dict-ok" style={{ padding: '12px 4px' }}>
            {filterActive
              ? L2('Aucune propriété ne correspond au filtre.', 'لا توجد خاصية تطابق التصفية.', 'No property matches the filter.')
              : L2('Le dictionnaire est vide. Ajoutez une propriété ou collez une liste.', 'القاموس فارغ. أضف خاصية أو الصق قائمة.', 'The dictionary is empty. Add a property or paste a list.')}
          </div>
        )}
        <button
          id="add2"
          type="button"
          onClick={() => {
            addRow();
            document.getElementById('add2')?.scrollIntoView({ block: 'nearest' });
          }}
        >
          + {L2('Ajouter', 'إضافة', 'Add')}
        </button>
      </div>

      <aside className="dict-col dict-right" aria-label={L2('Alertes et ajout rapide', 'تنبيهات وإضافة سريعة', 'Alerts and quick add')}>
        <section className="dict-panel">
          <div className="dict-panel-head">
            <span className="dict-panel-title">{L2('Alertes Merise', 'تنبيهات Merise', 'Merise alerts')}</span>
            <span className={'dict-badge ' + (alerts.length ? 'warn' : 'muted')}>{alerts.length}</span>
          </div>
          {alerts.length === 0 ? (
            <div className="dict-ok">{L2('Aucune alerte', 'لا توجد تنبيهات', 'No alerts')}</div>
          ) : (
            <div className="dict-alerts">
              {alerts.map((a, idx) => (
                <button
                  key={idx}
                  type="button"
                  className="dict-alert"
                  onClick={() => focusRow(a.idx)}
                  title={L2('Aller à la ligne', 'الانتقال إلى السطر', 'Jump to row')}
                >
                  <span className="dict-alert-dot" />
                  <span>{a.msg}</span>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="dict-panel">
          <div className="dict-panel-head">
            <span className="dict-panel-title">{L2('Ajout rapide', 'إضافة سريعة', 'Quick add')}</span>
          </div>
          <div style={{ fontSize: 11.5, lineHeight: 1.45, color: 'var(--dim)' }}>
            {L2(
              'Collez des lignes depuis Excel/Word : code, libellé, type, taille, formule.',
              'الصق أسطراً من Excel/Word: الرمز، التسمية، النوع، الحجم، الصيغة.',
              'Paste rows from Excel/Word: code, label, type, size, formula.',
            )}
          </div>
          <textarea
            id="dictPaste"
            value={paste}
            onChange={(e) => setPaste(e.target.value)}
            placeholder={L2(
              'code\tlibellé\ttype\ttaille\tformule',
              'الرمز\tالتسمية\tالنوع\tالحجم\tالصيغة',
              'code\tlabel\ttype\tsize\tformula',
            )}
          />
          <div className="dict-actions">
            <button type="button" onClick={parsePaste} disabled={!paste.trim()}>
              {L2('Prévisualiser', 'معاينة', 'Preview')}
            </button>
            {preview !== null && (
              <button type="button" className="main" onClick={confirmPaste} disabled={!preview.length}>
                + {L2('Ajouter', 'إضافة', 'Add')} {preview.length ? `(${preview.length})` : ''}
              </button>
            )}
            {preview !== null && (
              <button
                type="button"
                onClick={() => {
                  setPreview(null);
                }}
              >
                {L2('Annuler', 'إلغاء', 'Cancel')}
              </button>
            )}
          </div>
          {preview !== null &&
            (preview.length ? (
              <div className="dict-preview">
                <table>
                  <thead>
                    <tr>
                      {heads.map((h, j) => (
                        <th key={j}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {preview.map((r, i) => (
                      <tr key={i}>
                        {K.map((k) => (
                          <td key={k} title={String(r[k] || '')}>
                            {k === 't' ? typeLabel(normalizeType(r.t), Math.max(0, TY.indexOf(normalizeType(r.t)))) : r[k] || ''}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="dict-ok">{L2('Aucune ligne détectée', 'لم يتم اكتشاف أسطر', 'No rows detected')}</div>
            ))}
        </section>
      </aside>
    </div>
  );
}
