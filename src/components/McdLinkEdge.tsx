import { memo, useMemo, type PointerEvent as ReactPointerEvent } from 'react';
import { useReactFlow, type Edge, type EdgeProps } from '@xyflow/react';
import type { McdLink } from '../types';
import { mcdLinkGeos } from '../lib/render';
import { useAppStore } from '../store/useAppStore';

export type McdEdge = Edge<{ link: McdLink }, 'mcd'>;

export const McdLinkEdge = memo(function McdLinkEdge({ data }: EdgeProps<McdEdge>) {
  const link = data?.link;
  const D = useAppStore((s) => s.D);
  const sel = useAppStore((s) => s.sel);
  const multi = useAppStore((s) => s.multi);
  const { screenToFlowPosition } = useReactFlow();
  const geos = useMemo(() => mcdLinkGeos(D), [D]);
  if (!link) return null;
  const geo = geos.get(link.id);
  if (!geo) return null;
  const on = multi.includes(link.id) || (sel?.kind === 'link' && sel.id === link.id);
  const l = link;
  const cardStyle = {
    fill: l.col || '#000000',
    fontWeight: l.b === false ? 'normal' : 'bold',
    fontStyle: l.i ? 'italic' : 'normal',
    textDecoration: l.u ? 'underline' : 'none',
    textAnchor: 'middle',
    stroke: 'none',
    pointerEvents: 'all',
    cursor: 'move',
  } as const;

  const startCardDrag = (ev: ReactPointerEvent<SVGElement>) => {
    ev.stopPropagation();
    ev.preventDefault();
    const st = useAppStore.getState();
    st.selectLinkMcd(l.id);
    const curve = geo!.curve;
    let pushed = false;
    const move = (e: PointerEvent) => {
      if (!pushed) {
        useAppStore.getState().push();
        pushed = true;
      }
      const p = screenToFlowPosition({ x: e.clientX, y: e.clientY });
      let best = 1e18;
      let bt = 0;
      for (let i = 0; i <= 200; i++) {
        const P = curve(i / 200);
        const d = (P.x - p.x) ** 2 + (P.y - p.y) ** 2;
        if (d < best) {
          best = d;
          bt = i / 200;
        }
      }
      useAppStore.getState().patchLinkP(l.id, bt);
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

  return (
    <g className="mcd-edge">
      <path
        className="ln"
        data-l={l.id}
        d={geo.d}
        style={{ fill: 'none', stroke: on ? '#0066cc' : '#44566f', strokeWidth: on ? 3 : 1.3 }}
      />
      <path
        d={geo.d}
        fill="none"
        stroke="transparent"
        strokeWidth={12}
        className="mcdhit"
        style={{ pointerEvents: 'stroke', cursor: 'pointer' }}
        data-l={l.id}
        onPointerDown={(ev) => {
          ev.stopPropagation();
          ev.preventDefault();
          useAppStore.getState().selectLinkMcd(l.id);
        }}
      />
      <rect
        data-c={l.id}
        x={geo.cx - geo.cw / 2}
        y={geo.cy - geo.cf}
        width={geo.cw}
        height={geo.cf + 6}
        rx={4}
        fill={l.bg || '#ffffff'}
        stroke="#000000"
        strokeWidth={1}
        style={{ pointerEvents: 'all', cursor: 'move' }}
        onPointerDown={startCardDrag}
      />
      <text
        className={'card' + (on ? ' sel' : '')}
        data-c={l.id}
        fontFamily={geo.ff}
        fontSize={geo.cf}
        style={cardStyle}
        x={geo.cx}
        y={geo.cy}
        onPointerDown={startCardDrag}
      >
        {l.c}
      </text>
    </g>
  );
});
