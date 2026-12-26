export type Side = 'l' | 'r';
export type Lang = 'fr' | 'ar' | 'en';
export type Theme = 'light' | 'dark';
export type Tab = 'dict' | 'mcd' | 'mld' | 'sql';

export interface TableRow {
  k: string;
  n: string;
  ref?: string | null;
  extra: string;
}

export interface MldTable {
  id: string;
  name: string;
  text: string;
  join?: boolean;
  x: number;
  y: number;
  f?: number;
  ff?: string;
  b?: boolean;
  i?: boolean;
  u?: boolean;
  col?: string;
  bg?: string;
  hd?: string;
  hc?: string;
  r?: number;
  W?: number;
  H?: number;
  mw?: number;
  cp?: boolean;
  ln?: string;
  fkb?: string;
  kc?: string;
  rf?: string;
}

export interface RouteOverride {
  x?: number;
  side?: Side;
  in?: Side;
  ey?: number;
  col?: string;
  sw?: number;
  thick?: boolean;
  line?: boolean;
  curve?: boolean;
  c?: [number, number];
}

export type Routes = Record<string, RouteOverride>;

/** MCD node (entity or association). */
export interface McdNode {
  id: string;
  type: 'e' | 'a';
  name: string;
  a: string[];
  pk?: string[];
  x: number;
  y: number;
  f?: number;
  ff?: string;
  b?: boolean;
  i?: boolean;
  u?: boolean;
  col?: string;
  bg?: string;
  hd?: string;
  hc?: string;
  r?: number;
  W?: number;
  H?: number;
}

/** MCD link (association -> entity) with cardinality. */
export interface McdLink {
  id: string;
  as: string;
  en: string;
  c: string;
  p?: number;
  f?: number;
  ff?: string;
  b?: boolean;
  i?: boolean;
  u?: boolean;
  col?: string;
  bg?: string;
}

export interface DicRow {
  c: string;
  l: string;
  t: string;
  s: string;
  f: string;
}

export interface MldData {
  t: MldTable[];
  page: string;
  routes: Routes;
}

export interface View {
  x: number;
  y: number;
  k: number;
}

export interface ProjectData {
  name?: string;
  n: McdNode[];
  l: McdLink[];
  page: string;
  fs: number;
  views: Record<string, View>;
  mld: MldData | null;
  dic?: DicRow[];
}

export type Selection = { kind: 'node' | 'link' | 'table'; id: string } | null;

export type AskOption = [value: string, label: string];

export interface AskState {
  q: string;
  opts: AskOption[];
  resolve: (v: string) => void;
}

export interface SavePayload {
  format: 'merisdiagram';
  version: 1;
  name: string;
  page: string;
  fs: number;
  dic: DicRow[];
  n: McdNode[];
  l: McdLink[];
  mld: MldData | null;
  views: Record<string, View>;
}
