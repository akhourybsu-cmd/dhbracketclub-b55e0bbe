import type { HomeSection } from './mobileHome';

export const HOME_BLOCKS = ['priority', 'apps', 'score', 'activity', 'focus'] as const;
export type HomeBlock = typeof HOME_BLOCKS[number];

export interface HomeLayout {
  order: HomeBlock[];
  hidden: HomeBlock[];
  compact: boolean;
  pocket: boolean;
  activity: HomeSection;
  /** null keeps the automatic selection as the club's catalog changes. */
  pins: string[] | null;
  focus: string[] | null;
}

export function defaultHomeLayout(): HomeLayout {
  return { order: [...HOME_BLOCKS], hidden: [], compact: false, pocket: true,
    activity: 'latest', pins: null, focus: null };
}

// Account metadata is member-editable. Store UI choices only. Never take
// labels, hrefs, visibility or access decisions from a member's saved layout.
export function readHomeLayout(value: unknown): HomeLayout {
  const layout = defaultHomeLayout();
  if (!value || typeof value !== 'object' || Array.isArray(value)) return layout;
  const raw = value as Record<string, unknown>;
  const blocks = (v: unknown) => Array.isArray(v)
    ? [...new Set(v.filter((id): id is HomeBlock => HOME_BLOCKS.some(block => id === block)))] : [];
  const list = (v: unknown, max: number) => Array.isArray(v)
    ? [...new Set(v.filter((id): id is string => typeof id === 'string' && /^[a-z0-9-]{1,48}$/.test(id)))].slice(0, max)
    : null;
  layout.order = [...new Set([...blocks(raw.order), ...HOME_BLOCKS])];
  layout.hidden = blocks(raw.hidden);
  if (layout.hidden.length === HOME_BLOCKS.length) layout.hidden = [];
  if (raw.activity === 'playing' || raw.activity === 'upcoming') layout.activity = raw.activity;
  layout.compact = raw.compact === true;
  layout.pocket = raw.pocket !== false;
  layout.pins = list(raw.pins, 6);
  layout.focus = list(raw.focus, 4);
  if (!layout.focus?.length) layout.focus = null;
  return layout;
}

export function visibleBlocks(layout: HomeLayout, eligible: HomeBlock[]) {
  const shown = layout.order.filter(id => eligible.includes(id) && !layout.hidden.includes(id));
  // If the only section the member chose disappears, leave a way back in.
  return shown.length ? shown : ['priority' as const];
}

export function shiftItem<T>(list: T[], item: T, direction: -1 | 1): T[] {
  const i = list.indexOf(item);
  const next = i + direction;
  if (i < 0 || next < 0 || next >= list.length) return list;
  const copy = [...list];
  [copy[i], copy[next]] = [copy[next], copy[i]];
  return copy;
}

export function activeFocus(layout: HomeLayout, available: string[]): string[] {
  const selected = layout.focus?.filter(slug => available.includes(slug));
  return selected?.length ? selected : available.slice(0, 4);
}
