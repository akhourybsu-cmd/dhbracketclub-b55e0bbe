(() => {
  'use strict';

  const width = 960, height = 540;
  const cell = { width: 240, height: 238, center: 120, soles: 232 };
  const layout = {
    start: { x: 286, y: 278, height: 95 },
    bend: { x: 420, y: 371 },
    end: { x: 585, y: 446, height: 182 },
    water: {
      intervals: [[0.56, 5.94, 0, 1]], keys: 20, offsets: [-0.11, 0.14],
      soles: [[[86,229],[169,229]], [[80,228],[168,230]], [[83,229],[169,229]], [[74,229],[162,228]]],
      split: 122, knee: 188, rise: 1.5
    },
    assisted: {
      intervals: [[0.45, 2.64, 0, 1/3], [2.94, 4.91, 1/3, 2/3], [5.23, 6.96, 2/3, 1]],
      keys: 24, offsets: [-0.18, 0.04],
      soles: [[[113,230],[158,227]], [[100,230],[165,229]], [[112,230],[157,227]], [[107,230],[156,228]]],
      split: 133, knee: 198, rise: 0.76
    }
  };
  const clamp = n => Math.min(1, Math.max(0, n));
  const mix = (a, b, f) => a + (b - a) * f;

  function easedTravel(t, intervals) {
    // A short acceleration ramp at either end leaves a steady walking pace in between.
    const ramp = 0.16;
    for (const [start, end, from, to] of intervals) {
      if (t < start) return from;
      if (t >= end) continue;
      const u = (t - start) / (end - start);
      let p = (u - ramp / 2) / (1 - ramp);
      if (u < ramp) p = u * u / (2 * ramp * (1 - ramp));
      if (u > 1 - ramp) p = 1 - (1 - u) ** 2 / (2 * ramp * (1 - ramp));
      return mix(from, to, p);
    }
    return 1;
  }

  function position(p) {
    const { start, bend, end } = layout;
    return {
      x: mix(mix(start.x, bend.x, p), mix(bend.x, end.x, p), p),
      y: mix(mix(start.y, bend.y, p), mix(bend.y, end.y, p), p),
      scale: mix(start.height, end.height, p) / cell.soles
    };
  }

  function backdrop(ctx, gate) {
    const w = gate.naturalWidth || gate.width, h = gate.naturalHeight || gate.height;
    const zoom = Math.max(width / w, height / h);
    ctx.drawImage(gate, (width - w * zoom) / 2, (height - h * zoom) / 2, w * zoom, h * zoom);
  }

  function shadow(ctx, x, y, s) {
    ctx.save();
    ctx.translate(x - 3 * s, y + 0.7 * s);
    ctx.transform(s * 27, -s * 3.5, 0, s * 4.8, 0, 0);
    const paint = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    paint.addColorStop(0, 'rgba(35,34,31,0.29)');
    paint.addColorStop(0.46, 'rgba(40,37,33,0.16)');
    paint.addColorStop(1, 'rgba(40,37,33,0)');
    ctx.fillStyle = paint;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }

  function draw(ctx, seconds, kind, assets) {
    const style = layout[kind], sheet = assets[kind];
    if (!style || !sheet || !assets.gate) throw new Error('The gate and both return illustrations must be loaded.');
    const p = easedTravel(Math.max(0, seconds), style.intervals), now = position(p);
    const gait = p * style.keys, phase = (Math.round(gait) + 3) % 4, s = now.scale;
    const bob = -style.rise * s * (1 - Math.cos(Math.PI * gait)) / 2;
    const hipX = now.x - cell.center * s;
    const hipY = now.y + (style.knee - cell.soles) * s + bob;
    ctx.save();
    ctx.setTransform(ctx.canvas.width / width, 0, 0, ctx.canvas.height / height, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    backdrop(ctx, assets.gate);

    // Each person's support foot stays on one paving point through its illustrated pose.
    // The hip follows the path continuously, with the weight transfer distributed down the shin.
    const legs = style.offsets.map((offset, side) => {
      const beat = Math.round(gait + offset);
      const contact = position(clamp((beat - offset) / style.keys));
      const [fx, fy] = style.soles[phase][side];
      const release = clamp((Math.abs(gait + offset - beat) - 0.27) / 0.23);
      const lock = 1 - release * release * (3 - 2 * release);
      const footX = mix(now.x + (fx - cell.center) * s, contact.x + (fx - cell.center) * contact.scale, lock);
      const footY = mix(now.y + (fy - cell.soles) * s, contact.y + (fy - cell.soles) * contact.scale, lock);
      return { footX, footY, fx, fy,
        first: side === 0 ? 0 : style.split, last: side === 0 ? style.split : cell.width };
    });
    for (const leg of legs) shadow(ctx, leg.footX, leg.footY, s);
    for (const leg of legs) {
      const span = leg.fy - style.knee;
      const shear = (leg.footX - hipX - leg.fx * s) / span;
      const stretch = (leg.footY - hipY) / span;
      const w = leg.last - leg.first, h = cell.height - style.knee;
      ctx.save();
      ctx.transform(s, 0, shear, stretch, hipX, hipY);
      ctx.drawImage(sheet, phase * cell.width + leg.first, style.knee, w, h, leg.first, 0, w, h);
      ctx.restore();
    }
    // The hands, water vessel or supporting arm always come from one complete painted pose.
    ctx.drawImage(sheet, phase * cell.width, 0, cell.width, style.knee + 1,
      hipX, hipY - style.knee * s, cell.width * s, (style.knee + 1) * s);
    ctx.restore();
  }

  window.ScoutRenderer = { draw, layout };
})();
