/* The arrival sequence is a view over the current save. Only the register creates a survivor. */
(() => {
  'use strict';

  const scene = document.getElementById('arrival');
  const app = document.getElementById('app');
  const stage = scene.querySelector('.arrival-stage');
  const title = stage.innerHTML;
  const landscape = scene.querySelector('.arrival-landscape');
  const art = landscape.querySelector('img');
  const frames = ['arrival', 'check-in', 'motel'];
  let page = 0;
  let context;
  let enter;
  let pendingImage;

  function preload(frame) {
    if (document.querySelector('link[data-frame="' + frame + '"]')) return;
    const link = document.createElement('link');
    link.rel = 'preload';
    link.as = 'image';
    link.href = 'assets/' + frame + '.webp';
    link.dataset.frame = frame;
    link.fetchPriority = 'low';
    document.head.append(link);
  }

  // Keep the previous painting visible until its replacement loads. A missing painting
  // must never hold up the controls, even if the player skips a scene mid-download.
  function paint(index) {
    const file = 'assets/' + frames[index] + '.webp';
    pendingImage = null;
    if (art.getAttribute('src') === file) return;
    const next = new Image();
    pendingImage = next;
    next.onload = () => {
      if (pendingImage !== next || scene.hidden) return;
      art.src = file;
      art.classList.remove('scene-reveal');
      void art.offsetWidth;
      art.classList.add('scene-reveal');
    };
    next.src = file;
  }

  const action = (id, text, primary = false) =>
    '<button type="button" class="' + (primary ? 'arrival-action' : 'arrival-link') + '" data-arrival="' + id + '">' +
      (primary ? '<svg class="icon" aria-hidden="true"><use href="#i-brand"/></svg>' : '') + '<span>' + text + '</span>' +
      (primary ? '<svg class="icon" aria-hidden="true"><use href="#i-chevron"/></svg>' : '') + '</button>';

  // The desk opens its invitation once per colony and member on this
  // device. Nothing is spent, accepted or written to the colony on entry.
  let inviteKey, expanded, autoOffer;
  function syncInvitation(invites) {
    if (inviteKey === invites?.key && autoOffer===invites?.auto) return;
    autoOffer=invites?.auto;
    inviteKey = invites?.key;
    expanded = !!invites;
    if (invites?.auto===false){expanded=false;return;}
    if (invites) {
      try { expanded = !localStorage.getItem(inviteKey); } catch { /* Optional preference. */ }
    }
  }
  function notice(id, title) {
    return '<button type="button" class="arrival-post" data-arrival="' + id + '">' +
      '<img alt="" decoding="async"><strong>' + title +
      '<svg class="icon" aria-hidden="true"><use href="#i-chevron"/></svg></strong><small></small></button>';
  }
  function home() {
    const { survivor, day, invites } = context;
    const menu = stage.querySelector('#arrival-menu');
    preload(survivor ? 'motel' : 'check-in');
    syncInvitation(invites);
    const {rooms, unread}=context;
    const waiting=!survivor&&(rooms?.full||rooms?.saved);
    const mode = waiting?'waiting':!survivor ? 'new' : !invites ? 'saved' : expanded ? 'invited' : 'return';
    // Refresh the captions in place so the minute clock can't steal focus,
    // replay an animation or replace the button underneath a finger.
    if (menu.dataset.mode !== mode || menu.dataset.unread!==String(!!unread)) {
      menu.dataset.unread=String(!!unread);
      menu.dataset.mode = mode;
      const cards = mode === 'invited' ? '<div class="arrival-posts">' +
        notice('north','North Road') + notice('staff','My people') + '</div>' : '';
      const play = waiting?action('enter','Motel register',true):survivor ? action('enter','Continue',true) : action('intro','Check in',true);
      const help = waiting?'':survivor ? action('intro','How to play') : action('enter','Skip intro');
      const discover = mode === 'return' ? action('explore','Explore Spare Keys') : '';
      menu.innerHTML = cards + '<p class="arrival-save"></p>' + play +
        '<div class="arrival-options">' + (unread?action('dispatches','Catch up'):'') + discover + help + '</div>';
    }
    if (mode === 'invited') {
      for (const id of ['north','staff']) {
        const card = menu.querySelector('[data-arrival="' + id + '"]');
        const picture = card.querySelector('img');
        const path = window.VacancySpareData.art[invites[id].photo].url;
        if (picture.getAttribute('src') !== path) picture.src = path;
        card.querySelector('small').textContent = invites[id].label;
      }
    }
    const catchUp=menu.querySelector('[data-arrival=dispatches] span');
    if(catchUp)catchUp.textContent='Catch up · '+unread+(unread===1?' report':' reports');
    menu.querySelector('.arrival-save').textContent = waiting
      ? (rooms.full?'All 24 rooms are in use. Check the desk for openings.':rooms.saved.name+' · Bob has your key.')
      : survivor
      ? survivor + '  ·  Day ' + day
      : context.flooded ? 'The rooms are flooded. Help the crew find dry ground.' :
        context.called ? 'The night clerk saved a message for you.' :
          'The river’s up. The motel phone is ringing.';
  }

  function checkIn(destination) {
    if (destination && destination!=='dispatches' && !context.invites) return;
    if (inviteKey && expanded) {
      expanded = false;
      try { localStorage.setItem(inviteKey, 'seen'); } catch { /* Check-in works without storage. */ }
    }
    hide();
    enter(destination);
  }

  function show(index) {
    page = index;
    scene.hidden = false;
    app.hidden = true;
    scene.dataset.frame = frames[index];
    if (!index) {
      stage.innerHTML = title;
      home();
    } else {
      const welcome = index === 1;
      const steps = context.flooded
        ? [['board','Board','Join the move'],['journal','Journal','See who made it back'],['town','Town','Restock the new motel']]
        : [['board','Board','Pick a shift with your crew'],['journal','Journal','See what came home'],['town','Town','Give a crate or keep it']];
      const welcomeLine = context.flooded ? '“Take the register, will you? The water’s up to the desk. We’ll have to find dry rooms farther up the road.”' :
        context.established ? '“Hang your coat by the stove. The shift list’s on the board. If you want to know how we all ended up here, I kept the journal.”' :
          '“Here, take the last key. See the little boy asleep on his mother’s coat? I promised him soup when he wakes up. Bring me a pail from the cistern, will you?”';
      stage.innerHTML = '<div class="arrival-copy arrival-dialog">' +
        '<p class="arrival-speaker">' + (welcome ? 'Bob · Front desk' : 'The courtyard') + '</p>' +
        '<h1 id="arrival-title" tabindex="-1">' + (welcome ? (context.survivor ? 'Good to see you.' : 'Come in.') : 'How to help') + '</h1>' +
        (welcome
          ? '<p class="arrival-story">' + welcomeLine + '</p>'
          : '<div class="arrival-steps">' + steps.map(([icon, label, detail]) =>
            '<div><svg class="arrival-badge" viewBox="0 0 48 48" aria-hidden="true"><use href="assets/shelf.svg#' + icon + '"/></svg><strong>' + label + '</strong><span>' + detail + '</span></div>'
          ).join('') + '</div><p class="arrival-hint">' +
          (context.flooded?'Your crew keeps working while you’re away. Your pack comes with you.':'You play one survivor. Your club shares the motel and pays for each night from its stores. Crews keep working while you’re away.')+'</p>') +
        (welcome ? action('next', 'How can I help?', true) : action('enter', context.survivor ? 'Back to game' : 'Create survivor', true)) +
        '<div class="arrival-controls">' + action('back', 'Back') + '<span aria-label="Step ' + index + ' of 2">' + index + ' / 2</span>' +
        (welcome ? action('enter', 'Skip') : '<span></span>') + '</div></div>';
    }
    paint(index);
    if (index === 1) preload('motel');
    window.scrollTo(0, 0);
    stage.querySelector('h1').focus({ preventScroll: true });
  }

  function hide() {
    pendingImage = null;
    scene.hidden = true;
    app.hidden = false;
    window.scrollTo(0, 0);
  }

  scene.addEventListener('click', event => {
    const button = event.target.closest('[data-arrival]');
    if (!button || scene.hidden || !context) return;
    switch (button.dataset.arrival) {
      case 'intro': show(1); break;
      case 'next': show(2); break;
      case 'back': show(page - 1); break;
      case 'explore':
        expanded = true;
        home();
        stage.querySelector('[data-arrival="north"]')?.focus({preventScroll:true});
        break;
      case 'dispatches': case 'north': case 'staff': checkIn(button.dataset.arrival); break;
      case 'enter': checkIn(); break;
    }
  });
  scene.addEventListener('keydown', event => {
    if (event.key === 'Escape' && page && !scene.hidden) show(page - 1);
  });

  window.VacancyArrival = {
    update(info, onEnter) {
      context = info;
      enter = onEnter;
      if (scene.hidden) return;
      if (!page) home();
      else if (page === 2) {
        stage.querySelector('[data-arrival="enter"] span').textContent = info.survivor ? 'Back to game' : 'Create survivor';
      }
    },
    replay() { show(1); },
    hide
  };
})();
