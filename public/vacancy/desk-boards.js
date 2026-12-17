// Three pieces of the motel desk. No input lifecycle or rewards live here.
(() => {
  'use strict';

  const svg = (paths, view = '0 0 48 48', cls = '') =>
    '<svg aria-hidden="true" viewBox="' + view + '" class="' + cls + '" stroke-linecap="round" stroke-linejoin="round">' + paths + '</svg>';
  const esc = text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
  const position = i => 'Row ' + (1 + Math.floor(i / 4)) + ', column ' + (1 + i % 4);
  const marker = svg('<path d="M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3Z" fill="#10362f"/>', '0 0 24 24', 'vd-mark');

  function control(i, legal, highlight, label, content, style) {
    const lit = legal && highlight === i;
    return '<button type="button" data-action="desk-play" data-id="' + i + '" class="' + style +
      (lit ? ' vd-hint' : '') + '"' + (legal ? '' : ' disabled') + ' aria-label="' +
      esc(label + (lit ? '. Suggested move' : '')) + '">' + content + (lit ? marker : '') + '</button>';
  }

  // A folded road map. The unbroken road uses the same coordinate space as
  // the grid, so the line reaches the middle of each stop even at text zoom.
  const mapInk = '<g fill="none" stroke="#80603b" stroke-width="1.6" opacity=".33">' +
    '<path d="M-1 79Q50 106 73 63T155 0M-1 50Q42 87 58 48T117 0M-1 31Q20 65 52 24L73 0M267 400Q316 378 311 333T400 297M291 400Q341 384 332 348T400 316M326 400Q357 393 361 359T400 340"/>' +
    '<path stroke="#41442f" stroke-dasharray="5 4" d="M100 0V400M200 0V400M300 0V400M0 100H400M0 200H400M0 300H400"/></g>' +
    '<path d="M-6 280C52 200 116 278 203 171S334 222 410 85" fill="none" stroke="#528b9a" stroke-width="10" opacity=".48"/>';
  const motel = svg('<g stroke="#462e23" stroke-width="2"><path fill="#f6dda3" d="M6 19h36v21H6z"/>' +
    '<path fill="#b35438" d="M3 21 12 8h24l9 13Z"/><path fill="#375751" d="M12 26h9v14h-9zM26 26h10v8H26z"/>' +
    '<path d="M4 40h40M31 26v8M26 30h10" fill="none"/></g><path d="M13 11h21" stroke="#f5985a" stroke-width="2"/>');
  const truck = svg('<ellipse cx="24" cy="39" rx="22" ry="4" fill="#362c2299"/><g stroke="#352c23" stroke-width="2.3">' +
    '<path d="M4 14h20v19H4z" fill="#d79d52"/><path d="M24 10h11l7 12 3 2v9H24z" fill="#cc5329"/>' +
    '<path d="M29 14h5l5 9H29Z" fill="#dbf5db"/><path d="M5 21h17M7 26h14" stroke="#754326"/>' +
    '<circle cx="12" cy="34" r="6" fill="#27332e"/><circle cx="36" cy="34" r="6" fill="#27332e"/></g>' +
    '<path d="M6 16h16m19 11h2" stroke="#ffe5a2" stroke-width="2.5"/><path d="M12 34h.1M36 34h.1" stroke="#ddce97" stroke-width="5"/>', undefined, 'vd-truck');
  const flag = svg('<path d="M9 42h17M15 40V6" stroke="#182f28" stroke-width="4"/><path d="M16 7h25l-7 9 7 9H16Z" fill="#bd4622" stroke="#602916" stroke-width="2"/><path d="M19 10h16" stroke="#ffd281" stroke-width="2"/>');
  const pines = svg('<g stroke="#29483b" stroke-width="2"><path d="M13 26v14m14-18v19" stroke="#714b30" stroke-width="4"/>' +
    '<path fill="#749767" d="M13 12 4 25h4L2 34h22l-6-9h4z"/><path fill="#355e4b" d="M28 4 16 21h5l-9 13h31l-8-13h5Z"/>' +
    '<path d="M24 15l4-6 3 5m-8 10-4 6" stroke="#8fac73" fill="none"/></g>');
  const point = i => (50 + (i % 4) * 100) + ',' + (50 + Math.floor(i / 4) * 100);
  function route(b, state, legal, highlight) {
    const path = state.path, current = path[path.length - 1];
    const total = 16 - b.blocked.length;
    const road = path.length < 2 ? '' :
      '<polyline fill="none" stroke="#7f3920" stroke-width="14" points="' + path.map(point).join(' ') + '"/>' +
      '<polyline fill="none" stroke="#ffd89b" stroke-width="5" stroke-dasharray="6 10" points="' + path.map(point).join(' ') + '"/>';
    const cells = legal.map((open, i) => {
      const visited = path.includes(i);
      const [label, art] = b.blocked.includes(i) ? ['Woods, closed', pines]
        : i === b.start ? [visited && current === i ? 'Motel, start here' : 'Motel, visited', motel]
        : i === b.end ? [state.solved ? 'Delivery complete' : open ? 'Finish at the flag' : 'Flag, visit last', flag]
        : i === current ? ['Truck, current stop', truck]
        : visited ? ['Visited', '<i class="vd-stop vd-crossed"></i>']
        : [open ? 'Go to this stop' : 'Stop', '<i class="vd-stop"></i>'];
      return control(i, open, highlight, position(i) + '. ' + label, art, 'vd-square' + (current === i ? ' vd-here' : ''));
    });
    return {
      instruction: path.length === total-1 ? 'One last stop. Tap the flag.' :
        path.length === 1 ? 'Tap a ring beside the motel. Visit each dot once, then the flag.' :
        'Move up, down or sideways. Visit each dot once. Flag last.',
      progress: state.solved ? 'Route ready' : path.length + ' / ' + total + ' stops',
      content: '<div class="vd-surface vd-map">' + svg(mapInk + road, '0 0 400 400', 'vd-map-ink') + cells.join('') + '</div>'
    };
  }

  // A room number remains readable even when its row or column is taken.
  const key = svg('<g transform="rotate(18 23 7)" stroke="#2e1d0e" stroke-width="2.2">' +
    '<path d="M20 18v24l4 4 8-4v-6h-5v-4h5v-5h-5v-9Z" fill="#e3a34a"/>' +
    '<circle cx="23" cy="13" r="11" fill="#ffcc65"/><circle cx="23" cy="12" r="5" fill="#674022"/>' +
    '<path d="M22 25v15M15 11q2-8 11-6" stroke="#fff3b9" fill="none"/></g>');
  const nailed = svg('<g stroke="#392419" stroke-width="2">' +
    '<path d="M3 12 9 5l36 29-6 8Z" fill="#955639"/><path d="M4 34 40 5l5 8L10 42Z" fill="#bd7651"/>' +
    '<path d="m10 33 27-21" stroke="#e09973"/><path d="M12 34h.1M37 13h.1" stroke-width="4" stroke="#432e1d"/></g>');
  function keys(b, state, legal, highlight) {
    const picks = state.picks;
    const cells = legal.map((open, i) => {
      const picked = picks.includes(i), closed = b.blocked.includes(i);
      const room = (1 + Math.floor(i / 4)) * 100 + 1 + (i % 4);
      const label = closed ? 'Boarded up' : picked ? 'Key hung' : open ? 'Hang key' : 'Row or column in use';
      const stateClass = closed ? ' vd-nailed' : picked ? ' vd-hung' : open ? ' vd-vacant' : ' vd-occupied';
      const tag = '<span aria-hidden="true" class="vd-tag">' + room + '</span>';
      const art = closed ? nailed : picked ? key : '<i class="vd-hook"></i>';
      return control(i, open, highlight, 'Room ' + room + '. ' + position(i) + '. ' + label,
        tag + art, 'vd-square' + stateClass + (i === picks[picks.length - 1] ? ' vd-last' : ''));
    });
    return {
      instruction: 'Hang one key per row and column. Skip boarded rooms.',
      progress: state.solved ? 'Rooms set' : picks.length + ' / 4 keys',
      content: '<div class="vd-surface vd-rack">' + cells.join('') + '</div>'
    };
  }

  // The graduated window is clipped by its nested SVG. Animate only the
  // difference from the previous move so a hint never empties both cans.
  function can(capacity, volume, previous, target, letter) {
    const graduations = Array.from({length: capacity - 1}, (_, i) => {
      const height = 83 - (i + 1) * 50 / capacity;
      return '<path d="M18 ' + height + 'h' + (i % 2 ? 10 : 6) + '" stroke="#d1ece0" stroke-width="1.5"/>';
    }).join('');
    const targetY = 83 - target * 50 / capacity;
    const line = target > capacity ? '' :
      '<path d="M20 ' + targetY + 'H84" stroke="#ffd387" stroke-width="2.6" stroke-dasharray="5 4"/>';
    const offset = n => (100 * (1 - n / capacity)).toFixed(2) + '%';
    const art = svg('<g stroke="#111e1f" stroke-width="3">' +
      '<path d="M17 26V12Q17 6 24 6H50Q55 6 55 12V26H45V16H27V26Z" fill="#8ca198"/>' +
      '<path d="M67 22V14H87V34" fill="#a38057"/><rect x="64" y="9" rx="3" width="26" height="10" fill="#c7854c"/>' +
      '<path d="M7 30Q7 21 16 21H60L93 31V87Q93 94 86 94H14Q7 94 7 87Z" fill="#9bb1a3"/>' +
      '<rect x="15" y="30" width="70" height="56" rx="5" fill="#132c31"/></g>' +
      '<svg x="18" y="33" width="64" height="50" overflow="hidden">' +
      '<g class="vd-liquid" style="--vd-from:' + offset(previous) + ';--vd-to:' + offset(volume) + '">' +
      '<path d="M0 0H64V52H0Z" fill="#367d91"/><path d="M0 0Q18 6 33 2T64 1V8H0Z" fill="#82d4d2"/>' +
      '<path d="M52 12v2m6 8v1m-9 7v2" stroke="#81c4c5" stroke-width="3"/></g></svg>' +
      '<path d="M10 39V30Q10 25 15 25H57M20 10h26" stroke="#d4ebce" stroke-width="3" fill="none"/>' +
      graduations + line, '0 0 100 100');
    return '<div class="vd-can' + (volume === target ? ' vd-measured' : '') + '" aria-hidden="true">' + art +
      '<span><b>' + letter + '</b><strong>' + volume + '</strong> / ' + capacity + ' L</span></div>';
  }

  const symbols = {
    fill: '<path d="M12 3v12m-5-5 5 5 5-5M3 14v6h18v-6"/>',
    drain: '<path d="M3 4v6h18V4m-9 10v7m-4-4 4 4 4-4"/>'
  };
  function water(b, state, legal, highlight, previous) {
    const names = ['A', 'B'];
    const contents = state.levels.map((v, i) => names[i] + ' ' + v + ' of ' + b.capacities[i] + ' L').join(', ');
    const cans = b.capacities.map((c,i) => can(c, state.levels[i], previous.levels[i], b.target, names[i]));
    const taps = [0, 1, 4, 5, 2, 3].map(i => {
      const from = names[i % 2], to = names[1 - i % 2], pour = i >= 4;
      const action = pour ? 'Pour ' + from + ' into ' + to : (i < 2 ? 'Fill ' : 'Drain ') + from;
      const text = pour ? 'Pour ' + from + ' → ' + to :
        svg(i < 2 ? symbols.fill : symbols.drain, '0 0 24 24', 'vd-flow') + action;
      return control(i, legal[i], highlight, action, text, 'vd-valve' + (pour ? ' vd-transfer' : ''));
    });
    return {
      instruction: 'Get ' + b.target + ' L in ' + (b.target > b.capacities[0] ? 'B' : b.target > b.capacities[1] ? 'A' : 'either can') +
        '. Pouring stops when one fills or empties.',
      progress: state.solved ? 'Water ready' : b.target + ' L',
      details: contents,
      content: '<div class="vd-surface vd-water">' + cans.join('') + taps.join('') + '</div>'
    };
  }

  function render(board, moves, highlight = null) {
    const rules = globalThis.VacancyDeskPuzzles;
    const state = rules.inspect(board, moves);
    if (!state.valid) return '';
    const count = board.kind === 'water' ? 6 : 16;
    const legal = Array.from({length: count}, (_, i) => !state.solved && rules.play(board, moves, i) !== moves);
    const view = board.kind === 'route' ? route(board, state, legal, highlight)
      : board.kind === 'keys' ? keys(board, state, legal, highlight)
      : water(board, state, legal, highlight, rules.inspect(board, moves.slice(0, -1)));
    const stuck = !state.solved && !legal.some(Boolean);
    const note = state.solved ? 'Tap File job to turn this in.' :
      stuck || highlight === -1 ? (board.kind === 'water' ? 'Too many moves. Undo or Reset to try again.' :
        'Dead end. Try Undo or Reset.') : view.instruction;
    return '<div class="vd-board vd-board-' + board.kind + '" role="group" aria-label="' + esc(note) + '">' +
      '<div class="vd-caption"><span class="vd-instruction">' + esc(note) + '</span>' +
      '<span class="vd-progress" role="status">' + esc(view.progress) +
      (view.details ? '<span class="vd-sr"> ' + esc(view.details) + '</span>' : '') +
      '</span></div>' + view.content + '</div>';
  }
  globalThis.VacancyDeskBoards = { render };
})();
