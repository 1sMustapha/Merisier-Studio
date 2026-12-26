import { useEffect, useRef, useState } from 'react';
import { useAppStore, fileRef, tabKeyOf } from '../store/useAppStore';
import { L, L3, SETTINGS_TX, T } from '../lib/i18n';
import { pageOf } from '../lib/mcdLogic';
import { exportPdf, exportPng } from '../lib/export';

function useShowDialog(open: boolean) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    else if (!open && d.open) d.close();
  }, [open]);
  return ref;
}

export function NewProjectDialog() {
  const dlgNew = useAppStore((s) => s.dlgNew);
  const lang = useAppStore((s) => s.lang);
  const ref = useShowDialog(!!dlgNew);
  const [name, setName] = useState('');
  const [page, setPage] = useState('A4 l');
  const first = !!dlgNew?.first;
  const nnRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (dlgNew) {
      setName('');
      setPage(useAppStore.getState().D.page);
      setTimeout(() => nnRef.current?.focus(), 0);
    }
  }, [dlgNew]);

  const t = (k: string) => T(lang, k);
  const ok = () => {
    const v = name.trim();
    if (!v) {
      if (nnRef.current) nnRef.current.placeholder = t('enterProjName');
      nnRef.current?.focus();
      return;
    }
    useAppStore.getState().createNew(v, page);
  };

  return (
    <dialog
      id="dlg"
      ref={ref}
      onCancel={(e) => {
        if (first) e.preventDefault();
        else {
          e.preventDefault();
          useAppStore.getState().closeNew();
        }
      }}
      onClose={() => {
        if (useAppStore.getState().dlgNew) useAppStore.getState().closeNew();
      }}
    >
      <div className="col">
        <b>{t('newProjTitle')}</b>
        <label>
          <span>{t('nameReq')}</span>{' '}
          <input ref={nnRef} id="nn" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          <span>{t('pageSize')}</span>{' '}
          <select id="np" value={page} onChange={(e) => setPage(e.target.value)}>
            <option value="A4 p">{t('pgA4p')}</option>
            <option value="A4 l">{t('pgA4l')}</option>
            <option value="A3 p">{t('pgA3p')}</option>
            <option value="A3 l">{t('pgA3l')}</option>
          </select>
        </label>
        <button type="button" className="main" id="ok" onClick={ok}>
          {t('create')}
        </button>
        <button
          type="button"
          id="imp"
          onClick={() => {
            useAppStore.getState().closeNew();
            fileRef.current?.click();
          }}
        >
          {t('importProj')}
        </button>
        <button type="button" id="no" onClick={() => useAppStore.getState().closeNew()} hidden={first}>
          {t('cancel')}
        </button>
      </div>
    </dialog>
  );
}

export function AskDialog() {
  const ask = useAppStore((s) => s.ask);
  const ref = useShowDialog(!!ask);
  return (
    <dialog
      id="ask"
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        useAppStore.getState().answerAsk('');
      }}
    >
      <div className="col">
        <b id="q">{ask?.q}</b>
        <div id="opts" className="col">
          {ask?.opts.map(([v, label]) => (
            <button
              key={v + label}
              type="button"
              className={v === 'save' ? 'main' : ''}
              onClick={() => useAppStore.getState().answerAsk(v)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </dialog>
  );
}

export function CreditsDialog() {
  const open = useAppStore((s) => s.dlgCredits);
  const lang = useAppStore((s) => s.lang);
  const ref = useShowDialog(open);
  return (
    <dialog
      id="cr"
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        useAppStore.getState().setDlg('dlgCredits', false);
      }}
      onClose={() => useAppStore.getState().setDlg('dlgCredits', false)}
    >
      <div className="col">
        <b>{T(lang, 'credits')}</b>
        <div className="hint">
          <span>{T(lang, 'madeBy')}</span> <b dir="ltr">Mustapha Kassimi</b>
        </div>
        <a href="mailto:mustapha.kassimi0123@gmail.com">mustapha.kassimi0123@gmail.com</a>
        <a href="https://github.com/1sMustapha" target="_blank" rel="noopener noreferrer">
          GitHub · 1sMustapha
        </a>
        <button type="button" id="crNo" className="main" onClick={() => useAppStore.getState().setDlg('dlgCredits', false)}>
          {T(lang, 'close')}
        </button>
      </div>
    </dialog>
  );
}

export function SaveNameDialog() {
  const open = useAppStore((s) => s.dlgSaveName);
  const lang = useAppStore((s) => s.lang);
  const ref = useShowDialog(open);
  const [name, setName] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (open) {
      setName(useAppStore.getState().D.name || '');
      setTimeout(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      }, 0);
    }
  }, [open]);
  const L3d = (fr: string, ar: string, en: string) => L3(lang, fr, ar, en);
  return (
    <dialog
      id="sv"
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        useAppStore.getState().closeSaveName();
      }}
      onClose={() => {
        if (useAppStore.getState().dlgSaveName) useAppStore.getState().closeSaveName();
      }}
    >
      <form
        method="dialog"
        onSubmit={(e) => {
          e.preventDefault();
        }}
      >
        <b>{L3d('Nom du projet', 'اسم المشروع', 'Project name')}</b>
        <input
          id="svn"
          ref={inputRef}
          autoComplete="off"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              useAppStore.getState().confirmSaveName(name.trim());
            }
          }}
        />
        <div style={{ display: 'flex', gap: 8, flexDirection: 'row-reverse', justifyContent: 'flex-start' }}>
          <button type="button" onClick={() => useAppStore.getState().closeSaveName()}>
            {L3d('Annuler', 'إلغاء', 'Cancel')}
          </button>
          <button
            type="button"
            className="main"
            onClick={() => useAppStore.getState().confirmSaveName(name.trim())}
          >
            {L3d('Enregistrer', 'حفظ', 'Save')}
          </button>
        </div>
      </form>
    </dialog>
  );
}

export function SettingsDialog() {
  const open = useAppStore((s) => s.dlgSettings);
  const lang = useAppStore((s) => s.lang);
  const theme = useAppStore((s) => s.theme);
  const ref = useShowDialog(open);
  const tx = SETTINGS_TX[lang];
  return (
    <dialog
      id="st"
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        useAppStore.getState().setDlg('dlgSettings', false);
      }}
      onClose={() => {
        if (useAppStore.getState().dlgSettings) useAppStore.getState().setDlg('dlgSettings', false);
      }}
    >
      <b>{tx[0]}</b>
      <label>
        <span>{tx[1]}</span>
        <select id="sl" value={lang} onChange={(e) => useAppStore.getState().changeLang(e.target.value as any)}>
          <option value="fr">Français</option>
          <option value="ar">العربية</option>
          <option value="en">English</option>
        </select>
      </label>
      <label>
        <span>{tx[2]}</span>
        <select
          id="sm"
          value={theme}
          onChange={(e) => useAppStore.getState().setTheme(e.target.value as any)}
        >
          <option value="light">{tx[3]}</option>
          <option value="dark">{tx[4]}</option>
        </select>
      </label>
      <button type="button" onClick={() => useAppStore.getState().setDlg('dlgSettings', false)}>
        {tx[5]}
      </button>
    </dialog>
  );
}

export function ActionModal() {
  const openDl = useAppStore((s) => s.dlgDownload);
  const openPg = useAppStore((s) => s.dlgPage);
  const lang = useAppStore((s) => s.lang);
  const D = useAppStore((s) => s.D);
  const cur = useAppStore((s) => s.cur);
  const open = openDl || openPg;
  const ref = useShowDialog(open);
  const close = () => {
    useAppStore.getState().setDlg('dlgDownload', false);
    useAppStore.getState().setDlg('dlgPage', false);
  };
  const tab = tabKeyOf(D, cur, lang);

  const downloadItems: [string, string, () => void][] = [
    ['png', 'PNG', () => {
      const st = useAppStore.getState();
      exportPng(st.D, tabKeyOf(st.D, st.cur, st.lang));
    }],
    ['pdf', 'PDF', () => {
      const st = useAppStore.getState();
      exportPdf(st.D, tabKeyOf(st.D, st.cur, st.lang));
    }],
  ];

  const pgItems: [string, string, () => void][] = [
    ['A4 p', pgLabel('A4 p', 210, 297), () => useAppStore.getState().changePage('A4 p')],
    ['A4 l', pgLabel('A4 l', 297, 210), () => useAppStore.getState().changePage('A4 l')],
    ['A3 p', pgLabel('A3 p', 297, 420), () => useAppStore.getState().changePage('A3 p')],
    ['A3 l', pgLabel('A3 l', 420, 297), () => useAppStore.getState().changePage('A3 l')],
  ];

  const title = openDl ? L(lang, 'Télécharger', 'تحميل') : L(lang, 'Format de la page', 'حجم الصفحة');
  const items = openDl ? downloadItems : pgItems;
  const current = openPg ? pageOf(D, tab) : undefined;

  return (
    <dialog
      id="mx"
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <b>{title}</b>
      <div className="opts">
        {items.map(([v, html, fn], i) => (
          <button
            key={v}
            type="button"
            data-i={i}
            className={v === current ? 'on' : ''}
            onClick={() => {
              close();
              fn();
            }}
            dangerouslySetInnerHTML={openPg ? { __html: html } : undefined}
          >
            {openPg ? undefined : html}
          </button>
        ))}
      </div>
      <button type="button" data-x="" onClick={close}>
        {L(lang, 'Fermer', 'إغلاق')}
      </button>
    </dialog>
  );
}

function pgLabel(v: string, w: number, h: number): string {
  return `<i style="width:${w / 6}px;height:${h / 6}px"></i><b>${v.slice(0, 2)} ${
    v.endsWith('p') ? 'portrait' : 'paysage'
  }</b><small>${w} × ${h} mm</small>`;
}


