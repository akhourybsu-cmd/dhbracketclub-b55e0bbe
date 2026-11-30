// The ferry landing, cut on a 320 × 192 pixel plate. The porch, keeper and lantern
// occupy the part of the plate visible next to the title menu on a phone.
const W = 320, H = 192;
const inks = [
  0x111a2b, 0x192539, 0x25334a, 0x344158, 0x465268, 0x625d73, 0x766d7d,
  0x7c8389, 0x99a29b, 0xaeb5a1, 0xd5cba6, 0xf2ddad, 0xfff2c3,
  0x192f3b, 0x25434b, 0x33575b, 0x466a69, 0x5a807b, 0x78a09a, 0x9bb5a4,
  0x292b3a, 0x3e3946, 0x564650, 0x72575a, 0x937260, 0xab845e, 0xd4a666, 0xf2c476,
];

function printingPlate() {
  const pixels = new Uint8Array(W * H);
  const dot = (x, y, c) => {
    if (x >= 0 && x < W && y >= 0 && y < H) pixels[y * W + x] = c;
  };
  function strip(x, y, w, h, c) {
    const left = Math.max(0, x), right = Math.min(W, x + w);
    if (left >= right) return;
    for (let row = Math.max(0, y); row < Math.min(H, y + h); row++)
      pixels.fill(c, row * W + left, row * W + right);
  }
  function stroke(x, y, tx, ty, c) {
    const dx = Math.abs(tx - x), sx = x < tx ? 1 : -1;
    const dy = -Math.abs(ty - y), sy = y < ty ? 1 : -1;
    let error = dx + dy;
    for (;;) {
      dot(x, y, c);
      if (x === tx && y === ty) break;
      const twice = 2 * error;
      if (twice >= dy) { error += dy; x += sx; }
      if (twice <= dx) { error += dx; y += sy; }
    }
  }
  // Scan at pixel centres to keep hand-cut edges crisp at every display scale.
  function shape(points, c) {
    const ys = points.filter((_, i) => i % 2);
    for (let y = Math.max(0, Math.min(...ys)); y <= Math.min(H - 1, Math.max(...ys)); y++) {
      const hits = [];
      for (let i = 0, j = points.length - 2; i < points.length; j = i, i += 2) {
        const y1 = points[j + 1], y2 = points[i + 1];
        if ((y1 <= y + 0.5 && y2 > y + 0.5) || (y2 <= y + 0.5 && y1 > y + 0.5))
          hits.push(points[j] + (y + 0.5 - y1) * (points[i] - points[j]) / (y2 - y1));
      }
      hits.sort((a, b) => a - b);
      for (let n = 0; n < hits.length; n += 2) {
        const left = Math.ceil(hits[n] - 0.5);
        strip(left, y, Math.ceil(hits[n + 1] - 0.5) - left, 1, c);
      }
    }
  }
  function oval(cx, cy, rx, ry, color) {
    for (let dy = -ry; dy <= ry; dy++) {
      const half = Math.round(rx * Math.sqrt(1 - (dy / ry) ** 2));
      strip(cx - half, cy + dy, half * 2 + 1, 1, color);
    }
  }
  let seed = 0xb311;
  const roll = n => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor(seed / 4294967296 * n);
  };
  return { pixels, dot, strip, stroke, shape, oval, roll };
}

function nightSky({ dot, strip, stroke, shape, oval, roll }) {
  const bands = [[0,2],[17,3],[32,4],[47,6],[57,7],[70,8],[85,9],[97,8]];
  bands.forEach(([y,c],i) => {
    const end = bands[i + 1]?.[0] ?? 114;
    strip(0,y,W,end-y,c);
    if (!i) return;
    for (let x=0; x<W; x+=2) {
      if (roll(3)) strip(x, y-1-roll(2), 1+roll(3),1,c);
    }
  });
  for (let i=0;i<57;i++) {
    const x=roll(W), y=roll(50);
    dot(x,y,y<27 ? 8 : 9);
  }
  // A few restrained constellations, far from the lamp flame.
  for (const [x,y] of [[57,13],[141,20],[207,11]]) {
    strip(x-1,y,3,1,7); strip(x,y-1,1,3,7); dot(x,y,11);
  }
  oval(87,49,27,27,8); oval(87,49,24,24,10); oval(87,49,23,23,11);
  shape([64,50,68,44,72,45,75,41,79,43,78,46,74,46,73,50,69,53,71,56,76,57,76,61,71,59,67,57],10);
  shape([85,29,89,28,90,31,87,34,85,34,83,31],10);
  shape([91,60,96,55,101,54,104,49,108,49,107,55,104,61,100,65,95,67,96,63],10);
  strip(80,36,4,1,12); strip(78,37,3,1,12); dot(95,38,12);
  // High wind opens the cover of cloud over the belfry.
  shape([0,14,15,14,23,17,37,17,43,20,59,20,68,23,51,24,43,23,32,23,27,22,11,23,0,20],3);
  shape([0,19,12,20,25,19,36,22,51,22,55,23,40,24,29,23,21,24,5,23,0,22],4);
  shape([112,44,129,41,143,41,148,39,161,40,170,39,183,41,198,40,211,42,228,42,247,46,199,45,186,47,161,44,148,45,138,44],5);
  shape([0,45,12,44,19,40,27,40,32,37,40,39,44,42,56,43,60,45,72,46,73,48,48,48,39,47,25,49,0,48],5);
  strip(47,48,32,1,8); strip(60,47,19,1,9);
  shape([39,64,53,63,59,60,69,62,80,61,87,63,98,64,104,66,78,65,68,66,55,65],8);
  for(const [x,y] of [[122,38],[130,34],[137,36],[148,52],[153,50]]) {
    stroke(x-2,y-1,x,y+1,4); stroke(x,y+1,x+2,y,4);
  }
}

function parish({ dot, strip, stroke, shape, roll }) {
  // Across the water the old piers, flood line, and low gables lie in bands of haze.
  shape([0,89,14,80,25,82,42,76,62,81,78,75,88,78,105,72,120,77,137,76,147,81,163,72,182,74,204,64,223,71,245,69,267,77,291,66,310,74,320,71,320,115,0,115],7);
  shape([0,92,25,87,47,90,65,84,95,88,119,82,135,87,148,83,174,88,198,78,219,83,239,82,261,87,285,79,302,84,320,80,320,118,0,118],16);
  for(let x=-8;x<W;x+=14+roll(12)) {
    const width=8+roll(15), y=91+roll(8);
    strip(x,y,width,111-y,15);
    shape([x-2,y,x+4,y-5,x+width-5,y-5,x+width+2,y],15);
    if(roll(3)===0) strip(x+width-5,y-9,2,5,15);
    strip(x+3,y+2,2,3,16);
  }
  // Breakwater pilings and a second watch spire recede toward the eastern marsh.
  shape([180,97,180,83,176,83,183,78,186,66,189,78,195,84,191,84,192,98],15);
  stroke(185,74,186,68,17); strip(184,83,2,5,16);
  for(let x=240;x<289;x+=9) {
    strip(x,94+roll(3),2,16,15);strip(x,94,2,1,17);
  }
  // Tide gates under the parish wall, a silver lip of stone above dark arches.
  strip(0,107,W,9,14); strip(0,107,W,1,18);
  for(let x=0;x<W;x+=15){
    strip(x+2,110,7,5,13); strip(x+3,109,5,1,13);
    strip(x+11,109,1,4,16);
  }
  function roof(x,y,width,height,lit) {
    strip(x,y,width,112-y,14);
    shape([x-3,y,x+5,y-height,x+width-6,y-height,x+width+2,y],3);
    stroke(x+5,y-height,x+width-6,y-height,lit?8:16);
    // Chimney pots, staggered slates and the weather face of each roof.
    if(width>20) {
      strip(x+width-7,y-height-4,2,5,3);
      strip(x+width-8,y-height-4,3,1,16);
      for(let row=2;row<height;row+=2) {
        for(let tile=4+(row%3);tile<width-5;tile+=7)
          strip(x+tile,y-height+row,2,1,4);
      }
    }
    strip(x+1,y,width-3,1,16);
    for(let course=7;course<109-y;course+=4)
      strip(x+(course%3)+1,y+course,2,1,15);
    for(let j=3;j<width-2;j+=6) {
      strip(x+j,y+3,2,4,13);
      if(lit && j%4===1) strip(x+j,y+4,1,2,25);
    }
    strip(x+width-4,y,1,112-y,15);
  }
  roof(3,90,21,7,false); roof(24,94,15,7,false); roof(43,90,24,9,true);
  roof(133,96,25,7,true); roof(157,100,18,6,false);
  roof(213,98,27,8,false); roof(291,96,23,8,false);
  // Flying buttresses and tracery follow the lantern tower's facing planes.
  shape([69,96,84,84,105,79,124,89,128,91,69,99],13);
  shape([70,95,84,85,104,81,121,89,84,89],3);
  stroke(84,85,104,80,17); stroke(104,80,124,89,16);
  shape([74,96,87,89,119,90,119,107,73,108],14);
  for(let x=77;x<119;x+=8) {
    strip(x,96,3,10,13); strip(x+1,94,1,2,13);
    strip(x+1,98,1,4,16);stroke(x+2,94,x+3,97,16);
    stroke(x-1,98,x-3,106,15); dot(x+1,97,24);
  }
  const tx=100;
  shape([tx-10,109,tx-8,70,tx-10,67,tx-7,66,tx-7,54,tx-9,52,tx-7,49,
    tx-5,46,tx-3,41,tx,31,tx+2,42,tx+5,48,tx+9,52,tx+7,54,
    tx+7,66,tx+9,67,tx+7,70,tx+9,109],0);
  shape([92,53,100,55,100,67,92,65],3);
  shape([100,55,107,52,107,65,100,67],14);
  strip(94,56,4,8,0); strip(95,55,2,1,0);
  strip(102,55,3,8,0); strip(103,54,1,1,0);
  // The visible brass bell hangs inside the western arch.
  strip(95,58,2,1,26); strip(95,59,2,3,25); strip(94,62,4,1,26); dot(96,63,27);
  stroke(91,66,100,68,8); stroke(101,68,108,66,17);
  shape([92,70,100,72,100,106,90,107],3);
  shape([100,72,107,69,109,106,100,106],13);
  strip(93,76,4,9,2); strip(94,75,2,2,2); strip(95,77,1,6,7);
  strip(103,78,2,7,0); strip(94,92,2,10,2);
  stroke(92,71,90,106,16); stroke(98,73,98,104,4);
  stroke(92,87,98,88,16); stroke(101,88,106,86,15);
  stroke(94,51,100,32,7); stroke(100,33,103,47,4);
  stroke(99,39,98,48,4); stroke(92,52,100,54,7);
  stroke(100,22,100,33,2); stroke(97,26,103,26,2); dot(100,21,10);
  strip(88,104,23,2,13);
  strip(93,90,4,1,4); strip(92,96,2,1,4); strip(96,99,2,1,4);
  strip(103,91,3,1,14); strip(102,101,2,1,15);
  // Lines of drying nets and a mast give scale to the flooded quay.
  stroke(143,88,143,108,14); stroke(140,91,146,91,14);
  stroke(143,91,130,107,15); stroke(143,91,151,108,15);
}

function channel({ pixels, dot, strip, stroke, shape, roll }) {
  const tide=113, bank=pixels.slice(0,tide*W);
  const reflection=[13,13,14,14,15,15,15,16,16,17,17,18,18,13,14,14,15,16,17,17,13,13,14,15,16,16,17,18];
  for(let y=tide;y<H;y++){
    const depth=y-tide, source=Math.max(0,tide-1-Math.floor(depth*1.15));
    strip(0,y,W,1,depth<8?16:depth<26?15:14);
    for(let x=0;x<W;){
      const length=2+roll(8+Math.floor(depth/4));
      if(roll(6)>Math.min(3,Math.floor(depth/15))) {
        const offset=roll(3+Math.floor(depth/6))-Math.floor(depth/12)-1;
        for(let j=0;j<length && x+j<W;j++) {
          const sx=Math.max(0, Math.min(W-1,x+j+offset));
          dot(x+j,y,reflection[bank[source*W+sx]]);
        }
      }
      x+=length;
    }
    if(depth>4 && depth%3!==0) {
      const cx=83+roll(14)-7,half=Math.max(2,22-Math.abs(52-depth)/3);
      const x=Math.floor(cx+roll(13)-6-half/2);
      strip(x,y,1+roll(Math.ceil(half)),1,depth%4 ? 18:9);
    }
  }
  for(let i=0;i<125;i++) {
    const x=roll(W),y=tide+roll(H-tide);
    strip(x,y,2+roll(8),1,y>152?15:17);
  }
  // An empty parish skiff sits beyond the landing, tied up for the night.
  shape([140,124,146,126,164,125,172,121,169,126,164,129,149,129],13);
  stroke(144,124,155,125,17);stroke(156,125,170,122,18);
  stroke(159,123,166,117,15);stroke(164,118,167,116,17);
}

function landing({ dot, strip, stroke, shape, oval, roll }) {
  // Perspective runs from the near timber sill toward a small bollard at the end of the landing.
  shape([-12,157,87,133,136,137,140,141,-4,187],20);
  shape([-8,157,86,132,138,136,136,140,-5,181],22);
  shape([-4,158,87,133,136,136,135,138,-4,178],23);
  for(let i=0;i<14;i++) {
    const y=179 - i*3, start=Math.min(131,i*10-12);
    stroke(start,y,Math.min(137,44+i*7), y - Math.max(1,Math.round((13-i)*0.5)),21);
    if(i%2===0) stroke(start+1,y-1,Math.min(137,start+12),y-2,24);
  }
  stroke(0,177,137,138,24); stroke(0,181,138,140,20);
  for(const [x,top,bottom,width] of [[11,155,188,6],[83,143,162,4],[126,139,152,3]]) {
    shape([x,top,x+width,top-1,x+width,bottom-1,x+2,bottom+1,x,bottom],1);
    stroke(x,top+2,x+1,bottom-2,22); dot(x+width-1,top+4,24);
  }
  stroke(86,153,115,143,21); stroke(18,175,49,161,20);
  function bollard(x,y,h,w) {
    strip(x,y,w,h,20);strip(x,y,Math.max(1,w>>1),h-1,22);
    strip(x-1,y,w+2,2,21);strip(x,y,w-1,1,24);
    strip(x,y+3,w,1,3);
  }
  bollard(107,127,11,4); bollard(130,128,8,3);
  stroke(109,130,118,132,3);stroke(118,132,132,130,3);
  bollard(1,137,27,6);
  for(let i=0;i<85;i++) {
    const x=roll(128),y=140+roll(34);
    if(y>155-x*.24 && y<174-x*.27)
      strip(x,y,2+roll(5),1,roll(3)?22:24);
  }
  // Blown reeds and a chain in the foreground frame the quay without boxing in the sky.
  shape([0,176,12,176,17,172,25,174,32,171,51,174,57,172,65,179,76,182,82,186,98,188,107,192,0,192],0);
  for(let i=0;i<32;i++) {
    const x=roll(83)-10,y=177+Math.floor(Math.max(0,x)*.16)+roll(6),dx=3+roll(6),h=3+roll(16);
    stroke(x,y,x-dx,y-h,roll(3)?13:21);
    if(i%4===0) {stroke(x-dx,y-h,x-dx-2,y-h-3,22);dot(x-dx-2,y-h-3,24);}
  }
  // A dark, tied-off hawser on the near pier.
  oval(12,168,8,3,20);oval(12,167,7,2,24);oval(12,167,4,1,20);
  stroke(17,166,24,161,22);
}

function keeper({ dot, strip, stroke, shape, oval }) {
  // The keeper is turned toward the bell, three-quarter back. The southwester,
  // mariner's collar and articulated oilskin folds read in silhouette first.
  oval(47,158,16,3,21);
  shape([40,142,49,142,48,151,44,157,36,158,35,156,40,151],0);
  shape([50,141,60,139,58,151,60,154,58,157,48,156,48,153,51,150],0);
  stroke(37,156,43,155,16); stroke(50,155,57,155,3);
  shape([41,139,49,139,46,150,43,153,41,153],3);
  shape([50,138,59,137,56,150,51,151],2);
  // Wind lifts the back of the storm coat above one boot.
  shape([45,91,53,91,58,99,62,111,61,124,64,139,58,146,52,145,48,148,
    43,146,39,148,35,144,30,145,26,141,31,132,33,117,36,106,35,101],0);
  shape([44,95,52,94,57,101,54,114,57,131,60,140,56,143,50,143,47,146,
    40,143,35,146,29,141,33,132,35,119,37,105],14);
  shape([42,99,49,98,48,108,45,112,42,123,40,134,35,140,31,140,
    35,127,36,117],15);
  shape([46,105,49,102,49,117,47,125,48,141,44,142,43,138,42,132],13);
  shape([50,118,53,109,54,122,56,129,57,139,53,141,51,131],16);
  shape([57,113,59,117,59,126,62,138,59,141,57,133],17);
  stroke(34,139,40,136,16);stroke(47,143,50,141,17);dot(58,142,8);
  shape([46,94,49,93,52,97,45,105,42,116,40,119,41,105],21);
  stroke(43,106,47,99,24);
  // A rust-red scarf and the brass storm buckle bring the lantern's light up to the face.
  shape([42,89,50,88,56,92,55,98,51,101,45,97,40,99,36,96],22);
  shape([47,91,55,91,56,95,53,97,46,95,39,96],23);
  stroke(49,95,53,96,25);
  shape([40,94,36,98,30,99,27,103,35,102,43,97],22);
  stroke(30,100,37,98,23);
  // Hood and ear below a long, rain-shedding hat brim.
  shape([39,81,43,76,50,77,56,81,57,84,59,86,57,87,57,91,54,93,46,92,41,93,38,89],0);
  shape([48,81,55,80,55,84,58,86,55,87,55,90,51,91,48,89],24);
  shape([52,82,55,82,55,85,57,86,54,86,53,88,51,87],26);
  shape([43,82,50,81,51,85,49,86,51,90,47,92,41,91,39,87],21);
  stroke(43,86,46,90,22); dot(53,84,20); dot(55,87,27);
  shape([34,81,38,77,41,72,45,69,51,69,55,72,56,77,61,80,60,82,
    53,82,47,81,43,84,36,86,31,86],0);
  shape([36,81,40,77,42,73,46,70,50,70,53,73,54,77,58,80,51,80,46,79,41,82,34,84],15);
  shape([40,79,42,74,46,71,49,71,47,74,46,78],16);
  shape([45,78,49,73,52,73,53,77,56,79,49,78],14);
  stroke(35,83,47,79,17);stroke(48,79,58,80,18);dot(59,80,10);
  // Forearm extends toward the hanging lamp, the only direct light in the scene.
  shape([53,99,58,97,62,100,64,107,68,108,73,106,76,109,73,114,
    62,116,56,113,52,104],0);
  shape([54,99,58,98,61,101,62,107,66,110,72,108,74,111,70,113,
    61,114,57,111,54,105],15);
  shape([57,99,60,101,61,106,60,109,58,107],17);
  stroke(63,109,68,111,18);stroke(68,111,72,109,25);
  strip(72,106,4,4,24);strip(73,106,3,2,26);dot(76,107,27);
  // Four concentrated rings allow one small flame to read against reflected moonlight.
  oval(77,120,8,10,16);oval(77,120,6,8,24);
  shape([72,114,73,112,80,112,82,115,81,126,79,129,74,129,72,126],20);
  stroke(74,112,75,108,24);stroke(75,108,78,107,26);stroke(78,107,80,112,24);
  strip(73,113,8,2,26);strip(74,116,6,8,25);
  strip(75,116,4,8,27);strip(76,117,2,6,12);
  dot(78,119,12);strip(73,125,8,2,25);strip(75,127,4,1,26);
  stroke(74,116,74,123,22);dot(81,114,27);
}

let plate;
export function bellwakeFrontispiecePixels() {
  if (plate) return plate;
  const press = printingPlate();
  nightSky(press); parish(press); channel(press); landing(press); keeper(press);
  const rgba = new Uint8ClampedArray(W * H * 4);
  for (let n=0; n<press.pixels.length; n++) {
    const rgb = inks[press.pixels[n]];
    const offset = n * 4;
    rgba[offset] = rgb >>> 16;
    rgba[offset + 1] = (rgb >>> 8) & 255;
    rgba[offset + 2] = rgb & 255;
    rgba[offset + 3] = 255;
  }
  plate = rgba;
  return plate;
}

let print;
export function createBellwakeCover() {
  return function drawCover(ctx) {
    if (!print) {
      print = document.createElement('canvas');
      print.width = W;
      print.height = H;
      const g = print.getContext('2d');
      const image = g.createImageData(W,H);
      image.data.set(bellwakeFrontispiecePixels());
      g.putImageData(image,0,0);
    }
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(print,0,0,ctx.canvas.width,ctx.canvas.height);
    ctx.restore();
  };
}
