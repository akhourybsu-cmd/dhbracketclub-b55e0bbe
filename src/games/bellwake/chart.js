import { BellwakeEngine as E } from '../../../supabase/functions/_shared/arcade/bellwake/engine.js';
import { createParishMap } from './parish.js';

const scale = 4;
const stamps = {
  bell: [
    '   ###   ',
    '  ##+##  ',
    ' ##+++## ',
    ' #+*+++# ',
    ' #+*+++# ',
    '##+++++##',
    '#+++++++#',
    '####+####',
    '  #####  ',
  ],
  rung: [
    '      ## ',
    '     #+# ',
    '    #++# ',
    ' ## #+#  ',
    '#++#+#   ',
    ' #+++#   ',
    '  ###    ',
  ],
  chest: [
    ' ####### ',
    '#*******#',
    '#+++++++#',
    '###***###',
    '#++*#*++#',
    '#+++++++#',
    '#########',
  ],
  keeper: [
    '    #    ',
    '   #+#   ',
    '  #+++#  ',
    ' #++*++# ',
    '#++***++#',
    ' #++*++# ',
    '  #+++#  ',
    '   #+#   ',
    '    #    ',
  ],
};

const bearings = ['east', 'southeast', 'south', 'southwest', 'west', 'northwest', 'north', 'northeast'];
function direction(keeper, point) {
  const x = point.x - keeper.x, y = point.y - keeper.y;
  if (Math.hypot(x, y) < 15) return 'here';
  return bearings[(Math.round(Math.atan2(y, x) * 4 / Math.PI) + 8) % 8];
}

// Freeze the whole parish on pause. The ground comes from the same cached map
// used by play, so paths, bridge crossings and solid walls always line up.
export function parishChart(s) {
  const canvas = document.createElement('canvas');
  canvas.className = 'bw-chart';
  canvas.width = E.W / scale;
  canvas.height = E.H / scale;
  canvas.setAttribute('role', 'img');
  const ctx = canvas.getContext('2d');
  ctx.drawImage(createParishMap(E), 0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#0c283c66';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  function mark(point, stamp, accent) {
    const left = Math.min(canvas.width - stamp[0].length, Math.round(point.x / scale) - 4);
    const top = Math.min(canvas.height - stamp.length, Math.round(point.y / scale) - (stamp.length >> 1));
    stamp.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        if (row[x] === ' ') continue;
        ctx.fillStyle = row[x] === '#' ? '#0b1c24' : row[x] === '*' ? '#fffee1' : accent;
        ctx.fillRect(left + x, top + y, 1, 1);
      }
    });
  }

  const labels = ['Parish map. Bearings from your position'];
  E.POSTS.forEach((post, i) => {
    const used = s.postUsed[i], ready = s.tick >= post.at * E.HZ;
    const state = used ? 'rung' : ready ? 'ready' : 'unlit';
    mark(post, used ? stamps.rung : stamps.bell, used || !ready ? '#9db0aa' : '#ffd073');
    labels.push(post.name + ' ' + direction(s.p, post) + ', ' + state);
  });
  for (const chest of s.relics) {
    mark(chest, stamps.chest, '#ff9656');
    labels.push('Chest ' + direction(s.p, chest));
  }
  mark(s.p, stamps.keeper, '#87ffcf');
  canvas.setAttribute('aria-label', labels.join('. '));
  return canvas;
}
