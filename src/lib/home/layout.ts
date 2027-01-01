import type { HomeSection } from './mobileHome';

export const HOME_BLOCKS = ['priority', 'flamingo', 'apps', 'score', 'activity', 'focus'] as const;
export type HomeBlock = typeof HOME_BLOCKS[number];
export const HOME_PRESETS = ['Classic', 'Launcher', 'Social', 'Scoreboard'] as const;
export type HomePreset = typeof HOME_PRESETS[number];

export interface HomeLayout {
  order: HomeBlock[];
  hidden: HomeBlock[];
  compact: boolean;
  minimal: boolean;
  columns: 'auto' | 'single' | 'split';
  shortcutStyle: 'tiles' | 'rows' | 'list';
  activityLimit: 3 | 5 | 8;
  pocket: boolean;
  activity: HomeSection;
  /** null keeps the automatic selection as the club's catalog changes. */
  pins: string[] | null;
  focus: string[] | null;
}

// Presets control presentation only. A change of layout should never bring
// back sections a member hid or replace their personal app choices.
type Presentation = Pick<HomeLayout, 'order' | 'compact' | 'minimal' | 'columns' | 'shortcutStyle' | 'activityLimit'>;
const presentations: Record<HomePreset, Presentation> = {
  Classic: {
    order: [...HOME_BLOCKS], compact: false, minimal: false,
    columns: 'auto', shortcutStyle: 'tiles', activityLimit: 5,
  },
  Launcher: {
    order: ['apps', 'priority', 'flamingo', 'activity', 'focus', 'score'], compact: false, minimal: true,
    columns: 'split', shortcutStyle: 'rows', activityLimit: 3,
  },
  Social: {
    order: ['activity', 'priority', 'flamingo', 'apps', 'focus', 'score'], compact: true, minimal: false,
    columns: 'single', shortcutStyle: 'tiles', activityLimit: 8,
  },
  Scoreboard: {
    order: ['score', 'priority', 'flamingo', 'apps', 'activity', 'focus'], compact: false, minimal: false,
    columns: 'split', shortcutStyle: 'list', activityLimit: 3,
  },
};

function presentation(preset: HomePreset): Presentation {
  const settings = presentations[preset];
  return { ...settings, order: [...settings.order] };
}

export function defaultHomeLayout(): HomeLayout {
  return { ...presentation('Classic'), hidden: [], pocket: true,
    activity: 'latest', pins: null, focus: null };
}

export function applyHomePreset(layout: HomeLayout, preset: HomePreset): HomeLayout {
  return { ...layout, ...presentation(preset) };
}

export function matchingHomePreset(layout: HomeLayout): HomePreset | null {
  return HOME_PRESETS.find(key => {
    const preset = presentations[key];
    return layout.compact === preset.compact && layout.minimal === preset.minimal
      && layout.columns === preset.columns && layout.shortcutStyle === preset.shortcutStyle
      && layout.activityLimit === preset.activityLimit && layout.order.length === preset.order.length
      && preset.order.every((block, i) => layout.order[i] === block);
  }) ?? null;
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
  const order = blocks(raw.order);
  // Backfill existing personal layouts without rearranging any saved sections.
  if (!order.includes('flamingo') && order.includes('priority')) {
    order.splice(order.indexOf('priority') + 1, 0, 'flamingo');
  }
  layout.order = [...new Set([...order, ...HOME_BLOCKS])];
  layout.hidden = blocks(raw.hidden);
  if (layout.hidden.length === HOME_BLOCKS.length) layout.hidden = [];
  if (raw.activity === 'playing' || raw.activity === 'upcoming') layout.activity = raw.activity;
  layout.minimal = raw.minimal === true;
  layout.compact = !layout.minimal && raw.compact === true;
  if (raw.columns === 'single' || raw.columns === 'split') layout.columns = raw.columns;
  if (raw.shortcutStyle === 'rows' || raw.shortcutStyle === 'list') layout.shortcutStyle = raw.shortcutStyle;
  if (raw.activityLimit === 3 || raw.activityLimit === 8) layout.activityLimit = raw.activityLimit;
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
