import { useEffect, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useReactFlow, type Viewport } from '@xyflow/react';
import { useAppStore, tabKeyOf } from '../store/useAppStore';
import { pageOf } from '../lib/mcdLogic';
import { clampV, px } from '../lib/geometry';
import { clampViewport } from './canvasUtils';

export function ScrollBars() {
  const D = useAppStore((s) => s.D);
  const cur = useAppStore((s) => s.cur);
  const lang = useAppStore((s) => s.lang);
  const view = useAppStore((s) => s.view);
  const rf = useReactFlow();
  const [rect, setRect] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const wrap = document.getElementById('wrap');
    if (!wrap) return;
    const measure = () => {
      const r = wrap.getBoundingClientRect();
      setRect({ width: r.width, height: r.height });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, []);

  const tab = tabKeyOf(D, cur, lang);
  const page = pageOf(D, tab);
  const [PW, PH] = px(page);
  const contentW = PW * view.k;
  const contentH = PH * view.k;
  const showH = rect.width > 0 && contentW > rect.width + 1;
  const showV = rect.height > 0 && contentH > rect.height + 1;

  const thumb = (content: number, viewport: number, track: number) =>
    Math.max(30, Math.round(track * viewport / content));

  const bind = (vert: boolean) => (ev: ReactPointerEvent<HTMLDivElement>) => {
    ev.preventDefault();
    ev.stopPropagation();
    const wrap = document.getElementById('wrap');
    if (!wrap) return;
    const r = wrap.getBoundingClientRect();
    const viewport = vert ? r.height : r.width;
    const content = (vert ? PH : PW) * view.k;
    const max = content - viewport;
    if (max <= 0) return;
    const el = ev.currentTarget;
    const tr = el.getBoundingClientRect();
    const thEl = el.firstElementChild as HTMLElement | null;
    if (!thEl) return;
    const th = thEl.getBoundingClientRect();
    const coord = (e: PointerEvent) => (vert ? e.clientY : e.clientX);
    const tl = vert ? tr.height : tr.width;
    const thl = vert ? th.height : th.width;
    if (tl - thl <= 0) return;
    const c0 = coord(ev.nativeEvent);
    const at = vert ? ev.clientY : ev.clientX;
    const inside = vert
      ? coord(ev.nativeEvent) >= th.top && coord(ev.nativeEvent) <= th.bottom
      : coord(ev.nativeEvent) >= th.left && coord(ev.nativeEvent) <= th.right;

    const setPos = (v: number) => {
      const st = useAppStore.getState();
      const pageNow = pageOf(st.D, tabKeyOf(st.D, st.cur, st.lang));
      const base: Viewport = { x: st.view.x, y: st.view.y, zoom: st.view.k };
      const next = vert ? { ...base, y: v } : { ...base, x: v };
      const clamped = clampViewport(next, r, pageNow);
      rf.setViewport(clamped);
      useAppStore.getState().setView({ x: clamped.x, y: clamped.y, k: clamped.zoom });
    };

    if (!inside) {
      const rel = clampV((at - (vert ? tr.top : tr.left) - thl / 2) / (tl - thl), 0, 1);
      setPos(-rel * max);
    }
    const from = vert ? useAppStore.getState().view.y : useAppStore.getState().view.x;
    const move = (e: PointerEvent) => {
      const d = (coord(e) - c0) * (max / (tl - thl));
      setPos(clampV(from - d, vert ? r.height - content : r.width - content, 0));
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      useAppStore.getState().persistView();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const trackW = rect.width ? rect.width - 32 : 0;
  const trackH = rect.height ? rect.height - 40 : 0;
  const offH = Math.max(0, Math.min(1, -view.x / Math.max(1, contentW - rect.width)));
  const offV = Math.max(0, Math.min(1, -view.y / Math.max(1, contentH - rect.height)));
  const thW = showH ? thumb(contentW, rect.width, trackW) : 0;
  const thH = showV ? thumb(contentH, rect.height, trackH) : 0;

  return (
    <>
      <div
        className="sb h"
        id="sbH"
        hidden={!showH}
        onPointerDown={bind(false)}
      >
        <span style={{ width: thW, left: Math.round(offH * (trackW - thW)) }} />
      </div>
      <div
        className="sb v"
        id="sbV"
        hidden={!showV}
        onPointerDown={bind(true)}
      >
        <span style={{ height: thH, top: Math.round(offV * (trackH - thH)) }} />
      </div>
    </>
  );
}
