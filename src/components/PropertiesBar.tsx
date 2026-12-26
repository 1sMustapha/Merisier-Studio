import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useAppStore, tabKeyOf } from '../store/useAppStore';
import { CARDS, FONTS, geom, ident } from '../lib/geometry';
import { check, isPk, nodeById, reorderPk } from '../lib/mcdLogic';
import { buildMLDLinks, type MldLink } from '../lib/mldLinks';
import { T } from '../lib/i18n';
import type { McdLink, McdNode, MldTable, RouteOverride } from '../types';

type FmtKind = 'node' | 'table' | 'link';

function CommitInput(props: {
  id?: string;
  value: string | number;
  onCommit: (v: string) => string | void;
  type?: string;
  min?: number;
  max?: number;
  step?: number;
  dir?: string;
  placeholder?: string;
}) {
  const [v, setV] = useState(String(props.value ?? ''));
  useEffect(() => {
    setV(String(props.value ?? ''));
  }, [props.value]);
  return (
    <input
      id={props.id}
      type={props.type}
      min={props.min}
      max={props.max}
      step={props.step}
      dir={props.dir}
      placeholder={props.placeholder}
      value={v}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => {
        if (v !== String(props.value ?? '')) {
          const r = props.onCommit(v);
          if (typeof r === 'string') setV(r);
        }
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
    />
  );
}

function useLive(onValue: (v: string) => void) {
  const base = useRef<string | null>(null);
  return {
    onFocus: () => {
      base.current = JSON.stringify(useAppStore.getState().D);
    },
    onChange: (e: { currentTarget: { value: string } }) => {
      if (base.current) {
        useAppStore.getState().pushRaw(base.current);
        base.current = null;
      }
      onValue(e.currentTarget.value);
    },
    onBlur: () => {
      base.current = null;
    },
  };
}

function ColorField(props: { id: string; label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label>
      {props.label}{' '}
      <input type="color" id={props.id} value={props.value} onChange={(e) => props.onChange(e.target.value)} />
    </label>
  );
}

function FmtControls({
  kind,
  ids,
  item,
  tail,
}: {
  kind: FmtKind;
  ids: string[];
  item: any;
  tail?: ReactNode;
}) {
  const D = useAppStore((s) => s.D);
  const lang = useAppStore((s) => s.lang);
  const setEach = (fn: (o: any) => void) => useAppStore.getState().fmtApply(kind, ids, (o) => fn(o));
  const first = item;
  const curF = first.f || D.fs;
  return (
    <>
      <label>
        {T(lang, 'font')}{' '}
        <select id="ff" value={first.ff || 'system-ui'} onChange={(e) => setEach((o) => (o.ff = e.target.value))}>
          {FONTS.map((v) => (
            <option key={v} value={v}>
              {v}
            </option>
          ))}
        </select>
      </label>
      <div className="row">
        <button
          id="fm"
          type="button"
          onClick={() => {
            const nf = Math.max(8, (first.f || D.fs) - 1);
            setEach((o) => (o.f = nf));
          }}
        >
          A−
        </button>
        <b>{curF}</b>
        <button
          id="fp"
          type="button"
          onClick={() => {
            const nf = Math.min(40, (first.f || D.fs) + 1);
            setEach((o) => (o.f = nf));
          }}
        >
          A+
        </button>
        <button
          id="fb"
          type="button"
          className={first.b ? 'on' : ''}
          onClick={() => {
            const nv = first.b ? undefined : true;
            setEach((o) => (o.b = nv));
          }}
        >
          <b>B</b>
        </button>
        <button
          id="fn"
          type="button"
          className={first.b === false ? 'on' : ''}
          onClick={() => {
            const nv = first.b === false ? undefined : false;
            setEach((o) => (o.b = nv));
          }}
        >
          {T(lang, 'normal')}
        </button>
        <button
          id="fi"
          type="button"
          className={first.i ? 'on' : ''}
          onClick={() => {
            const nv = !first.i;
            setEach((o) => (o.i = nv));
          }}
        >
          <i>I</i>
        </button>
        <button
          id="fu"
          type="button"
          className={first.u ? 'on' : ''}
          onClick={() => {
            const nv = !first.u;
            setEach((o) => (o.u = nv));
          }}
        >
          <u>U</u>
        </button>
        {tail}
      </div>
    </>
  );
}

function AttrEditModal({ node, index, onClose }: { node: McdNode; index: number; onClose: () => void }) {
  const lang = useAppStore((s) => s.lang);
  const attr = node.a[index] ?? '';
  const initialPk = isPk(node, attr, index);
  const [wantPk, setWantPk] = useState(initialPk);
  const [val, setVal] = useState(attr);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);
  const L2 = (fr: string, ar: string) => (lang === 'ar' ? ar : lang === 'en' ? EN2[fr] ?? fr : fr);

  const apply = () => {
    const v = val.trim();
    if (!v) {
      onClose();
      return;
    }
    useAppStore.getState().apply((D) => {
      const n = D.n.find((o) => o.id === node.id);
      if (!n) return;
      const old = n.a[index];
      if (old === undefined) return;
      if (v !== old) {
        n.a[index] = v;
        if (n.pk) n.pk = n.pk.map((x) => (x === old ? v : x));
      }
      if (n.type === 'e') {
        n.pk = (n.pk || []).filter((x) => x !== n.a[index] && x !== old);
        if (wantPk) n.pk.push(n.a[index]!);
        reorderPk(n);
      }
    });
    onClose();
  };
  const del = () => {
    useAppStore.getState().apply((D) => {
      const n = D.n.find((o) => o.id === node.id);
      if (!n) return;
      const rem = n.a[index];
      n.a.splice(index, 1);
      if (n.pk) n.pk = n.pk.filter((x) => x !== rem);
    });
    onClose();
  };
  return createPortal(
    <div
      id="pop"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 80,
        background: 'rgba(0,0,0,.35)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        style={{
          background: 'var(--panel)',
          color: 'var(--txt)',
          border: '1px solid var(--line)',
          borderRadius: 18,
          boxShadow: 'var(--shadow)',
          padding: 22,
          width: 'min(92vw,340px)',
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
        }}
      >
        <b style={{ fontSize: 16 }}>{L2("Modifier l'attribut", 'تعديل الخاصية')}</b>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, color: 'var(--dim)' }}>
          {L2('Nom', 'الاسم')}
          <input
            ref={inputRef}
            id="apQ"
            dir="ltr"
            value={val}
            onChange={(e) => setVal(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                apply();
              } else if (e.key === 'Escape') onClose();
            }}
            style={{ width: '100%', borderRadius: 10, padding: '10px 12px', fontSize: 14 }}
          />
        </label>
        {node.type === 'e' ? (
          <button
            type="button"
            id="apPk"
            className={wantPk ? 'on main' : ''}
            style={{ width: '100%', justifyContent: 'center' }}
            onClick={() => {
              if (index === 0 && initialPk) return;
              setWantPk(!wantPk);
            }}
          >
            {wantPk
              ? L2('✓ Clé primaire', '✓ مفتاح أساسي')
              : L2('Définir comme clé primaire', 'تعيين كمفتاح أساسي')}
          </button>
        ) : null}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          <button type="button" id="apDel" className="danger" onClick={del}>
            {T(lang, 'delAttr')}
          </button>
          <button type="button" id="apCancel" onClick={onClose}>
            {T(lang, 'cancel')}
          </button>
          <button type="button" id="apOk" className="main" onClick={apply}>
            {T(lang, 'ok')}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

const EN2: Record<string, string> = {
  "Modifier l'attribut": "Edit attribute",
  Nom: 'Name',
  '✓ Clé primaire': '✓ Primary key',
  'Définir comme clé primaire': 'Set as primary key',
};

function NodePanel({ node }: { node: McdNode }) {
  const D = useAppStore((s) => s.D);
  const lang = useAppStore((s) => s.lang);
  const [editIdx, setEditIdx] = useState<number | null>(null);
  const e = node.type === 'e';
  const nameProps = useLive((v) => useAppStore.getState().setNodeNameLive(node.id, v));
  const used = new Set(D.n.flatMap((x) => x.a || []));
  const free = (D.dic || []).filter((r) => r.c && !used.has(r.c));
  const L2 = (fr: string, ar: string) => (lang === 'ar' ? ar : lang === 'en' ? EN2[fr] ?? fr : fr);
  const ids = [node.id];
  return (
    <>
      <div className="grp">
        <b>{e ? T(lang, 'ent') : T(lang, 'assoc')}</b>
        <input id="nm" dir="ltr" value={node.name} {...nameProps} />
      </div>
      <div className="grp">
        <b>{L2('Attributs', 'الخصائص')}</b>
        <select
          id="atList"
          style={{ minWidth: 130, maxWidth: 180 }}
          value=""
          onChange={(ev) => {
            const v = ev.target.value;
            if (v === '' || Number.isNaN(+v)) return;
            setEditIdx(+v);
          }}
        >
          <option value="">
            {node.a.length ? T(lang, 'pickPh') : L2('(aucun)', '(لا يوجد)')}
          </option>
          {node.a.map((a, i) => (
            <option key={i} value={i}>
              {isPk(node, a, i) ? '🔑 ' : ''}
              {a}
            </option>
          ))}
        </select>
        <select
          id="dadd"
          style={{ minWidth: 140, maxWidth: 200 }}
          value=""
          onChange={(ev) => {
            const v = ev.target.value;
            if (!v) return;
            useAppStore.getState().apply((DD) => {
              const nn = DD.n.find((o) => o.id === node.id);
              if (nn) nn.a.push(v);
            });
          }}
        >
          <option value="">+ {L2('Du dictionnaire', 'من القاموس')}</option>
          {free.map((r) => (
            <option key={r.c} value={r.c}>
              {r.c}
              {r.l ? ' — ' + r.l : ''}
            </option>
          ))}
        </select>
      </div>
      <div className="grp">
        <label>
          {T(lang, 'linesPerCol')}{' '}
          <CommitInput
            id="rw"
            type="number"
            min={1}
            max={100}
            value={node.r || 14}
            onCommit={(v) => {
              const nv = Math.max(1, parseInt(v, 10) || 14);
              useAppStore.getState().apply((DD) => {
                const nn = DD.n.find((o) => o.id === node.id);
                if (nn) nn.r = nv;
              });
              return String(nv);
            }}
          />
        </label>
      </div>
      <div className="grp">
        <FmtControls
          kind="node"
          ids={ids}
          item={node}
          tail={
            <>
              <button id="delSel" type="button" className="danger" onClick={() => useAppStore.getState().deleteSel()}>
                {T(lang, 'del')}
              </button>
              <button
                id="all"
                type="button"
                onClick={() =>
                  useAppStore.getState().apply((DD) => {
                    const src = DD.n.find((o) => o.id === node.id);
                    if (!src) return;
                    const ks = ['ff', 'f', 'b', 'i', 'u', 'col', 'bg'];
                    if (e) ks.push('hd', 'hc');
                    DD.n
                      .filter((x) => x.type === src.type)
                      .forEach((x) => ks.forEach((k) => ((x as any)[k] = (src as any)[k])));
                  })
                }
              >
                {e ? T(lang, 'applyAllEnt') : T(lang, 'applyAllAssoc')}
              </button>
            </>
          }
        />
      </div>
      {e ? (
        <div className="grp">
          <b>{T(lang, 'entHead')}</b>
          <ColorField
            id="hd"
            label={T(lang, 'fill')}
            value={node.hd || '#dbe8f7'}
            onChange={(v) => useAppStore.getState().fmtApply('node', ids, (o) => (o.hd = v))}
          />
          <ColorField
            id="hc"
            label={T(lang, 'textCol')}
            value={node.hc || node.col || '#17263c'}
            onChange={(v) => useAppStore.getState().fmtApply('node', ids, (o) => (o.hc = v))}
          />
        </div>
      ) : null}
      <div className="grp">
        <b>{T(lang, 'attrs')}</b>
        <ColorField
          id="bg"
          label={T(lang, 'fill')}
          value={node.bg || (e ? '#ffffff' : '#fdf0c8')}
          onChange={(v) => useAppStore.getState().fmtApply('node', ids, (o) => (o.bg = v))}
        />
        <ColorField
          id="col"
          label={T(lang, 'textCol')}
          value={node.col || '#17263c'}
          onChange={(v) => useAppStore.getState().fmtApply('node', ids, (o) => (o.col = v))}
        />
      </div>
      {editIdx !== null && node.a[editIdx] !== undefined && (
        <AttrEditModal node={node} index={editIdx} onClose={() => setEditIdx(null)} />
      )}
    </>
  );
}

function CardPanel({ link }: { link: McdLink }) {
  const D = useAppStore((s) => s.D);
  const lang = useAppStore((s) => s.lang);
  const as = nodeById(D, link.as);
  const en = nodeById(D, link.en);
  const ids = [link.id];
  const nameProps = useLive((v) => useAppStore.getState().setLinkCard(link.id, v));
  void nameProps;
  if (!as || !en) return null;
  return (
    <>
      <div className="grp">
        <b>Cardinalité</b>
        <div className="hint" dir="ltr">
          {en.name} — {as.name}
        </div>
        <CommitInput
          id="cv"
          dir="ltr"
          placeholder="0,1"
          value={link.c}
          onCommit={(v) => {
            const nv = String(v || '').trim() || link.c;
            if (nv !== link.c) {
              useAppStore.getState().apply((DD) => {
                const l = DD.l.find((o) => o.id === link.id);
                if (l) l.c = nv;
              });
            }
            return nv;
          }}
        />
        {CARDS.map((c, i) => (
          <button
            key={c}
            id={'c' + i}
            type="button"
            className={link.c === c ? 'on' : ''}
            onClick={() =>
              useAppStore.getState().apply((DD) => {
                const l = DD.l.find((o) => o.id === link.id);
                if (l) l.c = c;
              })
            }
          >
            {c}
          </button>
        ))}
      </div>
      <div className="grp">
        <FmtControls
          kind="link"
          ids={ids}
          item={link}
          tail={
            <>
              <button
                id="pos"
                type="button"
                onClick={() =>
                  useAppStore.getState().apply((DD) => {
                    const l = DD.l.find((o) => o.id === link.id);
                    if (l) delete l.p;
                  })
                }
              >
                {T(lang, 'autoPos')}
              </button>
              <button id="delSel" type="button" className="danger" onClick={() => useAppStore.getState().deleteSel()}>
                {T(lang, 'delLink')}
              </button>
              <button
                id="all"
                type="button"
                onClick={() =>
                  useAppStore.getState().apply((DD) => {
                    const src = DD.l.find((o) => o.id === link.id);
                    if (!src) return;
                    const ks = ['ff', 'f', 'b', 'i', 'u', 'col', 'bg'];
                    DD.l.forEach((x) => ks.forEach((k) => ((x as any)[k] = (src as any)[k])));
                  })
                }
              >
                {T(lang, 'applyAllCards')}
              </button>
            </>
          }
        />
        <ColorField
          id="col"
          label={T(lang, 'textCol')}
          value={link.col || '#c0182b'}
          onChange={(v) => useAppStore.getState().fmtApply('link', ids, (o) => (o.col = v))}
        />
        <ColorField
          id="bg"
          label={T(lang, 'fill')}
          value={link.bg || '#ffffff'}
          onChange={(v) => useAppStore.getState().fmtApply('link', ids, (o) => (o.bg = v))}
        />
      </div>
    </>
  );
}

function MultiPanelMCD({ nodes }: { nodes: McdNode[] }) {
  const lang = useAppStore((s) => s.lang);
  const hasE = nodes.some((x) => x.type === 'e');
  const first = nodes[0]!;
  const ids = nodes.map((n) => n.id);
  return (
    <>
      <div className="grp">
        <b>{T(lang, 'multiSel')}</b>
        <div className="hint">{T(lang, 'multiMCD', nodes.length)}</div>
      </div>
      <div className="grp">
        <FmtControls
          kind="node"
          ids={ids}
          item={first}
          tail={
            <button id="delSel" type="button" className="danger" onClick={() => useAppStore.getState().deleteSel()}>
              {T(lang, 'delSel')}
            </button>
          }
        />
      </div>
      {hasE ? (
        <div className="grp">
          <b>{T(lang, 'entHead')}</b>
          <ColorField
            id="hd"
            label={T(lang, 'fill')}
            value={first.hd || '#dbe8f7'}
            onChange={(v) => useAppStore.getState().fmtApply('node', ids, (o) => (o.hd = v))}
          />
          <ColorField
            id="hc"
            label={T(lang, 'textCol')}
            value={first.hc || '#17263c'}
            onChange={(v) => useAppStore.getState().fmtApply('node', ids, (o) => (o.hc = v))}
          />
        </div>
      ) : null}
      <div className="grp">
        <ColorField
          id="bg"
          label={T(lang, 'fill')}
          value={first.bg || (first.type === 'e' ? '#ffffff' : '#fdf0c8')}
          onChange={(v) => useAppStore.getState().fmtApply('node', ids, (o) => (o.bg = v))}
        />
        <ColorField
          id="col"
          label={T(lang, 'textCol')}
          value={first.col || '#17263c'}
          onChange={(v) => useAppStore.getState().fmtApply('node', ids, (o) => (o.col = v))}
        />
      </div>
    </>
  );
}

function PickUI({ items, mark, onPick }: { items: { id: string; name: string }[]; mark: (x: any) => string; onPick: (x: any) => void }) {
  const lang = useAppStore((s) => s.lang);
  const D = useAppStore((s) => s.D);
  const cur = useAppStore((s) => s.cur);
  const [q, setQ] = useState('');
  const v = q.trim().toLowerCase();
  const filtered = items.filter((x) => !v || String(x.name).toLowerCase().includes(v));
  return (
    <div className="grp">
      <label>
        {T(lang, tabKeyOf(D, cur, lang) === 'mld' ? 'tables' : 'elements')}{' '}
        <select
          id="pick"
          value=""
          onChange={(e) => {
            const it = items.find((x) => x.id === e.target.value);
            if (it) onPick(it);
          }}
        >
          <option value="">{T(lang, 'pickPh')}</option>
          {filtered.map((x) => (
            <option key={x.id} value={x.id}>
              {mark(x)} {x.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        {T(lang, 'find')}{' '}
        <input
          id="pickQ"
          placeholder={T(lang, 'typePh')}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && filtered.length > 0) onPick(filtered[0]);
          }}
        />
      </label>
    </div>
  );
}

function McdPanel() {
  const D = useAppStore((s) => s.D);
  const lang = useAppStore((s) => s.lang);
  const multi = useAppStore((s) => s.multi);
  const sel = useAppStore((s) => s.sel);
  void lang;
  if (multi.length > 1) {
    const nodes = multi.map((id) => nodeById(D, id)).filter(Boolean) as McdNode[];
    if (nodes.length > 0) return <MultiPanelMCD nodes={nodes} />;
  }
  if (sel?.kind === 'node') {
    const n = nodeById(D, sel.id);
    if (n) return <NodePanel key={n.id} node={n} />;
  }
  if (sel?.kind === 'link') {
    const l = D.l.find((x) => x.id === sel.id);
    if (l) return <CardPanel key={l.id} link={l} />;
  }
  if (!D.n.length) return null;
  return (
    <PickUI
      items={D.n}
      mark={(n) => (n.type === 'e' ? '▭' : '⬭')}
      onPick={(n) => {
        useAppStore.setState({ multi: [n.id], sel: { kind: 'node', id: n.id }, selRoute: null });
      }}
    />
  );
}

function TablePanel({ t }: { t: MldTable }) {
  const D = useAppStore((s) => s.D);
  const lang = useAppStore((s) => s.lang);
  const fs = D.fs || 12;
  const ids = [t.id];
  const textProps = useLive((v) => useAppStore.getState().updateTableText(t.id, v));
  return (
    <>
      <div className="grp">
        <b>{T(lang, 'table')}</b>
        <CommitInput
          id="nm"
          dir="ltr"
          value={t.name}
          onCommit={(v) => {
            const old = t.name;
            const nv = ident(v) || old;
            if (nv === old) return old;
            useAppStore.getState().renameTable(t.id, nv);
            return nv;
          }}
        />
        <label>
          {T(lang, 'attrs')}
          <textarea id="at" placeholder={T(lang, 'colPh')} value={t.text} {...textProps} />
        </label>
      </div>
      <div className="grp">
        <b>{T(lang, 'size')}</b>
        <div className="row">
          <label>
            {T(lang, 'width')}{' '}
            <CommitInput
              id="tW"
              type="number"
              min={60}
              step={5}
              value={Math.round(geom(t, false, fs).w)}
              onCommit={(v) => {
                const nv = Math.max(geom(t, true, fs).w, Math.round(parseFloat(v) || 0));
                useAppStore.getState().updateTableField(t.id, 'W', nv);
                return String(nv);
              }}
            />
          </label>
          <label>
            {T(lang, 'height')}{' '}
            <CommitInput
              id="tH"
              type="number"
              min={40}
              step={5}
              value={Math.round(geom(t, false, fs).h)}
              onCommit={(v) => {
                const nv = Math.max(geom(t, true, fs).h, Math.round(parseFloat(v) || 0));
                useAppStore.getState().updateTableField(t.id, 'H', nv);
                return String(nv);
              }}
            />
          </label>
        </div>
        <div className="row">
          <button
            id="tcompact"
            type="button"
            className={t.cp ? 'on' : ''}
            onClick={() =>
              useAppStore.getState().apply((DD) => {
                const tt = DD.mld?.t.find((o) => o.id === t.id);
                if (!tt) return;
                tt.cp = !tt.cp;
                delete tt.H;
              })
            }
          >
            {T(lang, 'compact')}
          </button>
          <button
            id="treset"
            type="button"
            onClick={() =>
              useAppStore.getState().apply((DD) => {
                const tt = DD.mld?.t.find((o) => o.id === t.id);
                if (!tt) return;
                delete tt.W;
                delete tt.H;
                delete tt.cp;
              })
            }
          >
            {T(lang, 'origSize')}
          </button>
        </div>
        <button
          id="tWall"
          type="button"
          onClick={() =>
            useAppStore.getState().apply((DD) => {
              const tt = DD.mld?.t.find((o) => o.id === t.id);
              if (!tt || !DD.mld) return;
              const W = Math.round(geom(tt, false, DD.fs || 12).w);
              DD.mld.t.forEach((x) => {
                x.W = W;
                x.mw = W;
              });
            })
          }
        >
          {T(lang, 'uniformW')}
        </button>
      </div>
      <div className="grp">
        <label>
          {T(lang, 'splitAfter')}{' '}
          <CommitInput
            id="rw"
            type="number"
            min={2}
            max={100}
            value={t.r || 18}
            onCommit={(v) => {
              const nv = Math.max(2, parseInt(v, 10) || 18);
              useAppStore.getState().updateTableField(t.id, 'r', nv);
              return String(nv);
            }}
          />{' '}
          {T(lang, 'lines')}
        </label>
      </div>
      <div className="grp">
        <FmtControls
          kind="table"
          ids={ids}
          item={t}
          tail={
            <button id="delSel" type="button" className="danger" onClick={() => useAppStore.getState().deleteSel()}>
              {T(lang, 'delTable')}
            </button>
          }
        />
      </div>
    </>
  );
}

function MultiPanelMLD({ tables }: { tables: MldTable[] }) {
  const lang = useAppStore((s) => s.lang);
  const first = tables[0]!;
  const ids = tables.map((t) => t.id);
  return (
    <>
      <div className="grp">
        <b>{T(lang, 'multiSel')}</b>
        <div className="hint">{T(lang, 'multiMLD', tables.length)}</div>
        <button
          id="tcompact"
          type="button"
          className={first.cp ? 'on' : ''}
          onClick={() =>
            useAppStore.getState().apply((DD) => {
              const cur = DD.mld?.t.find((o) => o.id === first.id);
              const nv = !cur?.cp;
              ids.forEach((id) => {
                const tt = DD.mld?.t.find((o) => o.id === id);
                if (tt) {
                  tt.cp = nv;
                  delete tt.H;
                }
              });
            })
          }
        >
          {T(lang, 'compactAll')}
        </button>
      </div>
      <div className="grp">
        <FmtControls
          kind="table"
          ids={ids}
          item={first}
          tail={
            <button id="delSel" type="button" className="danger" onClick={() => useAppStore.getState().deleteSel()}>
              {T(lang, 'delSel')}
            </button>
          }
        />
      </div>
    </>
  );
}

function RoutePanel({ L }: { L: MldLink }) {
  const D = useAppStore((s) => s.D);
  const lang = useAppStore((s) => s.lang);
  const ov = D.mld?.routes?.[L.key] || {};
  const sw = ov.sw || (ov.thick ? 3.1 : 1.8);
  const key = L.key;
  const ensure = (DD: any): RouteOverride => {
    if (!DD.mld.routes) DD.mld.routes = {};
    return DD.mld.routes[key] || (DD.mld.routes[key] = {});
  };
  return (
    <div className="grp">
      <b>{T(lang, 'fkTitle')}</b>
      <div className="hint" dir="ltr">
        {L.from.name}.{L.row.n} → {L.to.name}
      </div>
      <button
        id="sideA"
        type="button"
        onClick={() =>
          useAppStore.getState().apply((DD) => {
            if (DD.mld?.routes) delete DD.mld.routes[key];
          })
        }
      >
        {T(lang, 'autoPos')}
      </button>
      <ColorField
        id="rCol"
        label={T(lang, 'arrowCol')}
        value={ov.col || L.color || '#0066cc'}
        onChange={(v) =>
          useAppStore.getState().apply((DD) => {
            const r = ensure(DD);
            r.col = v;
          })
        }
      />
      <button
        id="rRnd"
        type="button"
        onClick={() =>
          useAppStore.getState().apply((DD) => {
            const r = ensure(DD);
            r.col = '#' + Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, '0');
          })
        }
      >
        {T(lang, 'randCol')}
      </button>
      <button
        id="rAuto"
        type="button"
        onClick={() =>
          useAppStore.getState().apply((DD) => {
            const r = ensure(DD);
            delete r.col;
          })
        }
      >
        {T(lang, 'autoCol')}
      </button>
      <button
        id="swM"
        type="button"
        onClick={() =>
          useAppStore.getState().apply((DD) => {
            const r = ensure(DD);
            r.sw = Math.max(0.8, (r.sw || sw) - 0.4);
            delete r.thick;
          })
        }
      >
        −
      </button>
      <b id="swV">{(+sw).toFixed(1)}</b>
      <button
        id="swP"
        type="button"
        onClick={() =>
          useAppStore.getState().apply((DD) => {
            const r = ensure(DD);
            r.sw = Math.min(6, (r.sw || sw) + 0.4);
            delete r.thick;
          })
        }
      >
        +
      </button>
      <span style={{ fontSize: 11, color: 'var(--dim)', whiteSpace: 'nowrap' }}>{T(lang, 'thickness')}</span>
    </div>
  );
}

function MldPanel() {
  const D = useAppStore((s) => s.D);
  const selRoute = useAppStore((s) => s.selRoute);
  const multi = useAppStore((s) => s.multi);
  const sel = useAppStore((s) => s.sel);
  const mld = D.mld;
  const links = mld ? buildMLDLinks(mld.t, mld.routes || {}, D.fs || 12) : [];
  const L = selRoute ? links.find((x) => x.key === selRoute) : undefined;
  useEffect(() => {
    if (selRoute && !L) useAppStore.setState({ selRoute: null });
  }, [selRoute, L]);
  if (L) return <RoutePanel key={L.key} L={L} />;
  if (multi.length > 1) {
    const tables = multi.map((id) => mld?.t.find((t) => t.id === id)).filter(Boolean) as MldTable[];
    if (tables.length > 1) return <MultiPanelMLD tables={tables} />;
  }
  if (sel?.kind === 'table') {
    const t = mld?.t.find((x) => x.id === sel.id);
    if (t) return <TablePanel key={t.id} t={t} />;
  }
  const list = mld?.t || [];
  if (!list.length) return null;
  return (
    <PickUI
      items={list}
      mark={() => '▦'}
      onPick={(t) => {
        useAppStore.setState({ multi: [t.id], sel: { kind: 'table', id: t.id }, selRoute: null });
      }}
    />
  );
}

export function SideScrollArrows() {
  const [desktop, setDesktop] = useState(false);
  const [state, setState] = useState({ overflow: false, left: false, right: false });
  const updateRef = useRef<() => void>(() => {});
  useEffect(() => {
    const mq = window.matchMedia('(hover: hover) and (pointer: fine)');
    const update = () => setDesktop(mq.matches && (navigator.maxTouchPoints || 0) === 0);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);
  useEffect(() => {
    if (!desktop) return;
    const el = document.getElementById('side');
    if (!el) return;
    const update = () => {
      const max = el.scrollWidth - el.clientWidth;
      const overflow = max > 2;
      const rtl = getComputedStyle(el).direction === 'rtl';
      let pos = el.scrollLeft;
      if (rtl) pos = pos > 0 ? max - pos : -pos;
      const canBack = pos > 1;
      const canForward = pos < max - 1;
      setState({
        overflow,
        left: overflow && (rtl ? canForward : canBack),
        right: overflow && (rtl ? canBack : canForward),
      });
    };
    updateRef.current = update;
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    el.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    const mo = new MutationObserver(update);
    mo.observe(el, { childList: true, subtree: true });
    return () => {
      ro.disconnect();
      el.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
      mo.disconnect();
    };
  }, [desktop]);
  if (!desktop || !state.overflow) return null;
  const scroll = (side: 'left' | 'right') => {
    const el = document.getElementById('side');
    if (!el) return;
    const step = 240;
    el.scrollBy({ left: side === 'left' ? -step : step, behavior: 'auto' });
    updateRef.current();
    requestAnimationFrame(() => updateRef.current());
    window.setTimeout(() => updateRef.current(), 0);
  };
  const chevron = (side: 'left' | 'right') => (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={side === 'left' ? 'M14.5 6 8.5 12l6 6' : 'M9.5 6l6 6-6 6'} />
    </svg>
  );
  return (
    <>
      {state.left && (
        <button type="button" className="side-arrow left" aria-label="scroll properties left" onClick={() => scroll('left')}>
          {chevron('left')}
        </button>
      )}
      {state.right && (
        <button type="button" className="side-arrow right" aria-label="scroll properties right" onClick={() => scroll('right')}>
          {chevron('right')}
        </button>
      )}
    </>
  );
}

export function PropertiesBar() {
  const cur = useAppStore((s) => s.cur);
  const D = useAppStore((s) => s.D);
  const lang = useAppStore((s) => s.lang);
  const tab = tabKeyOf(D, cur, lang);

  useEffect(() => {
    const el = document.getElementById('side');
    if (!el) return;
    let dragging = false;
    let startX = 0;
    let scrollStart = 0;
    let moved = false;
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      const target = e.target as HTMLElement | null;
      if (target && target.closest('input,select,textarea,button,label')) return;
      dragging = true;
      moved = false;
      startX = e.clientX;
      scrollStart = el.scrollLeft;
      try { el.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      el.style.cursor = 'grabbing';
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - startX;
      if (Math.abs(dx) > 4) moved = true;
      el.scrollLeft = scrollStart - dx;
    };
    const onUp = (e: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      try { el.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
      el.style.cursor = '';
      if (moved) {
        const suppress = (ev: Event) => { ev.stopPropagation(); ev.preventDefault(); };
        el.addEventListener('click', suppress, { capture: true, once: true });
      }
    };
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onUp);
    return () => {
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onUp);
    };
  }, []);

  if (cur === 'dict' || cur === 'sql') return null;
  let content: ReactNode = null;
  if (tab === 'mld') {
    if (!D.mld) return null;
    content = <MldPanel />;
  } else {
    void check;
    content = <McdPanel />;
  }
  return <>{content}</>;
}
