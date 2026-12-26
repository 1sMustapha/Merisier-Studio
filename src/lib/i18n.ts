import type { Lang } from '../types';
import { EN, I18N } from './i18nData';

export function T(lang: Lang, k: string, ...args: any[]): any {
  const v = I18N[lang]?.[k] ?? I18N.fr?.[k] ?? k;
  return typeof v === 'function' ? v(...args) : v;
}

/** Translate ad-hoc French/Arabic strings (source helper L). */
export function L(lang: Lang, fr: string, ar: string): string {
  if (lang === 'ar') return ar;
  if (lang === 'en') return EN[fr] ?? fr;
  return fr;
}

/** Three-language helper used by a few dialogs in the source. */
export function L3(lang: Lang, fr: string, ar: string, en: string): string {
  if (lang === 'ar') return ar;
  if (lang === 'en') return en;
  return fr;
}

export const SETTINGS_TX: Record<Lang, string[]> = {
  fr: ['Paramètres', 'Langue', 'Thème', 'Clair', 'Sombre', 'Fermer'],
  ar: ['الإعدادات', 'اللغة', 'المظهر', 'فاتح', 'داكن', 'إغلاق'],
  en: ['Settings', 'Language', 'Theme', 'Light', 'Dark', 'Close'],
};

export type { Lang };
