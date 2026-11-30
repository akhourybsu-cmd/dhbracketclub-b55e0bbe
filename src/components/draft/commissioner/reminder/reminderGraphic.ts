import draftEmblem from '@/assets/draft-emblem.webp';
import type { DraftReminderRow, DraftReminderSnapshot } from '@/lib/draft/reminderSnapshot';

const ink = { paper: '#f8f3e9', bronze: '#efbb80', muted: '#c2c4c3', line: '#514a43', ground: '#161b20', panel: '#20262b' };
const family = 'Arial, Helvetica, sans-serif';
const type = {
  brand: `800 27px ${family}`, count: `700 22px ${family}`, headline: `800 63px ${family}`,
  club: `500 28px ${family}`, topic: `700 32px ${family}`, pick: `700 33px ${family}`, meta: `700 22px ${family}`,
};
const margin = 34, gap = 20, columnWidth = 652;
const labels = { classic: 'Classic', live: 'Live', lineup: 'Lineup' };

export function reminderRowText(row: DraftReminderRow) {
  const context = [labels[row.format]];
  if (row.round !== null) context.push(`Round ${row.round}`);
  if (row.pickNumber !== null) context.push(`Pick ${row.pickNumber}`);
  let picker = 'Picker unassigned';
  switch (row.status) {
    case 'on_clock': picker = row.pickerName || 'Picker unassigned'; break;
    case 'paused': picker = row.pickerName ? `Paused · ${row.pickerName} next` : 'Draft paused'; break;
    case 'lobby': picker = 'Waiting to start'; break;
    case 'finishing': picker = 'Picks complete'; break;
  }
  return { context: context.join('  ·  '), picker, onClock: row.status === 'on_clock' && Boolean(row.pickerName) };
}

/** Wrap names and titles without ellipses. A single handle may be wider than a whole column. */
export function wrapReminderText(text: string, width: number, measure: (value: string) => number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.trim().split(/\s+/u)) {
    const next = line ? `${line} ${word}` : word;
    if (measure(next) <= width) { line = next; continue; }
    if (line) { lines.push(line); line = ''; }
    if (measure(word) <= width) { line = word; continue; }
    for (const char of word) {
      if (line && measure(line + char) > width) { lines.push(line); line = ''; }
      line += char;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function layoutReminder(clubName: string, snapshot: DraftReminderSnapshot, measure: (font: string, text: string) => number) {
  const wrap = (str: string, width: number, font: string) => wrapReminderText(str, width, text => measure(font, text));
  const entries = snapshot.rows.map(row => {
    const { context, picker, onClock } = reminderRowText(row);
    const topicLines = wrap(row.topic, columnWidth - 48, type.topic);
    const pickerLines = wrap(picker, columnWidth - 82, type.pick);
    return { id: row.draftId, onClock, context, topicLines, pickerLines, height: 60 + 39 * topicLines.length + 41 * pickerLines.length };
  });
  const total = entries.reduce((sum, row) => sum + row.height + gap, 0);
  // Keep ordinary clubs in one phone-friendly reading column. Large boards flow down, then across.
  const columns = total <= 1800 ? 1 : Math.ceil(Math.sqrt(total / 1350));
  const columnTarget = total / columns;
  const width = margin * 2 + columns * columnWidth + (columns - 1) * gap;
  const clubLines = wrap(clubName, width - 2 * margin, type.club);
  const top = 182 + 36 * clubLines.length;
  let column = 0, offset = 0, bottom = top;
  const rows = entries.map(row => {
    if (offset && column + 1 < columns && offset + row.height / 2 > columnTarget) { column++; offset = 0; }
    const x = margin + column * (columnWidth + gap), y = top + offset;
    bottom = Math.max(bottom, y + row.height);
    offset += row.height + gap;
    return { ...row, x, y };
  });
  return { width, height: bottom + 76, clubLines, rows };
}

function loadEmblem(): Promise<HTMLImageElement | null> {
  return new Promise(resolve => {
    const image = new Image();
    const finish = (value: HTMLImageElement | null) => {
      clearTimeout(timeout);
      image.onload = image.onerror = null;
      resolve(value);
    };
    // The arena wordmark also works alone when the cached crest is unavailable offline.
    const timeout = setTimeout(() => finish(null), 1800);
    image.onload = () => finish(image);
    image.onerror = () => finish(null);
    image.src = draftEmblem;
  });
}

export function reminderTimestamp(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
  }).format(new Date(value));
}

export async function renderReminderPng(clubName: string, snapshot: DraftReminderSnapshot): Promise<Blob> {
  if (!snapshot.rows.length) throw new Error('There are no open drafts to export.');
  const canvas = document.createElement('canvas');
  const g = canvas.getContext('2d');
  if (!g) throw new Error('This browser could not open the image canvas.');
  const emblem = await loadEmblem();
  const layout = layoutReminder(clubName, snapshot, (font, text) => { g.font = font; return g.measureText(text).width; });
  // Safari enforces canvas memory and dimension limits. Fit the complete board before allocating pixels.
  const scale = Math.min(1.5, 4096 / layout.width, 4096 / layout.height, Math.sqrt(12_000_000 / (layout.width * layout.height)));
  canvas.width = Math.max(1, Math.floor(layout.width * scale));
  canvas.height = Math.max(1, Math.floor(layout.height * scale));
  g.scale(canvas.width / layout.width, canvas.height / layout.height);
  g.textBaseline = 'top';
  const box = (x: number, y: number, w: number, h: number, color: string) => {
    g.fillStyle = color; g.fillRect(x, y, w, h);
  };
  const label = (value: string, font: string, color: string, x: number, y: number) => {
    g.font = font; g.fillStyle = color; g.fillText(value, x, y);
  };
  try {
    box(0, 0, layout.width, layout.height, ink.ground);
    box(0, 0, layout.width, 7, ink.bronze);
    if (emblem) g.drawImage(emblem, margin - 5, 19, 66, 66);
    const brandX = emblem ? margin + 71 : margin;
    label('DRAFT', type.brand, ink.paper, brandX, 38);
    const brandWidth = g.measureText('DRAFT ').width;
    label('ARENA', type.brand, ink.bronze, brandX + brandWidth, 38);
    const count = `${snapshot.rows.length} OPEN ${snapshot.rows.length === 1 ? 'DRAFT' : 'DRAFTS'}`;
    g.font = type.count;
    const countWidth = g.measureText(count).width;
    label(count, type.count, ink.bronze, layout.width - margin - countWidth, 41);
    box(margin, 88, layout.width - 2 * margin, 1, ink.line);
    label('On the clock', type.headline, ink.paper, margin, 106);
    layout.clubLines.forEach((line, index) => label(line, type.club, ink.muted, margin + 2, 178 + index * 36));
    for (const row of layout.rows) {
      const { x, y, height } = row;
      box(x, y, columnWidth, height, ink.panel);
      box(x, y, 4, height, row.onClock ? ink.bronze : ink.line);
      label(row.context, type.meta, ink.muted, x + 22, y + 15);
      row.topicLines.forEach((line, i) => label(line, type.topic, ink.paper, x + 22, y + 45 + i * 39));
      const nameY = y + 48 + row.topicLines.length * 39;
      if (row.onClock) {
        g.strokeStyle = ink.bronze; g.lineWidth = 3.5;
        g.beginPath(); g.moveTo(x + 24, nameY + 18); g.lineTo(x + 44, nameY + 18);
        g.moveTo(x + 36, nameY + 10); g.lineTo(x + 44, nameY + 18); g.lineTo(x + 36, nameY + 26); g.stroke();
      }
      row.pickerLines.forEach((line, i) => label(line, type.pick, row.onClock ? ink.bronze : ink.muted, x + (row.onClock ? 56 : 22), nameY + i * 41));
    }
    box(margin, layout.height - 53, layout.width - 2 * margin, 1, ink.line);
    label(`As of ${reminderTimestamp(snapshot.generatedAt)}`, type.meta, ink.muted, margin, layout.height - 37);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => blob?.size ? resolve(blob) : reject(new Error('The PNG could not be created. Try again.')), 'image/png'));
  } finally {
    canvas.width = canvas.height = 1;
  }
}
