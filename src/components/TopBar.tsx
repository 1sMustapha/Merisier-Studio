import { useEffect, useState, type ReactNode } from 'react';
import { useAppStore, fileRef, KEY, hasContent } from '../store/useAppStore';
import { L, SETTINGS_TX, T } from '../lib/i18n';
import { pageOf } from '../lib/mcdLogic';

function useNarrow(): boolean {
  const [narrow, setNarrow] = useState(() => window.matchMedia('(max-width:999px)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(max-width:999px)');
    const fn = () => setNarrow(mq.matches);
    mq.addEventListener('change', fn);
    return () => mq.removeEventListener('change', fn);
  }, []);
  return narrow;
}

const TAB_ICONS: Record<string, ReactNode> = {
  dict: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6 4h11a2 2 0 0 1 2 2v14H8a2 2 0 0 0-2 2V4z" />
      <path d="M6 4a2 2 0 0 0-2 2v14" />
      <path d="M9 8h7M9 12h7M9 16h4" />
    </svg>
  ),
  mcd: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="4" y="4" width="16" height="16" rx="2" />
      <path d="M4 10h16M12 10v10" />
    </svg>
  ),
  mld: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3" y="5" width="8" height="6" rx="1" />
      <rect x="13" y="13" width="8" height="6" rx="1" />
      <path d="M11 8h2a2 2 0 0 1 2 2v3" />
    </svg>
  ),
  sql: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 7c0-1.7 3.1-3 7-3s7 1.3 7 3-3.1 3-7 3-7-1.3-7-3z" />
      <path d="M5 7v5c0 1.7 3.1 3 7 3s7-1.3 7-3V7" />
      <path d="M5 12v5c0 1.7 3.1 3 7 3s7-1.3 7-3v-5" />
    </svg>
  ),
};

export function TopBar() {
  const lang = useAppStore((s) => s.lang);
  const cur = useAppStore((s) => s.cur);
  const D = useAppStore((s) => s.D);
  const menuOpen = useAppStore((s) => s.menuOpen);
  const setMenuOpen = useAppStore((s) => s.setMenuOpen);
  const narrow = useNarrow();

  useEffect(() => {
    const h = (e: PointerEvent) => {
      const t = e.target as Element | null;
      if (t && !t.closest('#nr') && !t.closest('#bMenu') && useAppStore.getState().menuOpen) {
        useAppStore.getState().setMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', h);
    return () => document.removeEventListener('pointerdown', h);
  }, []);

  const t = (k: string) => T(lang, k);
  const st = SETTINGS_TX[lang];
  const tab = cur === 'mld' ? 'mld' : 'mcd';
  const pageVal = pageOf(D, tab);

  const gh = (
    <a
      key="gh"
      id="bGh"
      className="cp gh"
      href="https://github.com/1sMustapha"
      target="_blank"
      rel="noopener noreferrer"
      title={t('ghTitle')}
      aria-label="GitHub"
    >
      <svg>
        <use href="#i-github" />
      </svg>
    </a>
  );
  const th = (
    <button
      key="th"
      id="th"
      className="cp"
      type="button"
      title={t(useAppStore.getState().theme === 'dark' ? 'lightMode' : 'darkMode')}
      onClick={() => {
        const s = useAppStore.getState();
        s.setTheme(s.theme === 'dark' ? 'light' : 'dark');
      }}
    >
      <svg>
        <use href="#i-moon" />
      </svg>
      <span>{L3theme(lang, useAppStore.getState().theme)}</span>
    </button>
  );
  const bset = (
    <button
      key="bset"
      id="bSet"
      className="cp"
      type="button"
      title={st[0]}
      onClick={() => {
        setMenuOpen(false);
        useAppStore.getState().setDlg('dlgSettings', true);
      }}
    >
      <svg viewBox="0 0 24 24" className="settings-icon">
        <circle cx="12" cy="12" r="3" />
        <circle cx="12" cy="12" r="7" />
        <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1" />
      </svg>
      <span>{st[0]}</span>
    </button>
  );

  const tabs: [string, string][] = [
    ['dict', L(lang, 'Dictionnaire', 'القاموس')],
    ['mcd', 'MCD'],
    ['mld', 'MLD'],
    ['sql', 'SQL'],
  ];

  const importClick = async () => {
    const s = useAppStore.getState();
    if (!hasContent(s.D) && !s.D.name) {
      fileRef.current?.click();
      return;
    }
    if (!hasContent(s.D)) {
      fileRef.current?.click();
      return;
    }
    const v = await s.askUser(T(s.lang, 'guardQ'), [
      ['save', T(s.lang, 'guardSave')],
      ['skip', T(s.lang, 'guardSkip')],
      ['', T(s.lang, 'cancel')],
    ]);
    if (!v) return;
    if (v === 'save') {
      s.saveNow();
      const v2 = await s.askUser(T(s.lang, 'guardQ'), [
        ['import', T(s.lang, 'importProj')],
        ['', T(s.lang, 'cancel')],
      ]);
      if (v2 !== 'import') return;
    }
    fileRef.current?.click();
  };

  return (
    <nav>
      <div id="nl">
        <strong className="logo">
          <svg width="28" height="28" viewBox="0 0 40 40" aria-hidden="true">
            <defs>
              <clipPath id="msLogoClip">
                <rect width="40" height="40" rx="11" />
              </clipPath>
            </defs>
            <g clipPath="url(#msLogoClip)">
              <rect width="20" height="40" fill="#0066cc" />
              <rect x="20" width="20" height="40" fill="#009a93" />
            </g>
            <path d="M11 29V12l9 9 9-9v17" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span style={{ font: '800 17px system-ui', color: '#0066cc', direction: 'ltr' }}>
            Merisier <span style={{ color: '#009a93' }}>Studio</span>
          </span>
        </strong>
        {!narrow && gh}
        {!narrow && th}
        {!narrow && bset}
      </div>
      <div id="mnav">
        {tabs.map(([k, label]) => (
          <button
            key={k}
            type="button"
            data-t={k}
            className={k === cur ? 'on' : ''}
            onClick={() => useAppStore.getState().showTab(k as any)}
          >
            {TAB_ICONS[k]}
            <span>{label}</span>
          </button>
        ))}
      </div>
      <div id="nr" className={menuOpen ? 'open' : ''}>
        {narrow && bset}
        {narrow && gh}
        {narrow && th}
        <input
          id="pn"
          placeholder={t('projName')}
          value={D.name || ''}
          onChange={(e) => {
            const D2 = { ...useAppStore.getState().D, name: e.target.value };
            useAppStore.setState({ D: D2 });
            try {
              localStorage.setItem(KEY, JSON.stringify(useAppStore.getState().D));
            } catch {
              /* ignore */
            }
          }}
        />
        <select
          id="pg"
          value={pageVal}
          onChange={(e) => useAppStore.getState().changePage(e.target.value)}
        >
          <option value="A4 p">{t('pgA4p')}</option>
          <option value="A4 l">{t('pgA4l')}</option>
          <option value="A3 p">{t('pgA3p')}</option>
          <option value="A3 l">{t('pgA3l')}</option>
        </select>
        <button id="bImpNav" className="cp" type="button" title={t('importProj')} onClick={importClick}>
          <svg>
            <use href="#i-up" />
          </svg>
          <span>{t('importShort')}</span>
        </button>
        <div className="dw">
          <button id="bDl" className="cp" type="button" title={t('saveMenu')}>
            <svg>
              <use href="#i-down" />
            </svg>
            <span>{t('saveMenu')}</span>
          </button>
          <div className="dmenu" id="dmenu" hidden>
            <button className="mi" id="bMcd" type="button">
              <svg>
                <use href="#i-doc" />
              </svg>
              <span>{t('mcdExport')}</span>
            </button>
            <button className="mi" id="bP" type="button">
              <svg>
                <use href="#i-img" />
              </svg>
              PNG
            </button>
            <button className="mi" id="bF" type="button">
              <svg>
                <use href="#i-pdf" />
              </svg>
              PDF
            </button>
          </div>
        </div>
        <button
          id="bSave"
          className="cp"
          type="button"
          title={L(lang, 'Enregistrer le projet', 'حفظ المشروع')}
          onClick={() => useAppStore.getState().openSaveName()}
        >
          <svg>
            <use href="#i-down" />
          </svg>
          <span>{L(lang, 'Enregistrer le projet', 'حفظ المشروع')}</span>
        </button>
        <button
          id="bLg"
          className="cp"
          type="button"
          title={t('langTitle')}
          onClick={() => {
            const s = useAppStore.getState();
            s.changeLang(s.lang === 'fr' ? 'ar' : 'fr');
          }}
        >
          {t('langBtn')}
        </button>
        <button
          id="bR"
          className="cp"
          type="button"
          title={t('credits')}
          aria-label={t('credits')}
          onClick={() => useAppStore.getState().setDlg('dlgCredits', true)}
        >
          <svg>
            <use href="#i-info" />
          </svg>
        </button>
      </div>
      <button
        id="bMenu"
        type="button"
        aria-label="Menu"
        onClick={() => setMenuOpen(!menuOpen)}
      >
        ☰
      </button>
    </nav>
  );
}

function L3theme(lang: string, theme: string): string {
  if (theme === 'dark') {
    if (lang === 'ar') return 'داكن';
    if (lang === 'en') return 'Dark';
    return 'Sombre';
  }
  if (lang === 'ar') return 'فاتح';
  if (lang === 'en') return 'Light';
  return 'Clair';
}
