import { useEffect, useRef } from 'react';
import { ReactFlowProvider } from '@xyflow/react';
import { TopBar } from './components/TopBar';
import { Rail } from './components/Rail';
import { PropertiesBar, SideScrollArrows } from './components/PropertiesBar';
import { McdCanvas } from './components/McdCanvas';
import { MldCanvas } from './components/MldCanvas';
import { DictionaryPage } from './components/PrintAndErrors';
import { MldErrorPage, SqlPage } from './components/SqlPage';
import {
  ActionModal,
  AskDialog,
  CreditsDialog,
  NewProjectDialog,
  SaveNameDialog,
  SettingsDialog,
} from './components/Dialogs';
import { useAppStore, fileRef, hasContent, tabKeyOf } from './store/useAppStore';
import { check } from './lib/mcdLogic';
import { T } from './lib/i18n';
import { SPRITE } from './lib/sprite';
import { dictPrint, printPrepare } from './lib/export';

function AppInner() {
  const D = useAppStore((s) => s.D);
  const cur = useAppStore((s) => s.cur);
  const lang = useAppStore((s) => s.lang);
  const theme = useAppStore((s) => s.theme);

  const valid = check(D, lang).err.length === 0;
  const g = cur === 'mcd' || (cur === 'mld' && valid);
  const tab = cur === 'mld' && valid ? 'mld' : 'mcd';

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.title = T(lang, 'appTitle');
  }, [lang]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    document.body.classList.toggle('vm', cur === 'mld' && valid);
  }, [cur, valid]);

  const booted = useRef(false);
  useEffect(() => {
    if (booted.current) return;
    booted.current = true;
    const s = useAppStore.getState();
    if (!hasContent(s.D) && !s.D.name) s.openNew(true);
  }, []);

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      const s = useAppStore.getState();
      const tab = tabKeyOf(s.D, s.cur, s.lang);
      const isCanvas = s.cur === 'mcd' || (s.cur === 'mld' && tab === 'mld');
      if (!isCanvas) return;
      const tag = (e.target as HTMLElement | null)?.tagName || '';
      const inField = /INPUT|TEXTAREA|SELECT/.test(tag);
      if (s.cur === 'mcd' && e.code === 'Space' && !inField) {
        s.setSpaceDown(true);
        e.preventDefault();
      }
      if (inField) return;
      const mod = e.ctrlKey || e.metaKey;
      const key = String(e.key || '').toLowerCase();
      const isA = e.code === 'KeyA' || key === 'a';
      const isZ = e.code === 'KeyZ' || key === 'z';
      if (mod && !e.shiftKey && isA) {
        e.preventDefault();
        s.selectAll();
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        s.deleteSel();
        return;
      }
      if (s.cur === 'mcd' && /^Arrow(Left|Right|Up|Down)$/.test(e.key) && s.sel && s.multi.length) {
        e.preventDefault();
        const step = e.shiftKey ? 1 : 10;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        s.mcdArrow(dx, dy);
        return;
      }
      if (mod && isZ) {
        e.preventDefault();
        s.undo();
        return;
      }
      if (e.key === 'Escape') {
        s.setLinking(false);
        useAppStore.setState({ selRoute: null });
      }
    };
    const ku = (e: KeyboardEvent) => {
      if (e.code === 'Space') useAppStore.getState().setSpaceDown(false);
    };
    document.addEventListener('keydown', kd);
    document.addEventListener('keyup', ku);
    return () => {
      document.removeEventListener('keydown', kd);
      document.removeEventListener('keyup', ku);
    };
  }, []);

  useEffect(() => {
    const bp = () => {
      const s = useAppStore.getState();
      if (s.cur === 'dict') dictPrint(s.D.dic || []);
      else printPrepare(s.D, tabKeyOf(s.D, s.cur, s.lang));
    };
    window.addEventListener('beforeprint', bp);
    return () => window.removeEventListener('beforeprint', bp);
  }, []);

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      useAppStore.getState().importRaw(d);
    } catch {
      const s = useAppStore.getState();
      s.alertMsg(T(s.lang, 'badFile'));
    }
  };

  return (
    <>
      <div className="sprite" dangerouslySetInnerHTML={{ __html: SPRITE }} />
      <TopBar />
      <div id="mview" hidden={g}>
        {!g && (cur === 'dict' ? <DictionaryPage /> : cur === 'sql' ? <SqlPage /> : <MldErrorPage />)}
      </div>
      {g && (
        <div className="side-wrap">
          <aside id="side" aria-label={T(lang, 'propsAria')}>
            <PropertiesBar />
          </aside>
          <SideScrollArrows />
        </div>
      )}
      {g && (
        <div className="shell">
          <Rail />
          <main>{tab === 'mld' ? <MldCanvas /> : <McdCanvas />}</main>
        </div>
      )}
      <NewProjectDialog />
      <AskDialog />
      <CreditsDialog />
      <SaveNameDialog />
      <SettingsDialog />
      <ActionModal />
      <input
        type="file"
        id="file"
        accept=".mcd,.json,application/json"
        hidden
        ref={(el) => {
          fileRef.current = el;
        }}
        onChange={onFile}
      />
    </>
  );
}

export function App() {
  return (
    <ReactFlowProvider>
      <AppInner />
    </ReactFlowProvider>
  );
}
