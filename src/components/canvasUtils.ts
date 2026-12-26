import type { Viewport } from '@xyflow/react';
import { clampV, px } from '../lib/geometry';

export const isPhone = (): boolean => typeof window !== 'undefined' && window.innerWidth < 600;

export const isTablet = (): boolean => {
  if (typeof window === 'undefined') return false;
  const w = window.innerWidth;
  if (w < 600) return false;
  if (w < 1100) return true;
  return typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches && w < 1400;
};

export const isPhoneOrTablet = (): boolean => isPhone() || isTablet();

/**
 * Keeps the page inside the viewport constraints.
 * Phones/tablets keep the user's zoom untouched (minimum 5%); desktop keeps
 * the historical fit-to-page minimum.
 */
export function clampViewport(vp: Viewport, r: { width: number; height: number }, page: string): Viewport {
  const [PW, PH] = px(page);
  let k = vp.zoom;
  if (isPhoneOrTablet()) {
    if (k < 0.05) k = 0.05;
  } else {
    const minK = Math.min(r.width / PW, r.height / PH) * 0.97;
    if (k < minK) k = minK;
  }
  const pw = PW * k;
  const ph = PH * k;
  const x = pw <= r.width ? (r.width - pw) / 2 : clampV(vp.x, r.width - pw, 0);
  const y = ph <= r.height ? (r.height - ph) / 2 : clampV(vp.y, r.height - ph, 0);
  return { x, y, zoom: k };
}

/**
 * Default view. Phones show the white page at 24% zoom; tablets/iPads at 47%.
 * Desktop fits the page.
 */
export function fitViewport(r: { width: number; height: number }, page: string): Viewport {
  const [PW, PH] = px(page);
  const k = isPhone() ? 0.24 : isTablet() ? 0.47 : Math.min(r.width / PW, r.height / PH) * 0.97 || 1;
  return clampViewport({ x: (r.width - PW * k) / 2, y: (r.height - PH * k) / 2, zoom: k }, r, page);
}
