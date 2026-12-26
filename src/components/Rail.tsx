import { useAppStore, fileRef, tabKeyOf, hasContent } from '../store/useAppStore';
import { L, T } from '../lib/i18n';

export function Rail() {
  const lang = useAppStore((s) => s.lang);
  const linking = useAppStore((s) => s.linking);
  const t = (k: string) => T(lang, k);

  const addAt = (type: 'e' | 'a') => {
    const s = useAppStore.getState();
    const el = document.getElementById('wrap');
    const r = el ? el.getBoundingClientRect() : { width: 800, height: 600 };
    const j = (s.D.n.length % 6) * 25;
    const x = (r.width / 2 - s.view.x) / s.view.k + j;
    const y = (r.height / 2 - s.view.y) / s.view.k + j;
    s.addMcdNode(type, x, y);
  };

  return (
    <aside className="rail" aria-label={t('tools')}>
      <button
        className="ib prim"
        id="bN"
        type="button"
        title={t('newProj')}
        onClick={async () => {
          const s = useAppStore.getState();
          if (await s.guard()) s.openNew(false);
        }}
      >
        <svg>
          <use href="#i-new" />
        </svg>
        <span>{t('newShort')}</span>
      </button>
      <span className="sep" />
      <button
        className="ib"
        id="bE"
        type="button"
        title={t('addEnt')}
        aria-label={t('addEnt')}
        onClick={() => addAt('e')}
      >
        <svg>
          <use href="#i-entity" />
        </svg>
        <span>{t('ent')}</span>
      </button>
      <button className="ib" id="bA" type="button" title={t('addAssoc')} onClick={() => addAt('a')}>
        <svg>
          <use href="#i-assoc" />
        </svg>
        <span>{t('assoc')}</span>
      </button>
      <button
        className={'ib' + (linking ? ' on' : '')}
        id="bL"
        type="button"
        title={t('linkAct')}
        onClick={() => {
          const s = useAppStore.getState();
          s.setLinking(!s.linking);
        }}
      >
        <svg>
          <use href="#i-link" />
        </svg>
        <span>{t('linkAct')}</span>
      </button>
      <button
        className="ib danger"
        id="bD"
        type="button"
        title={t('delSel')}
        onClick={() => useAppStore.getState().deleteSel()}
      >
        <svg>
          <use href="#i-trash" />
        </svg>
        <span>{t('delShort')}</span>
      </button>
      <button
        className="ib keep"
        id="bU"
        type="button"
        title={t('undo')}
        aria-label={t('undo')}
        onClick={() => useAppStore.getState().undo()}
      >
        <svg>
          <use href="#i-undo" />
        </svg>
        <span>{t('undo')}</span>
      </button>
      <span className="sep" />
      <button
        className="ib"
        id="bC"
        type="button"
        title={t('clearPage')}
        onClick={() => void useAppStore.getState().clearPage()}
      >
        <svg>
          <use href="#i-clear" />
        </svg>
        <span>{t('clearShort')}</span>
      </button>
      <span className="sep" />
      <button
        className="ib"
        id="bO"
        type="button"
        title={t('importProj')}
        onClick={async () => {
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
        }}
      >
        <svg>
          <use href="#i-up" />
        </svg>
        <span>{t('importShort')}</span>
      </button>
      <button className="ib" id="bS" type="button" title={t('saveProj')} onClick={() => useAppStore.getState().saveNow()}>
        <svg>
          <use href="#i-down" />
        </svg>
        <span>{t('saveShort')}</span>
      </button>
      <button
        className="ib keep"
        id="xDl"
        type="button"
        title={L(lang, 'Télécharger', 'تحميل')}
        onClick={() => useAppStore.getState().setDlg('dlgDownload', true)}
      >
        <svg>
          <use href="#i-down" />
        </svg>
        <span>{L(lang, 'Télécharger', 'تحميل')}</span>
      </button>
      <button
        className="ib keep"
        id="xPg"
        type="button"
        title={L(lang, 'Page', 'الصفحة')}
        onClick={() => useAppStore.getState().setDlg('dlgPage', true)}
      >
        <svg>
          <use href="#i-doc" />
        </svg>
        <span>{L(lang, 'Page', 'الصفحة')}</span>
      </button>
    </aside>
  );
}

export function currentTabKey(): 'mcd' | 'mld' {
  const s = useAppStore.getState();
  return tabKeyOf(s.D, s.cur, s.lang);
}
