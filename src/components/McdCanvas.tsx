import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { ReactFlow, ViewportPortal, useReactFlow, type EdgeTypes, type NodeTypes, type Viewport } from '@xyflow/react';
import { McdNodeView, type McdFlowNode } from './McdNode';
import { McdLinkEdge, type McdEdge } from './McdLinkEdge';
import { ScrollBars } from './ScrollBars';
import { useAppStore } from '../store/useAppStore';
import { px, size } from '../lib/geometry';
import { pageOf } from '../lib/mcdLogic';
import { clampViewport, fitViewport, isPhoneOrTablet } from './canvasUtils';

const nodeTypes: NodeTypes = { mcdNode: McdNodeView };
const edgeTypes: EdgeTypes = { mcd: McdLinkEdge };

export function McdCanvas() {
  const D = useAppStore((s) => s.D);
  const fitTick = useAppStore((s) => s.fitTick);
  const viewTick = useAppStore((s) => s.viewTick);
  const zoom = useAppStore((s) => s.view.k) || 1;
  const lang = useAppStore((s) => s.lang);
  const rf = useReactFlow();
  const wrapRef = useRef<HTMLDivElement>(null);
  const [mq, setMq] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  const initialDone = useRef(false);
  const wasPhone = useRef(isPhoneOrTablet());
  const fitPrev = useRef(fitTick);
  const viewPrev = useRef(viewTick);

  const page = D.page;
  const fs = D.fs || 12;
  const pageSize = useMemo(() => px(page), [page]);

  const nodes = useMemo<McdFlowNode[]>(
    () =>
      D.n.map((n) => {
        const g = size(n, fs);
        return {
          id: n.id,
          type: 'mcdNode',
          position: { x: n.x - g.w / 2, y: n.y - g.h / 2 },
          data: { node: n },
        };
      }),
    [D.n, fs],
  );

  const edges = useMemo<McdEdge[]>(() => {
    const ids = new Set(D.n.map((n) => n.id));
    return D.l
      .filter((l) => ids.has(l.as) && ids.has(l.en))
      .map((l) => ({
        id: l.id,
        source: l.as,
        target: l.en,
        type: 'mcd',
        data: { link: l },
      }));
  }, [D.l, D.n]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const apply = () => {
      if (initialDone.current) return;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      initialDone.current = true;
      const st = useAppStore.getState();
      const pg = pageOf(st.D, 'mcd');
      const phone = isPhoneOrTablet();
      const saved = st.D.views.mcd;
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
    const v = fitViewport(r, pageOf(st.D, 'mcd'));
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
    const pg = pageOf(st.D, 'mcd');
    const saved = st.D.views.mcd || st.view;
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
      const pg = pageOf(st.D, 'mcd');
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
      const pg = pageOf(useAppStore.getState().D, 'mcd');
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
    const pg = pageOf(st.D, 'mcd');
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
        const f = st2.D.fs || 12;
        const hits = st2.D.n.filter((n) => {
          const g = size(n, f);
          return n.x + g.w / 2 >= rct.x1 && n.x - g.w / 2 <= rct.x2 && n.y + g.h / 2 >= rct.y1 && n.y - g.h / 2 <= rct.y2;
        });
        const list = add ? [...new Set([...base, ...hits.map((n) => n.id)])] : hits.map((n) => n.id);
        useAppStore.setState({
          multi: list,
          sel: list.length ? { kind: 'node', id: list[list.length - 1]! } : null,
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
    const pg = pageOf(st.D, 'mcd');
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
