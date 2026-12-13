// Sixteen-pixel woodcut stamps for the keeper's field ledger. The three inks
// inherit the night, brass and paper palette of the button or HUD around them.
const stamps = {
  chest: ['M2 4h1V3h10v1h1v1h1v9H1V5h1z', 'M2 7h12v1H9v2H7V8H2z M4 4h7v1H4z M3 9h1v4H3z M12 9h1v4h-1z'],
  dawn: ['M1 11h14v1H1z M4 10V7h1V6h1V5h4v1h1v1h1v3z M7 1h2v3H7z M2 3h2v2H2z M12 3h2v2h-2z M1 8h2v1H1z M13 8h2v1h-2z M4 13h8v1H4z','M5 9V7h1V6h2v1H7v1H6v1z'],
  bell: ['M3 11h1V7h1V5h2V3h2v2h2v2h1v4h1v2H3z M6 14h4v1H6z', 'M6 7h1v4H6z M7 5h2v1H7z'],
  lantern: ['M5 1h6v1H5z M4 2h1v2h6V2h1v2h1v2H3V4h1z M4 7h8v6h1v2H3v-2h1z', 'M6 7h4v5H6z M6 14h4v1H6z'],
  compass: ['M5 1h6v1h2v2h1v2h1v4h-1v2h-2v2h-2v1H6v-1H4v-2H2v-2H1V6h1V4h2V2h1z', 'M11 4 9 10l-5 3 3-7z'],
  book: ['M1 3h5l2 1 2-1h5v10h-5l-2 1-2-1H1z', 'M3 5h3v1H3z M3 8h3v1H3z M9 5h1v6H9z M11 6h2v1h-2z'],
  board: ['M1 10h4v5H1z M6 6h4v9H6z M11 8h4v7h-4z M8 1l1 1 2 1-2 1-1 1-1-1-2-1 2-1z', 'M2 10h3v1H2z M7 6h3v1H7z M12 8h3v1h-3z'],
  eject: ['M2 9 8 2l6 7v2H2z M2 13h12v2H2z', 'M5 8l3-4 2 3H8L7 8z'],
  play: ['M4 2h2v1h2v2h2v1h2v2h2v1h-2v2h-2v1H8v2H6v1H4z', 'M5 4h1v8H5z'],
  sound: ['M1 6h3l5-4v12l-5-4H1z M11 5h1v1h1v4h-1v1h-1z M13 2h1v2h1v8h-1v2h-1z', 'M3 7h2v2H3z'],
  muted: ['M1 6h3l5-4v12l-5-4H1z M10 5h1l2 2 2-2h1v1l-2 2 2 2v1h-1l-2-2-2 2h-1v-1l2-2-2-2z', 'M3 7h2v2H3z'],
  back: ['M6 3h2v3h5v1h2v6h-2V9H8v3H6L1 8V7z', 'M3 7h4v1H3z'],
  retry: ['M4 3h6v1h2V2h2v6H8V6h2V5H5v1H3v4H1V6h1V4h2z M4 11h2v1h5v-1h2v2h-2v1H5v-1H3v-2z', 'M4 3h4v1H4z'],
  heart: ['M1 5V3h1V2h4v1h1v1h2V3h1V2h4v1h1v2h1v3h-1v2h-2v2h-2v2H9v1H7v-1H5v-2H3v-2H1V8H0V5z', 'M2 4h3v1H3v2H2z'],
  glass: ['M8 0l6 8-6 8-6-8z', 'M8 3v9L4 8z'],
  watch: ['M5 0h6v2h-1v1h2v1h2v2h1v6h-2v2h-2v1H5v-1H3v-2H1V6h1V4h2V3h2V2H5z', 'M7 5h1v3h3v1H7z'],
  spirit: ['M4 3h2V2h5v1h2v3h1v4h1v4h-3l-2-2-2 2-2-2-2 2H1l2-5V5h1z', 'M5 6h2v2H5z M9 6h2v2H9z'],
  wick: ['M7 0h2v3h2v2h1v3l-1 2H8v1h3v4H4v-4h3v-1H5L3 8V6h1V4h2v1h1z', 'M7 5h1v2h1v2H6V7h1z M5 12h2v2H5z'],
  chime: ['M1 3h14v2H1z M3 5h2v4h1v3H1V9h2z M8 5h2v7h1v3H6v-3h2z M13 5h1v3h2v3h-4V8h1z','M2 3h11v1H2z M7 13h3v1H7z'],
  stitch: ['M11 1h4v5h-2v2h-2v2H9v2H7v2H5v1H2v-2h2v-2h2V9h2V7h2V4h1z', 'M12 3h1v2h-1z M7 10h2v1H7z'],
  stone: ['M6 2h4v1h2v2h2v3h1v3h-1v2h-3v1H5v-1H2v-2H1V8h1V6h2V4h2z', 'M6 5h5v1H6z M4 7h5v1H4z M5 10h6v1H5z'],
  lens: ['M4 1h6v1h2v2h1v5h-1v2l4 3-2 2-4-4H4v-1H2V9H1V4h1V2h2z', 'M4 3h4v1H5v1H4v3H3V5h1z M9 4h2L6 10H4z'],
  cord: ['M5 2h5v1h2v2h1v3h-2v2H7V8h3V6h1V5H9V4H6v1H4v5h2v2h5v-1h2v-1h2v2h-2v2h-2v1H6v-1H4v-2H2v-2H1V6h1V4h1V3h2z', 'M4 5h1v5H4z M7 12h4v1H7z'],
  seal: ['M5 1h6v1h2v2h1v5h-2v2h-2l2 5-4-2-3 2 1-5H4v-1H2V6h1V3h2z', 'M6 4h4v1H7v1H6z M8 6h2v2H8z'],
  core: ['M5 1h6v1h2v2h1v2h1v4h-1v2h-2v2h-2v1H6v-1H4v-2H2v-2H1V6h1V4h2V2h1z M6 5v1H5v4h1v1h4v-1h1V6h-1V5z', 'M5 3h5v1H5z M3 5h1v3H3z'],
  mend: ['M5 2h6v3h3v7h-2v2H4v-2H2V5h3z', 'M7 6h2v2h2v2H9v2H7v-2H5V8h2z'],
  halo: ['M4 2h8v1h3v4h-3v1H4V7H1V3h3z M4 4v2h8V4z M7 9h2v2h2v1H9v2H7v-2H5v-1h2z', 'M4 2h7v1H4z'],
};
export function ledgerIcon(key) {
  const aliases = { burst: 'bell', hush: 'muted', sweep: 'lantern' };
  const name = key.replace(/^evolve-/, '');
  const layers = stamps[aliases[name] || name] || stamps.glass;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'bw-glyph');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  for (const [index, shape] of layers.entries()) {
    const path = document.createElementNS(svg.namespaceURI, 'path');
    path.setAttribute('d', shape);
    path.setAttribute('fill', index ? 'var(--bw-glint, #fff0c2)' : 'currentColor');
    path.setAttribute('fill-rule', 'evenodd');
    svg.append(path);
  }
  return svg;
}
