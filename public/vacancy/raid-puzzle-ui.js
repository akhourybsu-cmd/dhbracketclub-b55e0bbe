// The draft stays on this device. Only a complete layout can be submitted.
(() => {
  'use strict';
  const P = window.VacancyRaidPuzzles;
  const empty = { relay: '000000000', cargo: '00000000', signal: '' };
  const labels = { before:'earlier than', beside:'next to', gap:'one call between', apart:'not next to', then:'right before' };
  const symbols = {
    Bell: '<path d="M5 11C5 2 19 2 19 11v3l2 4H3l2-4zM12 2v2m-2 17q2 2 4 0M5 14h14"/>',
    Pine: '<path d="m12 2 6 8h-3l5 8H4l5-8H6zM12 10v12m-2 0h4"/>',
    Sun: '<circle cx="12" cy="12" r="5"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.6 1.6m10.8 10.8L19 19M5 19l1.6-1.6M17.4 6.6 19 5"/>',
    Moon: '<path d="M10 2.5a9.5 9.5 0 1 0 11.5 12A10 10 0 0 1 10 2.5Zm7 0v6m-3-3h6"/>',
    Key: '<circle cx="8" cy="8" r="5.5"/><circle cx="6.5" cy="6.5" r="1"/><path d="m12 12 9 9m-2-2 2-2m-5-1 2-2"/>',
    Star: '<path d="m12 2 3 6.5 7 1-5 5 1 7-6-3.5-6 3.5 1-7-5-5 7-1z"/>',
    Reset: '<path d="M3 4v6h6M3 10a9 9 0 1 1 1 6"/>',
    Hint: '<path d="M9 17c0-4-4-3-4-9a7 7 0 0 1 14 0c0 6-4 5-4 9Zm1 4h4m-4-12 2 2 2-2m-2 2v5"/>',
    Check: '<path d="m4 12 5 5L20 6" stroke-width="3"/>',
  };
  const glyph = name => '<svg viewBox="0 0 24 24" aria-hidden="true">' + symbols[name] + '</svg>';
  const selected = (picks, i) => picks[i] === '1';
  const count = picks => picks.split('1').length - 1;
  function read(kind, draft) {
    const { picks } = draft;
    if (typeof picks !== 'string') return empty[kind];
    if (kind === 'signal' && /^[0-3]{0,4}$/.test(picks) && new Set(picks).size === picks.length) return picks;
    if (kind === 'relay' && /^[01]{9}$/.test(picks)) return picks;
    if (kind === 'cargo' && /^[01]{8}$/.test(picks) && count(picks) <= 3) return picks;
    return empty[kind];
  }

  function edit(kind, seed, draft, button) {
    const id = button.dataset.id;
    const picks = read(kind, draft);
    draft.last = null;
    if (id === 'hint') {
      draft.suggest = true;
      return;
    }
    draft.suggest = false;
    if (id === 'reset') {
      draft.picks = empty[kind];
      return;
    }
    if (!/^[0-8]$/.test(id)) return;
    const i = Number(id);
    if (kind === 'signal') {
      if (i > 3) return;
      draft.picks = picks.includes(id) ? picks.replace(id, '') : picks + id;
    } else {
      if (i >= picks.length || (kind === 'cargo' && !selected(picks, i) && count(picks) === 3)) return;
      draft.picks = picks.slice(0,i) + (selected(picks,i) ? '0' : '1') + picks.slice(i+1);
    }
    draft.last = i;
  }

  const button = id => '<button type="button" data-action="raid-puzzle" data-id="' + id + '"';
  function relay({initial}, picks, help, key) {
    const state = P.lights(initial,picks);
    const keys = [...picks].map((_,i) => {
      const on = !!(state & (1 << i));
      return key(i, 'Switch ' + (i+1) + ', lamp ' + (on ? 'lit' : 'off'), on,
        '<i class="rp-lamp"></i><b>' + (i+1) + '</b>');
    }).join('');
    return {
      heading:'Light all nine',
      meter:count(state.toString(2)) + ' / 9 lit',
      guide:'Tap a lamp to switch it and its neighbors above, below, left and right. Diagonals stay put.',
      hint:'Press switch ' + (help+1) + '. Pressing twice cancels a move.',
      body:'<div class="rp-grid">' + keys + '</div>',
    };
  }

  function cargo({weights, target}, picks, help, key) {
    const loaded = count(picks);
    const weight = weights.reduce((sum,w,i) => sum + (selected(picks,i) ? w : 0), 0);
    const keys = weights.map((w,i) => {
      const on = selected(picks,i);
      return key(i, w + ' pounds, ' + (on ? 'loaded' : 'unloaded'), on,
        '<b>' + w + '</b><i>' + (on ? glyph('Check') : 'lb') + '</i>', loaded === 3 && !on);
    }).join('');
    return {
      heading:'Load 3 crates',
      meter: weight + ' / ' + target + ' lb',
      guide:loaded === 3 && weight !== target
        ? Math.abs(weight-target) + ' lb too ' + (weight > target ? 'heavy' : 'light') + '. Tap a checked crate to unload it.'
        : !loaded ? 'Tap 3 crates totaling exactly ' + target + ' lb. Tap again to unload.'
        : weight >= target ? 'Still need ' + (3-loaded) + (loaded === 2 ? ' crate.' : ' crates.') + ' Unload a checked crate to make room.'
        : (loaded === 2 ? 'One crate left. You need ' : 'Two crates left. Together they must weigh ') + (target-weight) + ' lb. Tap again to unload.',
      hint:(selected(picks,help) ? 'Unload' : 'Try loading') + ' the ' + weights[help] + ' lb crate.',
      body:'<div class="rp-load" aria-label="' + loaded + ' of 3 crates loaded">' +
        [0,1,2].map(i => '<i class="' + (i < loaded ? 'rp-loaded' : '') + '"></i>').join('') +
        '</div><div class="rp-grid">' + keys + '</div>',
    };
  }

  function signal({calls, clues}, picks, help, key) {
    const call = i => '<span>' + glyph(calls[i]) + calls[i] + '</span>';
    // Only check a full sequence. Moving an early call can still close a gap.
    const conflict = picks.length !== calls.length ? -1 : clues.findIndex(([a,op,b]) => {
      const distance = picks.indexOf(b) - picks.indexOf(a);
      const gap = Math.abs(distance);
      return {before:distance < 0, then:distance !== 1, beside:gap !== 1, apart:gap === 1, gap:gap !== 2}[op];
    });
    const log = clues.map(([a,op,b], i) =>
      '<div' + (i === conflict ? ' class="rp-conflict"' : '') + '>' +
        call(a) + '<span>' + labels[op] + '</span>' + call(b) + '</div>').join('');
    const slots = calls.map((_, i) => i < picks.length
      ? button(picks[i]) + ' aria-label="Remove ' + calls[picks[i]] + ' from position ' + (i+1) + '">' + glyph(calls[picks[i]]) + '</button>'
      : '<span>' + (i+1) + '</span>').join('');
    const keys = calls.map((name,i) => {
      const pos = picks.indexOf(i);
      return key(i, name + (pos < 0 ? '' : ', call ' + (pos+1)), pos >= 0,
        glyph(name) + '<b>' + name + '</b>' + (pos >= 0 ? '<i>' + (pos+1) + '</i>' : ''));
    }).join('');
    return {
      heading:'Find the order',
      meter:picks.length + ' / 4 calls',
      guide:conflict >= 0 ? 'Clue ' + (conflict+1) + ' doesn’t fit. Tap a call to remove it, then try again.' :
        'Tap the calls in order. '+(clues.some(([,op])=>op==='gap')?'“One call between” works in either direction.':
          clues.some(([,op])=>op==='beside')?'“Next to” works in either order.':
          clues.some(([,op])=>op==='then')?'“Right before” leaves no gap.':'“Earlier than” allows gaps.'),
      hint:picks.includes(help) ? 'Take ' + calls[help] + ' out of the sequence.' : 'Try ' + calls[help] + ' next.',
      body:'<div class="rp-log">' + log + '</div><div class="rp-slots" role="group" aria-label="' +
        ([...picks].map(i => calls[i]).join(', ') || 'No calls entered') + '">' + slots +
        '</div><div class="rp-grid">' + keys + '</div>',
    };
  }

  function render(kind, seed, draft) {
    const picks = read(kind, draft);
    const done = P.valid(kind,seed,picks);
    const help = draft.suggest && !done ? P.hint(kind,seed,picks) : -1;
    const key = (i, label, on, body, disabled = false) =>
      button(i) + ' aria-label="' + label + '" aria-pressed="' + on + '" class="rp-key' +
      (help === i ? ' rp-suggest' : '') + (draft.last === i ? ' rp-moved' : '') +
      '"' + (disabled ? ' disabled' : '') + '>' + body + '</button>';
    const view = ({relay,cargo,signal})[kind](P.board(kind,seed),picks,help,key);
    const success = {relay:'Power restored', cargo:'Load balanced', signal:'Log restored'};
    return '<section class="rp-device rp-' + kind + (done ? ' rp-done' : '') +
      '" aria-label="' + P.titles[kind] + '">' +
      '<div role="status" aria-atomic="true"><div class="rp-readout"><b>' +
      (done ? glyph('Check') + success[kind] : view.heading) + '</b><span>' + view.meter + '</span></div>' +
      '<div class="rp-guide">' + (done ? 'Tap Finish route to save your choice and add the points.' : help >= 0 ? view.hint : view.guide) + '</div></div>' +
      view.body + '<div class="rp-tools">' + button('reset') + '>' + glyph('Reset') + 'Reset</button>' +
      button('hint') + (done ? ' disabled' : '') + '>' + glyph('Hint') + 'Free hint</button></div></section>';
  }

  function answer(kind, seed, draft) {
    const picks = read(kind, draft);
    return P.valid(kind,seed,picks) ? picks : null;
  }
  window.VacancyRaidPuzzleUI = { render, edit, answer };
})();
