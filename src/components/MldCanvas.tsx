import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { ReactFlow, ViewportPortal, useReactFlow, type EdgeTypes, type NodeTypes, type Viewport } from '@xyflow/react';
import { MldTableNode, type TableNode } from './MldTableNode';
import { MldLinkEdge, type MldEdge } from './MldLinkEdge';
import { ScrollBars } from './ScrollBars';
import { useAppStore, tabKeyOf } from '../store/useAppStore';
import { buildMLDLinks, type MldLink } from '../lib/mldLinks';
import { geom, px } from '../lib/geometry';
import { pageOf } from '../lib/mcdLogic';
import { esc } from '../lib/render';
import type { RouteOverride } from '../types';
import { clampViewport, fitViewport, isPhoneOrTablet } from './canvasUtils';

const nodeTypes: NodeTypes = { table: MldTableNode };
const edgeTypes: EdgeTypes = { mld: MldLinkEdge };

export function MldCanvas() {
  const D = useAppStore((s) => s.D);
  const fitTick = useAppStore((s) => s.fitTick);
  const viewTick = useAppStore((s) => s.viewTick);
  const selRoute = useAppStore((s) => s.selRoute);
  const zoom = useAppStore((s) => s.view.k) || 1;
  const lang = useAppStore((s) => s.lang);
  const rf = useReactFlow();
  const wrapRef = useRef<HTMLDivElement>(null);
  const [mq, setMq] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  const initialDone = useRef(false);
  const wasPhone = useRef(isPhoneOrTablet());
  const fitPrev = useRef(fitTick);
  const viewPrev = useRef(viewTick);

  const mld = D.mld!;
  const page = mld.page;
  const fs = D.fs || 12;
  const tables = mld.t;
  const routes = mld.routes || {};
  const pageSize = useMemo(() => px(page), [page]);

  const nodes = useMemo<TableNode[]>(
    () =>
      tables.map((t) => {
        const g = geom(t, false, fs);
        return { id: t.id, type: 'table', position: { x: g.x, y: g.y }, data: { table: t } };
      }),
    [tables, fs],
  );

  const links = useMemo(() => buildMLDLinks(tables, routes, fs), [tables, routes, fs]);
  const selLink = selRoute ? links.find((L) => L.key === selRoute) : undefined;

  const dragRouteHandle = (L: MldLink, mode: 'routeh' | 'routep') => (ev: ReactPointerEvent<SVGCircleElement>) => {
    ev.stopPropagation();
    ev.preventDefault();
    const startKey = L.key;
    const geo = { startX: L.startX, endX: L.endX, sy: L.sy, ty: L.ty, curve: L.curve, gA: L.gA, gB: L.gB };
    let pushed = false;
    const move = (e: PointerEvent) => {
      const p = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY });
      if (!pushed) {
        useAppStore.getState().push();
        pushed = true;
      }
      if (mode === 'routeh') {
        if (geo.curve) {
          const mx = (geo.startX + geo.endX) / 2;
          const my = (geo.sy + geo.ty) / 2;
          useAppStore.getState().updateRouteRaw(startKey, (R: RouteOverride) => {
            R.c = [2 * (p.x - mx), 2 * (p.y - my)];
          });
        } else {
          const gA = geo.gA;
          const side = p.x >= gA.x + gA.w / 2 ? 'r' : 'l';
          const x = side === 'r' ? Math.max(p.x, gA.x + gA.w + 6) : Math.min(p.x, gA.x - 6);
          useAppStore.getState().updateRouteRaw(startKey, (R: RouteOverride) => {
            R.x = x;
            R.side = side;
          });
        }
      } else {
        const gB = geo.gB;
        const ey = Math.min(gB.h - 8, Math.max(8, p.y - gB.y));
        useAppStore.getState().updateRouteRaw(startKey, (R: RouteOverride) => {
          R.ey = ey;
          if (p.x <= gB.x + 2) R.in = 'l';
          else if (p.x >= gB.x + gB.w - 2) R.in = 'r';
        });
      }
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      if (pushed) useAppStore.getState().persistView();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };

  const edges = useMemo<MldEdge[]>(
    () =>
      links.map((L) => ({
        id: L.key,
        source: L.from.id,
        target: L.to.id,
        type: 'mld',
        data: { link: L },
      })),
    [links],
  );

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const apply = () => {
      if (initialDone.current) return;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      initialDone.current = true;
      const st = useAppStore.getState();
      const pg = pageOf(st.D, 'mld');
      const phone = isPhoneOrTablet();
      const saved = st.D.views.mld;
      const v = phone ? fitViewport(r, pg) : (saved ? clampViewport({ x: saved.x, y: saved.y, zoom: saved.k }, r, pg) : fitViewport(r, pg));
      useAppStore.getState().setView({ x: v.x, y: v.y, k: v.zoom });
      // The pan/zoom instance can be missing during the first commit of a newly mounted canvas;
      // retry on the next frames until the viewport is really applied.
      let tries = 0;
      const put = () => {
        Promise.resolve(rf.setViewport(v))
          .then((ok) => {
            const cur = rf.getViewport();
            const off = ok === false || Math.abs(cur.zoom - v.zoom) > 1e-3 || Math.abs(cur.x - v.x) > 0.51 || Math.abs(cur.y - v.y) > 0.51;
            if (off && tries++ < 40) requestAnimationFrame(put);
            else useAppStore.getState().persist();
          })
          .catch(() => {
            if (tries++ < 40) requestAnimationFrame(put);
          });
      };
      put();
    };
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    return () => ro.disconnect();
  }, [rf]);

  const fitNow = () => {
    const el = wrapRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const st = useAppStore.getState();
    const v = fitViewport(r, pageOf(st.D, 'mld'));
    rf.setViewport(v);
    st.setView({ x: v.x, y: v.y, k: v.zoom });
    useAppStore.getState().persist();
  };

  useEffect(() => {
    if (fitTick === fitPrev.current) return;
    fitPrev.current = fitTick;
    fitNow();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitTick]);

  useEffect(() => {
    if (viewTick === viewPrev.current) return;
    viewPrev.current = viewTick;
    const el = wrapRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const st = useAppStore.getState();
    const pg = pageOf(st.D, 'mld');
    const saved = st.D.views.mld || st.view;
    const v = clampViewport({ x: saved.x, y: saved.y, zoom: saved.k }, r, pg);
    rf.setViewport(v);
    st.setView({ x: v.x, y: v.y, k: v.zoom });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewTick]);

  useEffect(() => {
    const onResize = () => {
      const el = wrapRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const st = useAppStore.getState();
      const pg = pageOf(st.D, 'mld');
      const phone = isPhoneOrTablet();
      let v: Viewport;
      if (phone !== wasPhone.current) {
        wasPhone.current = phone;
        v = fitViewport(r, pg);
      } else {
        v = clampViewport(rf.getViewport(), r, pg);
      }
      rf.setViewport(v);
      st.setView({ x: v.x, y: v.y, k: v.zoom });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [rf]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const r = el.getBoundingClientRect();
      const u = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? r.height : 1;
      const dx = e.deltaX * u;
      const dy = e.deltaY * u;
      const vp = rf.getViewport();
      const pg = pageOf(useAppStore.getState().D, 'mld');
      let next: Viewport = { x: vp.x, y: vp.y, zoom: vp.zoom };
      if (e.altKey || e.ctrlKey) {
        const mx = e.clientX - r.left;
        const my = e.clientY - r.top;
        const old = vp.zoom;
        const k = Math.min(3, Math.max(0.2, old * (dy < 0 ? 1.1 : 1 / 1.1)));
        next = { x: mx - ((mx - vp.x) * k) / old, y: my - ((my - vp.y) * k) / old, zoom: k };
      } else if (e.shiftKey || Math.abs(dx) > Math.abs(dy)) {
        next = { ...next, x: vp.x - (dx || dy) };
      } else {
        next = { ...next, y: vp.y - dy };
      }
      const clamped = clampViewport(next, r, pg);
      rf.setViewport(clamped);
      useAppStore.getState().setView({ x: clamped.x, y: clamped.y, k: clamped.zoom });
    };
    el.addEventListener('wheel', onWheel, { passive: false, capture: true });
    return () => el.removeEventListener('wheel', onWheel, { capture: true });
  }, [rf]);

  const onWrapDown = (ev: ReactPointerEvent<HTMLDivElement>) => {
    const target = ev.target as Element | null;
    if (target && target.closest('.react-flow__node, .react-flow__edge, .sb')) return;
    const el = wrapRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const st = useAppStore.getState();
    const pg = pageOf(st.D, 'mld');
    if (st.spaceDown || ev.button === 1 || ev.pointerType === 'touch') {
      ev.preventDefault();
      const start = { x: ev.clientX, y: ev.clientY };
      const orig = rf.getViewport();
      const move = (e: PointerEvent) => {
        const next = clampViewport(
          { x: orig.x + e.clientX - start.x, y: orig.y + e.clientY - start.y, zoom: orig.zoom },
          r,
          pg,
        );
        rf.setViewport(next);
        useAppStore.getState().setView({ x: next.x, y: next.y, k: next.zoom });
      };
      const up = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
        useAppStore.getState().persistView();
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
      return;
    }
    if (ev.button !== 0) return;
    ev.preventDefault();
    const start = rf.screenToFlowPosition({ x: ev.clientX, y: ev.clientY });
    const add = ev.shiftKey;
    const base = st.multi.slice();
    let moved = false;
    const move = (e: PointerEvent) => {
      const p = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY });
      const vp = rf.getViewport();
      if (Math.abs(p.x - start.x) * vp.zoom > 4 || Math.abs(p.y - start.y) * vp.zoom > 4) moved = true;
      if (moved) {
        const x1 = vp.x + Math.min(start.x, p.x) * vp.zoom;
        const y1 = vp.y + Math.min(start.y, p.y) * vp.zoom;
        const x2 = vp.x + Math.max(start.x, p.x) * vp.zoom;
        const y2 = vp.y + Math.max(start.y, p.y) * vp.zoom;
        setMq({ left: x1, top: y1, width: x2 - x1, height: y2 - y1 });
      }
    };
    const up = (e: PointerEvent) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      setMq(null);
      const p = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY });
      const st2 = useAppStore.getState();
      if (moved) {
        const rct = {
          x1: Math.min(start.x, p.x),
          x2: Math.max(start.x, p.x),
          y1: Math.min(start.y, p.y),
          y2: Math.max(start.y, p.y),
        };
        const tbls = st2.D.mld?.t || [];
        const f = st2.D.fs || 12;
        const hits = tbls.filter((t) => {
          const g = geom(t, false, f);
          return g.x + g.w >= rct.x1 && g.x <= rct.x2 && g.y + g.h >= rct.y1 && g.y <= rct.y2;
        });
        const list = add ? [...new Set([...base, ...hits.map((t) => t.id)])] : hits.map((t) => t.id);
        useAppStore.setState({
          multi: list,
          sel: list.length ? { kind: 'table', id: list[list.length - 1]! } : null,
          selRoute: null,
        });
      } else if (!add && !st2.spaceDown) {
        useAppStore.setState({ multi: [], sel: null, selRoute: null });
      }
      useAppStore.getState().persist();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };

  const zoomBy = (factor: number) => {
    const el = wrapRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const st = useAppStore.getState();
    const pg = pageOf(st.D, 'mld');
    const vp = rf.getViewport();
    const old = vp.zoom || 1;
    const k = Math.min(3, Math.max(0.05, old * factor));
    const cx = r.width / 2;
    const cy = r.height / 2;
    const next = { x: cx - ((cx - vp.x) * k) / old, y: cy - ((cy - vp.y) * k) / old, zoom: k };
    const clamped = clampViewport(next, r, pg);
    rf.setViewport(clamped);
    st.setView({ x: clamped.x, y: clamped.y, k: clamped.zoom });
    useAppStore.getState().persistView();
  };

  return (
    <div id="wrap" ref={wrapRef} onPointerDown={onWrapDown}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        panOnDrag={false}
        zoomOnScroll={false}
        panOnScroll={false}
        zoomActivationKeyCode={null}
        panActivationKeyCode={null}
        zoomOnPinch={false}
        zoomOnDoubleClick={false}
        preventScrolling
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        nodesFocusable={false}
        edgesFocusable={false}
        minZoom={0.05}
        maxZoom={3}
        defaultViewport={{ x: 0, y: 0, zoom: 1 }}

      >
        <ViewportPortal>
          <div className="mld-page" style={{ width: pageSize[0], height: pageSize[1] }} />
          {selLink && (
            <div className="route-overlay">
              <svg width={1} height={1}>
                {!selLink.line && (
                  <circle
                    className="routeh"
                    data-rh={esc(selLink.key)}
                    cx={selLink.hx}
                    cy={selLink.hy}
                    r={7 / zoom}
                    style={{
                      fill: selLink.ov?.col || selLink.color,
                      cursor: selLink.curve ? 'move' : 'ew-resize',
                      pointerEvents: 'all',
                    }}
                    onPointerDown={dragRouteHandle(selLink, 'routeh')}
                  />
                )}
                <circle
                  className="routep"
                  data-rp={esc(selLink.key)}
                  cx={selLink.tipX}
                  cy={selLink.tipY}
                  r={7 / zoom}
                  style={{
                    fill: selLink.ov?.col || selLink.color,
                    cursor: 'ns-resize',
                    pointerEvents: 'all',
                  }}
                  onPointerDown={dragRouteHandle(selLink, 'routep')}
                />
              </svg>
            </div>
          )}
        </ViewportPortal>
      </ReactFlow>
      {mq && <div className="mq" style={mq} />}
      <ScrollBars />
      <div className="zoomctl" style={{ position: 'absolute', bottom: 12, ...(lang === 'ar' ? { left: 12 } : { right: 12 }) }}>
        <button type="button" onClick={() => zoomBy(1 / 1.1)} aria-label="zoom out">−</button>
        <span>{Math.round(zoom * 100)}%</span>
        <button type="button" onClick={() => zoomBy(1.1)} aria-label="zoom in">+</button>
      </div>
    </div>
  );
}

export function mldPageKey(): string {
  const s = useAppStore.getState();
  return pageOf(s.D, tabKeyOf(s.D, s.cur, s.lang));
}
