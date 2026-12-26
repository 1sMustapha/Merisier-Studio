import { memo, type PointerEvent as ReactPointerEvent } from 'react';
import { Handle, Position, useReactFlow, useViewport, type Node, type NodeProps } from '@xyflow/react';
import { autoSize, clampV, px, size } from '../lib/geometry';
import { isPk, pageOf } from '../lib/mcdLogic';
import { cornerPoints } from '../lib/render';
import { useAppStore } from '../store/useAppStore';
import type { McdNode } from '../types';

export type McdFlowNode = Node<{ node: McdNode }, 'mcdNode'>;

export const McdNodeView = memo(function McdNodeView({ data }: NodeProps<McdFlowNode>) {
  const n = data.node;
  const D = useAppStore((s) => s.D);
  const multi = useAppStore((s) => s.multi);
  const sel = useAppStore((s) => s.sel);
  const linking = useAppStore((s) => s.linking);
  const from = useAppStore((s) => s.from);
  const { screenToFlowPosition } = useReactFlow();
  const { zoom } = useViewport();
  const fs = D.fs || 12;
  const sz = size(n, fs);
  const { w, h, f, hh, lh, per, xs } = sz;
  const x = n.x - w / 2;
  const y = n.y - h / 2;
  const as = n.type === 'a';
  const r = as ? 12 : 0;
  const on = multi.includes(n.id) || from === n.id;
  const stStyle = {
    fill: (!as && n.hc ? n.hc : n.col) || '#17263c',
    fontWeight: n.b == null ? 'bold' : n.b ? 'bold' : 'normal',
    fontStyle: n.i ? 'italic' : 'normal',
    textDecoration: n.u ? 'underline' : 'none',
  } as const;

  const startDrag = (ev: ReactPointerEvent<SVGSVGElement>) => {
    ev.stopPropagation();
    ev.preventDefault();
    const st = useAppStore.getState();
    if (st.linking) {
      if (!st.from) {
        useAppStore.setState({ from: n.id, sel: null, multi: [] });
        return;
      }
      const ok = st.linkNodes(st.from, n.id);
      if (ok) useAppStore.setState({ linking: false, from: null });
      return;
    }
    if (ev.shiftKey) {
      st.selectNodeMcd(n.id, true);
      return;
    }
    st.selectNodeMcd(n.id, false);
    const fresh = useAppStore.getState();
    const ids = fresh.multi.length ? fresh.multi : [n.id];
    const orig = ids
      .map((id) => fresh.D.n.find((o) => o.id === id))
      .filter(Boolean)
      .map((o) => ({ id: o!.id, x: o!.x, y: o!.y, w: size(o!, fs).w, h: size(o!, fs).h }));
    if (!orig.length) return;
    const start = screenToFlowPosition({ x: ev.clientX, y: ev.clientY });
    let pushed = false;
    const move = (e: PointerEvent) => {
      const p = screenToFlowPosition({ x: e.clientX, y: e.clientY });
      const [PW, PH] = px(pageOf(useAppStore.getState().D, 'mcd'));
      let dx = p.x - start.x;
      let dy = p.y - start.y;
      let dxMin = -1e9;
      let dxMax = 1e9;
      let dyMin = -1e9;
      let dyMax = 1e9;
      orig.forEach((o) => {
        dxMin = Math.max(dxMin, o.w / 2 - o.x);
        dxMax = Math.min(dxMax, PW - o.w / 2 - o.x);
        dyMin = Math.max(dyMin, o.h / 2 - o.y);
        dyMax = Math.min(dyMax, PH - o.h / 2 - o.y);
      });
      dx = dxMin <= dxMax ? clampV(dx, dxMin, dxMax) : 0;
      dy = dyMin <= dyMax ? clampV(dy, dyMin, dyMax) : 0;
      if (!pushed) {
        if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) return;
        useAppStore.getState().push();
        pushed = true;
      }
      const moves: Record<string, { x: number; y: number }> = {};
      orig.forEach((o) => {
        moves[o.id] = { x: o.x + dx, y: o.y + dy };
      });
      useAppStore.getState().moveMcdNodes(moves);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      document.body.classList.remove('mld-dragging');
      if (pushed) useAppStore.getState().persistView();
    };
    document.body.classList.add('mld-dragging');
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };

  const startResize = (hKey: string) => (ev: ReactPointerEvent<SVGCircleElement>) => {
    ev.stopPropagation();
    ev.preventDefault();
    const box = { l: n.x - w / 2, r: n.x + w / 2, t: n.y - h / 2, b: n.y + h / 2 };
    const min = autoSize(n, fs);
    const start = screenToFlowPosition({ x: ev.clientX, y: ev.clientY });
    let pushed = false;
    const move = (e: PointerEvent) => {
      const p = screenToFlowPosition({ x: e.clientX, y: e.clientY });
      const dx = p.x - start.x;
      const dy = p.y - start.y;
      if (!pushed) {
        if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) return;
        useAppStore.getState().push();
        pushed = true;
      }
      const [PW, PH] = px(pageOf(useAppStore.getState().D, 'mcd'));
      const b = { ...box };
      if (hKey.includes('e')) b.r = Math.min(PW, Math.max(b.l + min.w, b.r + dx));
      if (hKey.includes('w')) b.l = Math.max(0, Math.min(b.r - min.w, b.l + dx));
      if (hKey.includes('s')) b.b = Math.min(PH, Math.max(b.t + min.h, b.b + dy));
      if (hKey.includes('n')) b.t = Math.max(0, Math.min(b.b - min.h, b.t + dy));
      useAppStore.getState().resizeMcdNode(n.id, (b.l + b.r) / 2, (b.t + b.b) / 2, b.r - b.l, b.b - b.t);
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

  const showHandles = multi.length === 1 && sel?.kind === 'node' && sel.id === n.id && !linking;

  return (
    <div className="flow-node" style={{ width: w, height: h }}>
      <Handle type="source" position={Position.Right} isConnectable={false} style={{ opacity: 0, pointerEvents: 'none' }} />
      <Handle type="target" position={Position.Left} isConnectable={false} style={{ opacity: 0, pointerEvents: 'none' }} />
      <svg
        className="mcd-node"
        width={w}
        height={h}
        viewBox={`${x} ${y} ${w} ${h}`}
        onPointerDown={startDrag}
        role="group"
        aria-label={n.name}
        style={{ fontFamily: n.ff || 'system-ui' }}
      >
        <rect
          className={'box' + (as ? ' as' : '')}
          x={x}
          y={y}
          width={w}
          height={h}
          rx={r}
          style={{
            fill: n.bg || (as ? '#fdf0c8' : '#fff'),
            stroke: on ? '#0066cc' : as ? '#4a3b10' : '#1d4e89',
            strokeWidth: on ? 3 : 1.3,
          }}
        />
        {as ? (
          n.a.length ? (
            <path className="ln" d={`M${x} ${y + hh}h${w}`} style={{ stroke: '#44566f', strokeWidth: 1.3, fill: 'none' }} />
          ) : null
        ) : (
          <rect
            className="head"
            x={x}
            y={y}
            width={w}
            height={hh}
            style={{ fill: n.hd || '#dbe8f7', stroke: '#1d4e89', strokeWidth: 1.3 }}
          />
        )}
        <text
          className="t"
          fontSize={f + 1}
          x={n.x}
          y={y + f + 5}
          style={{ ...stStyle, textAnchor: 'middle', fontWeight: n.b == null ? 'bold' : n.b ? 'bold' : 'normal' }}
        >
          {n.name}
        </text>
        {n.a.map((a, i) => {
          const pk = !as && isPk(n, a, i);
          return (
            <text
              key={i}
              className={pk ? 'id' : ''}
              fontSize={f}
              x={x + 10 + (xs[Math.floor(i / per)] || 0)}
              y={y + hh + f + 4 + (i % per) * lh}
              style={{
                fill: n.col || '#17263c',
                fontWeight: n.b == null ? (pk ? 'bold' : 'normal') : n.b ? 'bold' : 'normal',
                fontStyle: n.i ? 'italic' : 'normal',
                textDecoration: (pk || n.u) ? 'underline' : 'none',
              }}
            >
              {a}
            </text>
          );
        })}
        {showHandles &&
          cornerPoints(x, y, w, h).map(([k, hx, hy]) => (
            <circle
              key={k}
              className="rh"
              data-h={k}
              cx={hx}
              cy={hy}
              r={7 / zoom}
              onPointerDown={startResize(k)}
              style={{
                cursor: k === 'nw' || k === 'se' ? 'nwse-resize' : 'nesw-resize',
                fill: '#fff',
                stroke: '#0066cc',
                strokeWidth: 2,
                pointerEvents: 'all',
              }}
            />
          ))}
      </svg>
    </div>
  );
});
