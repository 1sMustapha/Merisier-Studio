import { memo } from 'react';
import type { Edge, EdgeProps } from '@xyflow/react';
import type { MldLink } from '../lib/mldLinks';
import { useAppStore } from '../store/useAppStore';
import { esc } from '../lib/render';

export type MldEdge = Edge<{ link: MldLink }, 'mld'>;

export const MldLinkEdge = memo(function MldLinkEdge({ data }: EdgeProps<MldEdge>) {
  const link = data?.link;
  const key = link?.key;
  const selRoute = useAppStore((s) => s.selRoute);
  const isSel = !!key && selRoute === key;

  if (!link) return null;
  const L = link;
  const ovL = L.ov || {};
  const col = ovL.col || L.color;
  const th = !!ovL.thick;
  const sw = ovL.sw || (th ? 3.1 : 1.8);
  const lw = isSel ? Math.max(sw + 1.2, 3.2) : sw;

  return (
    <g className="mld-edge">
      <path className="mldhalo" d={L.d} style={{ strokeWidth: lw + 4 }} />
      <path className="mldln" d={L.d} style={{ stroke: col, strokeWidth: lw }} />
      <circle cx={L.startX} cy={L.sy} r={isSel ? 5 : 3.8} style={{ fill: col }} />
      <circle cx={L.endX} cy={L.ty} r={isSel ? 5 : 3.8} style={{ fill: col }} />
      <path
        d={L.d}
        fill="none"
        stroke="transparent"
        strokeWidth={14}
        className="mldhit"
        style={{ pointerEvents: 'stroke', cursor: 'pointer' }}
        data-rk={esc(L.key)}
        onPointerDown={(ev) => {
          ev.stopPropagation();
          useAppStore.getState().selectRouteMld(L.key);
        }}
      />
    </g>
  );
});
