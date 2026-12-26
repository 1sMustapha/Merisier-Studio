import { memo, type PointerEvent as ReactPointerEvent } from 'react';
import { Handle, Position, useReactFlow, useViewport, type Node, type NodeProps } from '@xyflow/react';
import { clampV, geom, px, tableColor } from '../lib/geometry';
import { useAppStore } from '../store/useAppStore';
import type { MldTable } from '../types';
import { cornerPoints } from '../lib/render';
import { pageOf } from '../lib/mcdLogic';

export type TableNode = Node<{ table: MldTable }, 'table'>;

export const MldTableNode = memo(function MldTableNode({ data }: NodeProps<TableNode>) {
  const table = data.table;
  const D = useAppStore((s) => s.D);
  const multi = useAppStore((s) => s.multi);
  const sel = useAppStore((s) => s.sel);
  const linking = useAppStore((s) => s.linking);
  const from = useAppStore((s) => s.from);
  const { screenToFlowPosition } = useReactFlow();
  const { zoom } = useViewport();
  const fs = D.fs || 12;
  const g = geom(table, false, fs);
  const { f, cp, rows, parts, lh, hh, w, h, x, y, pos, colX } = g;
  const on = multi.includes(table.id) || from === table.id;
  const edge = table.ln || '#1d3a66';
  const stroke = on ? '#0066cc' : edge;
  const sw = on ? 2 : 1;
  const rx = table.join ? 10 : 0;
  const fs2 = fs;

  const startDrag = (ev: ReactPointerEvent<SVGSVGElement>) => {
    ev.stopPropagation();
    ev.preventDefault();
    const st = useAppStore.getState();
    if (st.linking) {
      st.mcdLinkTable(table.id);
      return;
    }
    if (ev.shiftKey) {
      st.selectTableMld(table.id, true);
      return;
    }
    st.selectTableMld(table.id, false);
    const fresh = useAppStore.getState();
    const ids = fresh.multi.length ? fresh.multi : [table.id];
    const tables = fresh.D.mld?.t || [];
    const orig = ids
      .map((id) => tables.find((t) => t.id === id))
      .filter(Boolean)
      .map((t) => ({ id: t!.id, x: t!.x, y: t!.y, w: geom(t!, false, fs2).w, h: geom(t!, false, fs2).h }));
    if (!orig.length) return;
    const start = screenToFlowPosition({ x: ev.clientX, y: ev.clientY });
    let pushed = false;
    const move = (e: PointerEvent) => {
      const p = screenToFlowPosition({ x: e.clientX, y: e.clientY });
      const [PW, PH] = px(pageOf(useAppStore.getState().D, 'mld'));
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
      useAppStore.getState().moveMldTables(moves);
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
    const box = { l: table.x - g.w / 2, r: table.x + g.w / 2, t: table.y - g.h / 2, b: table.y + g.h / 2 };
    const min = geom(table, true, fs2);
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
      const [PW, PH] = px(pageOf(useAppStore.getState().D, 'mld'));
      const b = { ...box };
      if (hKey.includes('e')) b.r = Math.min(PW, Math.max(b.l + min.w, b.r + dx));
      if (hKey.includes('w')) b.l = Math.max(0, Math.min(b.r - min.w, b.l + dx));
      if (hKey.includes('s')) b.b = Math.min(PH, Math.max(b.t + min.h, b.b + dy));
      if (hKey.includes('n')) b.t = Math.max(0, Math.min(b.b - min.h, b.t + dy));
      useAppStore.getState().resizeMldTable(table.id, (b.l + b.r) / 2, (b.t + b.b) / 2, b.r - b.l, b.b - b.t);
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

  const showHandles = multi.length === 1 && sel?.kind === 'table' && sel.id === table.id && !linking;

  return (
    <div className="flow-node mld-table-wrap" style={{ width: w, height: h }}>
      <Handle type="source" position={Position.Right} isConnectable={false} style={{ opacity: 0, pointerEvents: 'none' }} />
      <Handle type="target" position={Position.Left} isConnectable={false} style={{ opacity: 0, pointerEvents: 'none' }} />
      <svg
        className="mld-table"
        width={w}
        height={h}
        viewBox={`${x} ${y} ${w} ${h}`}
        onPointerDown={startDrag}
        role="group"
        aria-label={table.name}
        style={{ fontFamily: table.ff || 'system-ui' }}
      >
        <rect
          x={x}
          y={y}
          width={w}
          height={h}
          rx={rx}
          style={{ fill: table.bg || (table.join ? '#fffaf0' : '#fff'), stroke, strokeWidth: sw }}
        />
        <rect
          x={x}
          y={y}
          width={w}
          height={hh}
          rx={rx}
          style={{ fill: table.hd || (table.join ? '#fdf0c8' : '#d6e3f5'), stroke, strokeWidth: sw }}
        />
        <text
          x={table.x}
          y={y + hh / 2 + f / 2}
          fontSize={f + 2}
          style={{ fontWeight: 'bold', textAnchor: 'middle', fill: table.hc || '#0b2e5c' }}
        >
          {table.name}
        </text>
        {parts.map((_, p) =>
          p >= 1 ? (
            <path
              key={p}
              d={`M${colX[p]} ${y + hh}V${y + h}`}
              style={{ stroke: edge, strokeWidth: 1, fill: 'none' }}
            />
          ) : null,
        )}
        {rows.map((r, i) => {
          const P = pos[i];
          if (!P) return null;
          const ry = P.ry;
          const ty = ry + lh / 2 + f * 0.35;
          const fkr = r.k.includes('FK');
          const toR = r.ref ? D.mld?.t.find((o) => o.name === r.ref) : undefined;
          const rc = table.rf || (toR ? tableColor(toR) : '#b3131b');
          return (
            <g key={i}>
              {fkr && (
                <rect
                  x={P.px + 1}
                  y={ry}
                  width={P.cw - 2}
                  height={lh}
                  style={{ fill: table.fkb || '#fdecec', fillOpacity: 0.75 }}
                />
              )}
              <text
                x={P.px + (cp ? 4 : 6)}
                y={ty}
                fontSize={f - 2}
                style={{ fontWeight: 'bold', fill: fkr ? table.kc || '#b3131b' : table.kc || '#0b2e5c' }}
              >
                {r.k}
              </text>
              <text
                x={P.px + (cp ? 38 : 47)}
                y={ty}
                fontSize={f}
                style={{
                  fill: table.col || '#17263c',
                  fontWeight: r.k.includes('PK') || table.b ? 'bold' : 'normal',
                  fontStyle: table.i ? 'italic' : 'normal',
                }}
              >
                {r.n}
              </text>
              {r.ref && (
                <text
                  x={P.px + P.cw - (cp ? 5 : 7)}
                  y={ty}
                  fontSize={f - 2}
                  style={{ textAnchor: 'end', fontWeight: 'bold', fill: rc }}
                >
                  {r.ref}
                </text>
              )}
            </g>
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
